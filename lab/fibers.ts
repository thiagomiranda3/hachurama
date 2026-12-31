import { clamp, smooth } from '../src/engine/focus.ts';

export type FieldMethod = 'exposure' | 'tensor' | 'smooth' | 'tangent' | 'lic' | 'midpoint';
type Source = {
  fine: Float32Array;
  mid: Float32Array;
  edge: Float32Array;
  angle: Float32Array;
  flow: Float32Array;
};
const { cos, sin, hypot, abs, atan2, round, min, max } = Math;
// Lift the shadow range only for photographs dominated by near-black values.
export function exposure(raw: Float32Array) {
  let black = 0;
  for (let j = 0; j < raw.length; j += 3) if (raw[j] > 0.825) black++;
  const gamma = 1 - 0.4 * smooth((black / Math.ceil(raw.length / 3) - 0.18) / 0.28);
  if (gamma < 1) for (let j = 0; j < raw.length; j++) raw[j] = 1 - (1 - raw[j]) ** gamma;
  return gamma;
}

// A coarse unoriented field permits sign changes at the angle wrap.
// Track tangent agreement separately so flat areas cannot seed strokes.
export function field(source: Source, w: number, h: number, method: FieldMethod) {
  const { fine, edge, angle, flow } = source,
    step = 4,
    W = Math.ceil(w / step),
    H = Math.ceil(h / step);
  const blank = () => new Float32Array(W * H);
  const a = blank(),
    confidence = blank(),
    light = blank();
  for (let y = 0, j = 0; y < h; y += step)
    for (let x = 0; x < w; x += step, j++) {
      let u = 0,
        v = 0,
        m = 0;
      const i = x + w * y;
      light[j] = fine[i];
      for (let t = y; t < min(y + step, h); t++)
        for (let s = x; s < min(x + step, w); s++) {
          const k = t * w + s,
            g = min(0.18, edge[k]);
          u += g * cos(2 * angle[k]);
          v += g * sin(2 * angle[k]);
          m += g;
        }
      confidence[j] = hypot(u, v) / (m + 0.15);
      a[j] =
        method === 'tensor'
          ? flow[i]
          : 0.5 * atan2(v + 0.05 * sin(2 * flow[i]), u + 0.05 * cos(2 * flow[i]));
    }
  const index = (x: number, y: number) =>
    max(0, min(W - 1, round(x))) + W * max(0, min(H - 1, round(y)));
  const direction = a.slice(),
    trust = confidence.slice();
  if (method !== 'tensor')
    for (let j = 0; j < a.length; j++) {
      let u = 0,
        v = 0,
        m = 0;
      for (let y = -2; y <= 2; y++)
        for (let x = -2; x <= 2; x++) {
          const k = index((j % W) + x, Math.floor(j / W) + y);
          const agreement = abs(cos(a[k] - a[j]));
          const weight =
            method === 'smooth'
              ? 1
              : ((0.06 + confidence[k]) * (1 - 0.86 * confidence[j] * (1 - agreement))) /
                (1 + 95 * (light[j] - light[k]) ** 2);
          u += cos(2 * a[k]) * weight;
          v += sin(2 * a[k]) * weight;
          m += weight;
        }
      direction[j] = 0.5 * atan2(v, u);
      trust[j] *= hypot(u, v) / m;
    }
  function trace(x: number, y: number, sign: number, steps: number) {
    let X = x,
      Y = y,
      theta = direction[index(x, y)],
      sum = 0,
      n = 0;
    for (let k = 0; k < steps; k++) {
      if (method === 'midpoint' || method === 'lic') {
        const b = direction[index(X + sign * 0.5 * cos(theta), Y + sign * 0.5 * sin(theta))];
        const d = cos(b - theta);
        if (abs(d) < 0.73) break;
        theta = d < 0 ? b + Math.PI : b;
      }
      const U = X + sign * cos(theta),
        V = Y + sign * sin(theta);
      const i = index(U, V);
      if (U < 0 || V < 0 || U >= W || V >= H || abs(light[i] - light[index(x, y)]) > 0.095) break;
      sum += light[i];
      n++;
      X = U;
      Y = V;
    }
    return { X, Y, theta, sum, n };
  }
  return { direction, trust, light, index, step, W, H, trace };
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
