import { smooth, clamp } from './focus.ts';

// A broad pass stops at a color boundary. Pick up narrow darker folds
// with the sharpened tip if both banks are light and the fold continues.
// Work in the original light, before the white-point stretch.
export function accents(
  w: number,
  h: number,
  mask: Float32Array,
  angle: Float32Array,
  raw: Uint8ClampedArray,
  at: (x: number, y: number) => number,
  line: (i: number) => number,
  power: number,
  pitch: number,
  random: () => number,
) {
  const { sin, cos, min, max, round } = Math;
  const light = (x: number, y: number) => {
    const k = at(x, y);
    return raw[k] * 0.31 + raw[k + 1] * 0.58 + raw[k + 2] * 0.11;
  };
  const strokes: number[] = [];
  const bank = 4.1 * pitch,
    step = 1.18 * pitch,
    inset = bank + step * 3;
  for (let y0 = inset; y0 < h - inset; y0 += step)
    for (let x0 = inset; x0 < w - inset; x0 += step) {
      const x = x0 + random() * step,
        y = y0 + random() * step;
      const i = round(y) * w + round(x);
      if (mask[i] < 0.35) continue;
      const L = light(x, y);
      if (L > 236 || L < 92) continue;
      const a = angle[i] + (random() - 0.5) * 0.084,
        u = cos(a),
        v = sin(a);
      const minimum = (x: number, y: number) =>
        min(light(x - bank * v, y + bank * u), light(x + bank * v, y - bank * u));
      const halo = minimum(x, y);
      if (halo < max(169, L + 16)) continue;
      const support = (d: number) => {
        const X = x + d * u,
          Y = y + d * v;
        return minimum(X, Y) - light(X, Y);
      };
      const before = support(-1.76 * pitch),
        after = support(1.76 * pitch);
      const valley = min(halo - L, (max(0, before) + max(0, after)) * 0.73);
      if (valley < 14) continue;
      const from = (before < 9 ? 0.46 : 1.76 + random() * 2.1) * pitch,
        to = (after < 9 ? 0.46 : 1.76 + random() * 2.1) * pitch;
      const alpha = clamp(
        (0.16 + 0.29 * random()) *
          power *
          smooth((halo - 158) / 56) *
          smooth((valley - 5) / 47) *
          mask[i],
      );
      if (alpha < 0.018) continue;
      strokes.push(
        x - u * from,
        y - v * from,
        x - u * from * 0.28,
        y - v * from * 0.28,
        x + u * to * 0.24,
        y + v * to * 0.24,
        x + u * to,
        y + v * to,
        (0.85 + random() * 0.83) * pitch,
        alpha,
        line(at(x, y)),
      );
    }
  return strokes;
}
