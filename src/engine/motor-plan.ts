// A motor experiment operates on hatching only. Convert run order back
// to the artwork's original order so pigment, guides and all layer cuts
// stay intact. Never append a second mark to correct a miss.
import type { Sketch } from './types.ts';
import { planRuns } from './gesture-plan.ts';
import { estimate, importance } from './expression.ts';
import { minimumJerk } from './motion.ts';
import { clamp, smooth } from './focus.ts';
const { hypot, abs, sin, cos, sqrt, exp, max, min, atan2, imul, sign } = Math;
export type MotorChoice =
  | 'independent'
  | 'memory'
  | 'left'
  | 'right'
  | 'wrist'
  | 'arm'
  | 'miss'
  | 'correct'
  | 'fatigue'
  | 'linked';
export interface Source {
  w: number;
  h: number;
  pixels: Uint8ClampedArray;
}
const flexible = new Set(['Base', 'Color', 'Glaze', 'Texture', 'Shadows', 'Midtones']);
function random(seed: number, n: number, slot: number) {
  let x = imul(n ^ seed, 0x48f9233b) ^ imul(slot, 0x84af3351);
  x = imul(x ^ (x >>> 16), 0x7feb352d);
  x = imul(x ^ (x >>> 15), 0x846ca68b);
  return ((x ^ (x >>> 16)) >>> 0) / 2147483648 - 1;
}
export function strain(seconds: number) {
  return 1 - exp(-max(0, seconds - 30) / 1200);
}
export function correction(t: number) {
  const q = clamp(t);
  return q * q * (3 - 2 * q) - minimumJerk((q - 0.38) / 0.62);
}
// Approximate the late return with one bounded cubic, endpoints fixed.
// The two coefficients are the least-squares fit to the motion samples.
function fit() {
  let x = 0,
    y = 0,
    z = 0,
    u = 0,
    v = 0;
  for (let j = 1; j < 64; j++) {
    const t = j / 64,
      s = 1 - t,
      a = 3 * t * s * s,
      b = 3 * t * t * s;
    x += a * a;
    y += a * b;
    z += b * b;
    u += a * correction(t);
    v += b * correction(t);
  }
  const det = x * z - y * y;
  return [(u * z - y * v) / det, (v * x - y * u) / det];
}
const [early, late] = fit();
export function planMotion(base: Sketch, seed: number, source?: Source, protect?: Uint8Array) {
  const n = base.count,
    p = base.points;
  const lock = new Uint8Array(n);
  const unit = max(0.12, max(base.w, base.h) / 1480);
  const face =
    base.protectedFace ??
    (source
      ? estimate(
          source.pixels,
          source.w,
          source.h,
          base.box,
          base.w - 2 * base.margin,
          base.h - 2 * base.margin,
        )
      : null);
  let j = 0,
    seconds = 0,
    held = 0;
  const times = new Float64Array(n);
  for (const { name, end } of base.layers) {
    const allowed = flexible.has(name) && !base.continuous;
    for (; j < end; j++) {
      const i = j * 11,
        x = p[i],
        y = p[i + 1],
        a = p[i + 6],
        b = p[i + 7];
      const length = hypot(a - x, b - y);
      times[j] = seconds;
      seconds += 0.035 + (length * (1 + 0.34 * p[i + 9])) / (230 * unit);
      if (
        !allowed ||
        protect?.[j] ||
        p[i + 10] === 3 ||
        length < 2.1 * unit ||
        p[i + 9] > 0.58 ||
        (face &&
          max(
            importance(face, x, y),
            importance(face, a, b),
            importance(face, (x + a) * 0.5, (y + b) * 0.5),
          ) > 0.095)
      ) {
        lock[j] = 1;
        held++;
      }
    }
  }
  const { runs, order } = planRuns(base, lock);
  const start = new Uint32Array(n),
    index = new Uint8Array(n);
  let group = 0;
  const starts = new Set(base.layers.map((l) => l.end));
  let parallels = 0;
  for (let k = 0; k < n; k++) {
    const id = order[k];
    if (k - group >= 18) runs[k] = 0;
    // A row of side-by-side hatches has similar origins but its pen
    // returns to the near side between marks. Share the tendency without
    // joining their endpoints or painting across the intervening gap.
    else if (k && !runs[k] && !lock[id] && !lock[order[k - 1]] && !starts.has(k)) {
      const i = 11 * id,
        f = 11 * order[k - 1];
      const x = p[i] - p[f],
        y = p[i + 1] - p[f + 1];
      const a = p[i + 6] - p[i],
        b = p[i + 7] - p[i + 1],
        u = p[f + 6] - p[f],
        v = p[f + 7] - p[f + 1];
      const l = hypot(a, b),
        r = hypot(u, v);
      if (
        p[i + 10] === p[f + 10] &&
        abs(l - r) < 0.24 * l &&
        a * u + b * v > 0.968 * l * r &&
        abs(a * y - b * x) < 5.5 * unit * l &&
        abs(a * x + b * y) < l * (unit + 0.14 * l)
      ) {
        runs[k] = 3;
        parallels++;
      }
    }
    if (!runs[k]) group = k;
    start[id] = order[group];
    index[id] = k - group;
  }
  return { base, unit, order, runs, start, index, times, held, seconds, lock, seed, parallels };
}
type Plan = ReturnType<typeof planMotion>;
export function tendency(plan: Plan, id: number, slot: number, independent = false) {
  const group = plan.start[id],
    i = plan.index[id];
  // A shared gesture tendency plus a short, decaying carry. Seeking
  // within a run needs at most four preceding innovations.
  if (independent) return 0.705 * random(plan.seed, id, slot + 2);
  let num = 0,
    den = 0;
  for (let j = i; j >= max(i - 4, 0); j--) {
    const weight = 0.64 ** (i - j);
    num += weight * random(plan.seed, group, j * 17 + slot + 9);
    den += weight;
  }
  return 0.65 * random(plan.seed, group, slot) + (0.35 * num) / den;
}
export function evaluateMotion(
  plan: Plan,
  choice: MotorChoice,
  out: Float32Array,
  from = 0,
  until = plan.base.count,
) {
  const { base, lock, times, unit, seed } = plan;
  const p = base.points;
  let altered = 0,
    reversed = 0,
    corrected = 0,
    turn = 0,
    fast = 0,
    force = 0,
    miss = 0,
    maxDeviation = 0;
  const hand = choice === 'left' ? -1 : choice === 'right' ? 1 : 0;
  const pivoted = choice === 'arm' || choice === 'wrist' || choice === 'linked';
  const motor = choice === 'memory' || choice === 'independent' || choice === 'linked';
  const erratic = choice === 'fatigue';
  const pace = new Float32Array(until - from).fill(1);
  const angle = new Float32Array(until - from);
  const contact = new Float32Array(until - from);
  let wrist = 0,
    elbow = 0,
    shoulder = 0;
  for (let j = from; j < until; j++) {
    const i = j * 11;
    if (lock[j]) continue;
    const x = p[i],
      y = p[i + 1],
      u = p[i + 6],
      v = p[i + 7];
    const dx = u - x,
      dy = v - y,
      len = hypot(dx, dy);
    const a = dx / len,
      b = dy / len,
      nx = -b,
      ny = a;
    const group = plan.start[j],
      local = j - from;
    const range = min(p[i + 8] * 0.51, len * 0.054, 1.45 * unit);
    const ap = tendency(plan, j, 0, choice === 'independent');
    const at = tendency(plan, j, 1, choice === 'independent');
    const sp = tendency(plan, j, 2, choice === 'independent');
    // A hand preference may reverse a free hatch. Neighboring endpoints
    // that already touch take priority. Only reverse the control order.
    if (hand) {
      const prev = j ? hypot(x - p[i - 5], y - p[i - 4]) : Infinity;
      const next = j + 1 < base.count ? hypot(u - p[i + 11], v - p[i + 12]) : Infinity;
      const affinity = hand * 0.82 * a + 0.57 * b;
      const entry = j ? hypot(u - p[i - 5], v - p[i - 4]) : prev;
      const link = entry < unit * 0.41 && entry < prev;
      if (min(prev, next) > 0.52 * unit && (link || affinity + 0.11 * at < -0.09)) {
        for (let k = 0; k < 8; k += 2) {
          out[i + k] = p[i + 6 - k];
          out[i + k + 1] = p[i + 7 - k];
        }
        reversed++;
        altered++;
      }
      pace[local] = 1 + 0.092 * abs(affinity);
      fast += pace[local];
      continue;
    }
    let earlyBend = 0,
      lateBend = 0,
      startAngle = 0,
      pressure = 0,
      speed = 1;
    if (motor) {
      startAngle = 0.037 * at;
      speed = 1 + 0.17 * sp;
      pressure = 0.094 * ap - 0.21 * (speed - 1);
    }
    if (erratic) {
      const fatigue = strain(times[j]);
      const v = sin(0.019 * times[j] + (seed % 157)) * 0.55 + 0.45 * at;
      pressure = 0.115 * fatigue * (v - 0.24);
      startAngle = 0.042 * fatigue * (v + 0.3 * sp);
      speed -= 0.148 * fatigue;
    }
    if (pivoted) {
      const g = group * 11;
      const ax = p[g + 6] - p[g],
        ay = p[g + 7] - p[g + 1];
      const r = max(1e-6, hypot(ax, ay));
      const mm = 245 / max(base.w, base.h);
      const size = len * mm;
      const axis = atan2(ay, ax);
      const orientation = sign((0.77 * ax) / r + (0.43 * ay) / r + 0.25 * at) || 1;
      // A pivot follows part of the translation of each consecutive
      // hatch. The finger angle may vary independently within the run.
      const ox = (x + u - p[g] - p[g + 6]) * 0.5,
        oy = (y + v - p[g + 1] - p[g + 7]) * 0.5;
      const arc = (radius: number, follow: number) => {
        const R = (radius * (1 + 0.14 * ap)) / mm;
        const px = -sin(axis) * orientation * R + ox * (1 - follow);
        const py = cos(axis) * orientation * R + oy * (1 - follow);
        const d = hypot(px, py);
        const projection = (nx * px + ny * py) / max(d, 0.001);
        const half = min(0.86 * d, len * 0.5);
        const bow = (half * half) / max(0.0001, d + sqrt(max(0, d * d - half * half)));
        return -projection * bow;
      };
      const broad = choice === 'wrist' ? 0 : smooth((size - 1.2) / 5);
      const long = choice === 'wrist' ? 0 : smooth((size - 7) / 18);
      const weights = [1 - broad, broad * (1 - long), broad * long];
      wrist += weights[0];
      elbow += weights[1];
      shoulder += weights[2];
      const arcHeight =
        arc(53, 0.28) * weights[0] + arc(237, 0.61) * weights[1] + arc(480, 0.87) * weights[2];
      // Compress large sagittas continuously so a shoulder sweep
      // remains distinguishable from a tight wrist arc at the cap.
      const contactWidth =
        ((0.84 + 0.13 * at) * arcHeight * range) / max(0.001, range + abs(arcHeight));
      earlyBend += contactWidth * (1 + 0.12 * ap);
      lateBend += contactWidth * (1 - 0.12 * ap);
    }
    if (choice === 'correct' || choice === 'miss' || choice === 'linked') {
      // Predict a lateral miss from the initial heading and remaining
      // distance. Treat only small deviations. Leave sharp turns intact.
      const error = 3 * (nx * (p[i + 2] - x) + ny * (p[i + 3] - y));
      const upset = abs(error) / len;
      if (upset > 0.01 && upset < 0.29) {
        const drift = range * max(-1, min(1, error / max(range, 0.0001)));
        if (choice === 'miss') {
          out[i + 6] += nx * drift;
          out[i + 7] += ny * drift;
          lateBend += drift;
          miss += abs(drift);
        } else {
          earlyBend += drift * early;
          lateBend += drift * late;
          corrected++;
        }
      }
    }
    const delta = max(-range, min(range, (len * startAngle) / 3));
    const first = max(-range, min(range, earlyBend + delta));
    const second = max(-range, min(range, lateBend - delta));
    out[i + 2] += nx * first;
    out[i + 3] += ny * first;
    out[i + 4] += nx * second;
    out[i + 5] += ny * second;
    out[i + 9] = clamp(p[i + 9] * (1 + pressure));
    maxDeviation = max(maxDeviation, abs(first) / unit, abs(second) / unit);
    angle[local] = startAngle;
    pace[local] = speed;
    contact[local] = pressure;
    turn += abs(startAngle);
    fast += speed;
    force += abs(pressure);
    altered += Number(!!(first || second || pressure));
  }
  let within = 0,
    between = 0;
  const inside = [0, 0, 0],
    outside = [0, 0, 0];
  for (let j = 1; j < plan.order.length; j++) {
    const a = plan.order[j - 1],
      b = plan.order[j];
    if (a < from || a >= until || b < from || b >= until || lock[a] || lock[b]) continue;
    const group = plan.runs[j] ? inside : outside;
    if (group === inside) within++;
    else between++;
    group[0] += abs(angle[a - from] - angle[b - from]);
    group[1] += abs(pace[a - from] - pace[b - from]);
    group[2] += abs(contact[a - from] - contact[b - from]);
  }
  const n = max(1, until - from);
  return {
    held: plan.held,
    parallels: plan.parallels,
    within,
    between,
    inside: inside.map((x) => x / max(1, within)),
    outside: outside.map((x) => x / max(1, between)),
    altered,
    corrected,
    reversed,
    wrist,
    elbow,
    shoulder,
    maxDeviation,
    turn: turn / n,
    force: force / n,
    fast: fast / max(1, n - plan.held),
    miss,
    seconds: plan.seconds,
  };
}
export function move(plan: Plan, choice: MotorChoice) {
  const points = plan.base.points.slice();
  const stats = evaluateMotion(plan, choice, points);
  return { art: { ...plan.base, points }, stats };
}

