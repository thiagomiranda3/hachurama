import { Point } from './lead.ts';
import { Sheet } from './tooth-map.ts';
import { clamp, smooth } from './focus.ts';
const { sqrt, round, max, min, atan2, hypot, exp } = Math;
export type Sweep = { x: number; y: number; u: number; v: number; radius: number; pressure: number };
type Transfer = [number, number, number];
function settle(map: Sheet, queue: Transfer[]) {
  let mass = 0;
  for (const [x, y, m] of queue) {
    map.shift(x, y, m);
    mass += m;
  }
  return mass;
}

// Pick up from the pre-gesture surface. Do not feed back material just
// dropped by a neighboring sample as the sweep moves across tile rows.
export function smudge(map: Sheet, s: Sweep) {
  const { x, y, u, v, radius, pressure } = s;
  const f = clamp(pressure);
  const len = hypot(u - x, v - y);
  if (!len || !f || !(radius > 0)) return 0;
  const queue: Transfer[] = [];
  map.sweep(x, y, u, v, radius, (a, b, cover, t) => {
    const lateral =
      hypot((a + 0.5) * map.pitch - x - t * (u - x), (b + 0.5) * map.pitch - y - t * (v - y)) / radius;
    const stress = sqrt(max(0, 1 - lateral * lateral));
    const amount = map.lift(a, b, cover * f * stress, 0.31 * f);
    if (amount <= 0) return;
    const reach = (min((1 - t) * 0.69, (1.04 * radius) / len) * stress * f) / map.pitch;
    const dx = reach * (u - x),
      dy = reach * (v - y);
    // Sample a triangular drag kernel. Two rigid copies of the deposit
    // leave visible steps at the far end of the trail.
    for (let k = 1; k <= 7; k++) {
      const w = (4 - Math.abs(k - 4)) / 16;
      queue.push([a + (dx * k) / 7, b + (dy * k) / 7, amount * w]);
    }
  });
  return settle(map, queue);
}

// A dampened paper point carries a finite reservoir through blank paper
// and into the next gesture. Pickup and return are evaluated together for
// an entire cross section, including round end caps.
export class Stump {
  load = 0;
  stroke(map: Sheet, s: Sweep) {
    const { x, y, u, v, radius, pressure } = s;
    const groups = new Map<number, Transfer[]>();
    if (!(radius > 0 && pressure > 0)) return { pickup: 0, release: 0, retained: this.load };
    const len = hypot(u - x, v - y);
    map.sweep(x, y, u, v, radius, (a, b, cover, t) => {
      const dx = (a + 0.5) * map.pitch - x,
        dy = (b + 0.5) * map.pitch - y;
      const r = hypot(dx - t * (u - x), dy - t * (v - y)) / radius;
      if (r >= 1) return;
      // Group by projection on the unbounded axis. Clamping to [0,1]
      // would send an entire semicircle into one column of the reservoir.
      const group = len ? round((dx * (u - x) + dy * (v - y)) / (len * map.pitch)) : 0;
      const tooth = clamp(0.67 + map.read(a, b).height * 0.04);
      const list = groups.get(group) ?? [];
      list.push([a, b, cover * (1 - r * r) * (0.6 + 0.57 * tooth)]);
      groups.set(group, list);
    });
    let pickup = 0,
      release = 0;
    const f = clamp(pressure),
      capacity = max(1, (radius / map.pitch) ** 2) * 0.48;
    for (const k of [...groups.keys()].sort((a, b) => a - b)) {
      const strip = groups.get(k)!;
      const area = strip.reduce((sum, [, , c]) => sum + c, 0);
      const fall = 1 - exp((-0.76 * f * area * map.pitch ** 2) / max(map.pitch, radius) ** 2);
      const released = this.load * fall;
      const contact = 0.72 * f * max(0, 1 - this.load / capacity);
      let taken = 0;
      for (const [a, b, c] of strip) taken += map.lift(a, b, c * contact, 0.18 * f);
      this.load += taken - released;
      pickup += taken;
      release += released;
      for (const [a, b, c] of strip) map.drop(a, b, (c * released) / area);
    }
    return { pickup, release, retained: this.load };
  }
}

// Variable lift with a soft shoulder. It leaves the compacted relief and
// any groove under the original strokes in place.
export function knead(map: Sheet, x: number, y: number, radius: number, strength: number) {
  let taken = 0;
  map.sweep(x, y, x, y, radius, (a, b, c) => {
    const d = hypot((a + 0.5) * map.pitch - x, (b + 0.5) * map.pitch - y) / radius;
    const w = smooth((1 - d) / 0.53) * clamp(strength) * c;
    if (w) taken += map.lift(a, b, w, 0.51 + 0.28 * w);
  });
  return taken;
}

// Count each patch once on an unbroken pass. Wear and chips are stepped
// in fixed lengths independent of tile size and export resolution.
export function line(
  map: Sheet,
  tip: Point,
  s: Omit<Sweep, 'radius'>,
  options: {
    tilt?: number;
    rotate?: number;
    chip?: boolean;
    protect?: boolean;
    push?: boolean;
    newtons?: number;
  } = {},
) {
  const { x, y, u, v, pressure } = s,
    f = clamp(pressure),
    length = hypot(u - x, v - y);
  if (!f || !length) return { deposited: 0, displaced: 0, skips: 0 };
  const theta = atan2(v - y, u - x),
    tilt = options.tilt ?? 0.24;
  const n = Math.ceil(length / 0.08),
    ds = length / n;
  const radii = new Float64Array(n),
    ink = new Float64Array(n);
  let radius = 0,
    added = 0,
    skips = 0;
  const force = options.newtons ?? 1.12 * f;
  for (let j = 0; j < n; j++) {
    radii[j] = tip.contact(theta, tilt) * (0.68 + 0.32 * sqrt(f));
    radius = max(radius, radii[j]);
    ink[j] = options.chip ? tip.continuity(ds, force, options.protect) : 1;
    if (ink[j] < 0.5) skips++;
    tip.advance(ds, force);
    tip.turn(((options.rotate ?? 0) * ds) / length);
  }
  const moved: Transfer[] = [];
  map.sweep(x, y, u, v, radius, (a, b, _, t) => {
    const i = min(n - 1, Math.floor(n * t));
    const r = hypot((a + 0.5) * map.pitch - x - (u - x) * t, (b + 0.5) * map.pitch - y - (v - y) * t);
    const q = r / radii[i],
      coverage = clamp((radii[i] + map.pitch * 0.5 - r) / map.pitch);
    if (!coverage) return;
    const press = f * sqrt(max(0.028, 1 - q * q * 0.953));
    const c = coverage * ink[i];
    let dust = 0;
    if (options.push) {
      dust = map.lift(a, b, press * c * 0.74);
      if (dust > 0) {
        const dist = (min(0.94 * radii[i], length * (1 - t)) * press) / (map.pitch * length);
        moved.push([a + dist * (u - x), b + dist * (v - y), dust]);
      }
    }
    added += map.deposit(a, b, tip.lead, press, c, dust);
  });
  return { deposited: added, displaced: settle(map, moved), skips };
}
