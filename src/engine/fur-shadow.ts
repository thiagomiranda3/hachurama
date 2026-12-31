import { clamp, smooth } from './focus.ts';
import type { CoatLight, CoatFrame, CoatFlow } from './fur-direction.ts';
import type { FurPencils } from './fur-locks.ts';

const { min, max, sin, cos, abs, round, sqrt } = Math;

// Broad dark strokes can lose hue when every later stroke uses carbon.
// A restrained glaze follows the measured local red or blue excess.
// Use the same path for ink and let paper show through at color transitions.
export function shadows(
  f: CoatFrame,
  light: CoatLight,
  flow: CoatFlow,
  ink: number,
  seed: number,
  colors?: FurPencils,
) {
  const { w, h, mask } = f;
  const { mid, low, fine, fade } = light;
  const { s, cx, cy } = flow;
  const out: number[] = [];
  let state = seed ^ 0x46c39de;
  const r = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
  const pos = (x: number, y: number) => min(w - 1, max(0, round(x))) + w * min(h - 1, max(0, round(y)));
  const step = 2.6 * sqrt(s);
  for (let v = 0; v < h; v += step)
    for (let u = 0; u < w; u += step) {
      const x = u + r() * step,
        y = v + r() * step,
        i = pos(x, y);
      const d = fine[i],
        ref = low[i];
      if (mask[i] < 0.94 || fade[i] < 0.68 || d < 0.38 || ref < 0.36) continue;
      const local = smooth((ref - 0.36) / 0.32);
      const near = smooth((0.91 - Math.hypot((x - cx) / w, (y - cy) / h) * 2.1) / 0.48);
      const relief = d + 0.69 * (d - ref) + 0.88 * (d - mid[i]);
      const deep = smooth((relief - 0.72) / 0.263);
      const power = local * near;
      if (power < 0.05) continue;
      const p = colors?.at(x, y) ?? 0;
      const t = colors?.samples;
      const a = t ? t[p] - t[p + 1] : 0,
        b = t ? t[p + 2] - t[p + 1] : 0;
      const red = smooth((a - 7) / 31) * smooth((b + 0.41 * a - 1) / 15) * (1 - smooth((a - 65) / 58));
      const lightness = colors?.light(p) ?? 0;
      // A cool cast can be present throughout a shadow. Preserve an even
      // darker center and never turn a neutral depression turquoise.
      const cool = smooth((b + 12) / 16) * smooth((-a - 16) / 15) * smooth((lightness - 0.13) / 0.13);

      const warm = smooth((a - 6) / 25) * (1 - red);
      const chroma = smooth((max(abs(a), abs(b), abs(a - b)) - 7) / 30);
      const color = max(red, cool);
      const a1 = -1.19 + 0.3 * sin(x * 0.016) + 0.32 * cos(y * 0.033);
      const phi = a1 + 0.13 * (r() + r() - 1) + (r() < 0.17 ? 1.19 : 0);
      const c = cos(phi),
        sn = sin(phi);
      const size = (8 + 19 * r()) * sqrt(s);
      const extent = (sign: number) => {
        for (let j = 1; j <= 6; j++) {
          const t = (size * sign * j) / 12;
          const k = pos(x + t * c, y + t * sn);
          if (
            abs(fine[k] - d) > 0.103 ||
            mask[k] < 0.8 ||
            (colors && abs(colors.light(colors.at(x + t * c, y + t * sn)) - colors.light(p)) > 0.102)
          )
            return (j - 0.61) / 12;
        }
        return 0.5;
      };
      const left = size * extent(-1),
        right = size * extent(1);
      const len = left + right;
      if (len < 1.35) continue;
      const colored = color > 0.07 && r() < color * 0.91;
      const pigment = colored
        ? red > cool
          ? r() < 0.34
            ? 0
            : r() < 0.63 + 0.27 * deep
              ? 8
              : 9
          : b > 28
            ? r() < 0.51
              ? 12
              : 13
            : r() < 0.36
              ? 1
              : r() < 0.36
                ? 14
                : 15
        : colors && r() < 0.55 * warm
          ? 0
          : 2;
      const width = (1.42 + 1.29 * r()) * sqrt(s);
      const load =
        power *
        (colored
          ? 0.091 + (0.28 * red + 0.55 * cool)
          : 0.022 + (colors ? 1.52 - 0.96 * chroma : 0.58) * deep * deep + 0.14 * warm) *
        (1 - 0.65 * color * Number(!colored));
      const alpha = clamp(
        (1 - Math.exp((-ink * load * step * step) / (width * (len * 0.52 + size * 0.19)))) *
          (0.83 + 0.32 * r()),
      );
      if (alpha < 0.013) continue;
      const X = x - c * left,
        Y = y - sn * left;
      out.push(
        X,
        Y,
        X + c * 0.3 * len - sn * 0.5,
        Y + sn * 0.3 * len + c * 0.5,
        X + c * 0.72 * len - sn * 0.47,
        Y + sn * 0.72 * len + c * 0.47,
        x + c * right,
        y + sn * right,
        width,
        alpha,
        pigment,
      );
    }
  return Float32Array.from(out);
}
