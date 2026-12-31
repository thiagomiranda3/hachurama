export type FieldMethod = 'exposure' | 'tensor' | 'smooth' | 'tangent' | 'lic' | 'midpoint';
export type Source = {
  fine: Float32Array;
  mid: Float32Array;
  edge: Float32Array;
  angle: Float32Array;
  flow: Float32Array;
};
const { cos, sin, hypot, abs, atan2, round, min, max } = Math;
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
