// Timing can be changed independently of the original geometry. The
// estimated lift belongs to the upcoming mark. Coordinates do not move.
import { bendSpeed, minimumJerk } from './motion.ts';
import type { Sketch } from './types.ts';
const { hypot, abs, min, max, sqrt } = Math;
const mix = (a: number, b: number, s: number) => a + (b - a) * s;

// Constant work per mark for the full clock. Use chord and control
// polygon as bounds on distance, plus a bounded change of heading.
export function handClock(art: Sketch, time: Float64Array) {
  const p = art.points,
    scale = 1480 / max(1, art.w, art.h);
  const lift = new Float32Array(art.count);
  let layer = 0;
  for (let i = 0, j = 0; i < art.count; i++, j += 11) {
    const x = p[j],
      y = p[j + 1],
      u = p[j + 6],
      v = p[j + 7],
      pressure = p[j + 9];
    const a = p[j + 2] - x,
      b = p[j + 3] - y,
      c = u - p[j + 4],
      d = v - p[j + 5];
    const first = hypot(a, b),
      last = hypot(c, d),
      middle = hypot(p[j + 4] - p[j + 2], p[j + 5] - p[j + 3]);
    const direct = hypot(u - x, v - y);
    const length = 0.5 * (direct + first + last + middle) * scale;
    const turn = first * last > 1e-6 ? 1 - (a * c + b * d) / (first * last) : 0;
    const bend = sqrt(max(0, 2 * turn)) + max(0, 1 - direct / max(0.0001, first + middle + last));
    const speed = bendSpeed(1 + 2.3 * bend, 1, 0.205);
    const gap = i ? hypot(x - p[j - 5], y - p[j - 4]) * scale : 0;
    const previousLayer = layer;
    while (layer < art.layers.length && i >= art.layers[layer].end) layer++;
    const change = i > 0 && p[j + 10] !== p[j - 1];
    const joined = gap < 0.025 && !change && layer === previousLayer;
    lift[i] = joined ? 0 : min(0.72, 0.021 + 0.009 * sqrt(gap) + (change ? 0.05 : 0));
    const duration = 0.024 + (length * (1 + 0.34 * pressure)) / (230 * speed);
    time[i + 1] = time[i] + duration + lift[i];
  }
  return lift;
}

function curve(p: Float32Array, j: number, t: number) {
  const x = p[j],
    y = p[j + 1],
    a = mix(x, p[j + 2], t),
    b = mix(y, p[j + 3], t);
  const c = mix(p[j + 2], p[j + 4], t),
    d = mix(p[j + 3], p[j + 5], t);
  const e = mix(p[j + 4], p[j + 6], t),
    f = mix(p[j + 5], p[j + 7], t);
  const m = mix(a, c, t),
    n = mix(b, d, t);
  return { x: mix(m, mix(c, e, t), t), y: mix(n, mix(d, f, t), t), a, b, m, n };
}

// Sample only the current cubic, independent of the number of already
// played frames. No point or sample table is retained for a full drawing.
export function tipState(
  p: Float32Array,
  mark: number,
  elapsed: number,
  duration: number,
  air: number,
) {
  const i = mark * 11,
    x = p[i],
    y = p[i + 1];
  if (mark && elapsed < air) {
    const t = minimumJerk(elapsed / air);
    return { x: mix(p[i - 5], x, t), y: mix(p[i - 4], y, t), air: true, path: '' };
  }
  const f = minimumJerk((elapsed - air) / max(1e-9, duration - air));
  const samples = 16,
    clock = new Float64Array(samples + 1);
  let u = x,
    v = y,
    dx = 0,
    dy = 0,
    length = 0;
  for (let k = 1; k <= samples; k++) {
    const z = curve(p, i, k / samples);
    const ex = z.x - u,
      ey = z.y - v,
      l = hypot(ex, ey);
    const angle = l * length > 1e-9 ? abs(dx * ey - dy * ex) / (l * length) : 0;
    clock[k] = clock[k - 1] + l / bendSpeed(1 + angle * samples, 1, 0.205);
    dx = ex;
    dy = ey;
    u = z.x;
    v = z.y;
    length = l;
  }
  const goal = f * clock[samples];
  let a = 1;
  while (a < samples && clock[a] < goal) a++;
  const width = clock[a] - clock[a - 1];
  const t = f === 1 ? 1 : (a - 1 + (width > 0 ? (goal - clock[a - 1]) / width : 0)) / samples;
  const z = curve(p, i, t);
  return {
    x: z.x,
    y: z.y,
    air: false,
    path: f > 0 ? 'M' + x + ' ' + y + ' C' + [z.a, z.b, z.m, z.n, z.x, z.y].join(' ') : '',
  };
}