// Estimate whether a short gap between two hatches can be crossed in
// contact. This is a timing model. It never paints a connecting line.
// Report both this estimate and exact endpoint joins in the experiment.
export function grip(plan: Plan, hatches: Float32Array, hand: -1 | 0 | 1) {
  let pause = 0,
    inAir = 0,
    lifts = 0,
    links = 0,
    along = 0,
    blocked = 0,
    gapTotal = 0;
  const stops = new Set(plan.base.layers.map((l) => l.end));
  const n = plan.base.count;
  for (let j = 0; j < n; j++) {
    const id = plan.order[j],
      i = 11 * id;
    const dx = hatches[i + 6] - hatches[i],
      dy = hatches[i + 7] - hatches[i + 1];
    const direction = (hand * 0.82 * dx + 0.57 * dy) / max(1e-8, hypot(dx, dy));
    if (!plan.lock[id]) along += Number(direction > 0);
    if (!j) continue;
    const k = plan.order[j - 1],
      u = k * 11;
    const deltaX = hatches[i] - hatches[u + 6],
      deltaY = hatches[i + 1] - hatches[u + 7];
    const gap = hypot(deltaX, deltaY);
    const bias = (hand * (0.68 * deltaX - 0.31 * deltaY)) / max(0.001, gap);
    const required =
      plan.lock[id] || plan.lock[k] || stops.has(j) || hatches[i + 10] !== hatches[u + 10];
    const reach =
      min(0.84 * plan.unit, 0.47 * (hatches[i + 8] + hatches[u + 8])) *
      (1 + 0.39 * bias + 0.15 * direction);
    gapTotal += gap;
    if (required || !plan.runs[j] || plan.runs[j] === 3 || gap > reach) {
      lifts++;
      blocked += Number(!!required);
      inAir += gap;
      pause += 0.033 + (gap / plan.unit) ** 0.52 * 0.006 * (1 - 0.18 * bias);
    } else links++;
  }
  return { lifts, links, blocked, inAir, pause, along: along / max(1, n - plan.held), gapTotal };
}
