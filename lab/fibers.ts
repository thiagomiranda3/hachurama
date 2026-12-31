import { clamp, smooth } from '../src/engine/focus.ts';
import { field, type Source, type FieldMethod } from '../src/engine/strand-field.ts';
export { field, type FieldMethod } from '../src/engine/strand-field.ts';
const { cos, sin, abs, min, max } = Math;
// Lift the shadow range only for photographs dominated by near-black values.
export function exposure(raw: Float32Array) {
  let black = 0;
  for (let j = 0; j < raw.length; j += 3) if (raw[j] > 0.825) black++;
  const gamma = 1 - 0.4 * smooth((black / Math.ceil(raw.length / 3) - 0.18) / 0.28);
  if (gamma < 1) for (let j = 0; j < raw.length; j++) raw[j] = 1 - (1 - raw[j]) ** gamma;
  return gamma;
}

// Existing hatches supply the undercoat. Sample a sparse set of aligned locks
// and occasional fine tips. Never trace across a strong value boundary.
export function fibers(
  points: Float32Array,
  source: Source,
  w: number,
  h: number,
  method: FieldMethod,
  seed: number,
  person: boolean,
) {
  const f = field(source, w, h, method),
    { step, W, H, index, trace } = f;
  const marks: number[] = [];
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  for (let y = 3; y < H - 3; y++)
    for (let x = 3; x < W - 3; x++) {
      const j = index(x, y),
        i = (x + y * w) * step;
      const t = f.trust[j],
        a = f.direction[j],
        d = f.light[j];
      if (
        t < 0.24 ||
        d < 0.085 ||
        d > 0.94 ||
        source.edge[i] > 0.14 ||
        (person && d < 0.55) ||
        random() > 0.068 * t
      )
        continue;
      const normX = sin(a),
        normY = -cos(a);
      const l = f.light[index(x + normX * 2, y + normY * 2)],
        r = f.light[index(x - normX * 2, y - normY * 2)];
      if (max(abs(d - l), abs(d - r)) > 0.14) continue;
      const left = trace(x, y, -1, 5),
        right = trace(x, y, 1, 5);
      if (left.n + right.n < 5) continue;
      const value = method === 'lic' ? (left.sum + right.sum + d) / (left.n + right.n + 1) : d;
      const relief = value - (l + r) / 2;
      if (abs(relief) < 0.009) continue;
      const span = (step * (left.n + right.n)) / 3;
      const count = 2 + Math.floor(random() * 3);
      for (let s = 0; s < count; s++) {
        const tip = s === count - 1 && random() < 0.27;
        const shift = (random() - 0.5) * step * 1.4;
        const p = shift * normX,
          q = shift * normY;
        const k = 0.56 + random() * 0.42,
          bend = (random() - 0.5) * (tip ? 4 : 1.2);
        const X = step * (x + (left.X - x) * k) + p,
          Y = step * (y + (left.Y - y) * k) + q;
        const U = step * (x + (right.X - x) * k) + p + bend * normX,
          V = step * (y + (right.Y - y) * k) + q + bend * normY;
        if (min(X, Y, U, V) < 1 || max(X, U) >= w - 1 || max(Y, V) >= h - 1) continue;
        marks.push(
          X,
          Y,
          X + span * k * cos(left.theta),
          Y + span * k * sin(left.theta),
          U - span * k * cos(right.theta),
          V - span * k * sin(right.theta),
          U,
          V,
          tip ? 0.45 : 0.58 + 0.42 * random(),
          clamp((0.055 + abs(relief) * 1.6) * (0.4 + t) * (tip ? 0.55 : 1)),
          relief < 0 ? 3 : 0,
        );
      }
    }
  const combined = new Float32Array(points.length + marks.length);
  combined.set(points);
  combined.set(marks, points.length);
  return combined;
}
