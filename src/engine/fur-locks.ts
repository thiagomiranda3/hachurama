import { clamp, smooth } from './focus.ts';
import type { CoatFlow, CoatFrame, CoatLight } from './fur-direction.ts';
import type { resolve } from './profiles.ts';

const { min, max, abs, round, hypot, sin, cos } = Math;
type Settings = ReturnType<typeof resolve>;
export type FurPencils = {
  at: (x: number, y: number) => number;
  light: (k: number) => number;
  samples: Uint8ClampedArray;
  pigment: (k: number) => { dominant: number; line: number };
};

// Draw a ribbon in one motion. Anchor one dark side and let the light
// fibers converge across it. Keep a continuous sweep on the chest.
// A sharp value change shortens the entire group near lips and lids.
export function locks(
  f: CoatFrame,
  light: CoatLight,
  flow: CoatFlow,
  opts: Settings,
  colors?: FurPencils,
) {
  const { w, h, mask } = f,
    { fine, edge, fade, mid } = light;
  const { at, s, cx, cy, index, radius, depth } = flow;
  let seed = ((opts.seed ?? 928371) ^ 0x11bc5e27) >>> 0;
  const r = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const g = () => r() + r() + r() - 1.5;
  const loc = (x: number, y: number) => min(w - 1, max(0, round(x))) + w * min(h - 1, max(0, round(y)));
  const out: number[] = [];
  for (let layer = 0; layer < 3; layer++) {
    const loose = layer === 2,
      bundle = layer === 1;
    const total = round(
      ((w * h) / s) *
        (loose ? 0.00167 : bundle ? 0.0007 : 0.0149) *
        min(1.3, 0.53 + opts.detail * 0.47),
    );
    for (let k = 0; k < total; k++) {
      seed =
        ((opts.seed ?? 928371) ^ Math.imul(k + 1, 0xd3169a3) ^ Math.imul(layer + 1, 0x2d5fb31)) >>> 0;
      const x = r() * w,
        y = r() * h,
        i = loc(x, y);
      if (mask[i] < 0.56 || edge[i] > 0.155 || fade[i] < 0.34) continue;
      const j = index(x, y);
      const v = depth[j],
        m = mid[i],
        chest = smooth(((y - cy) / h - 0.068) / 0.34);
      const d = radius[j],
        power = smooth((d - 0.14) / 0.48);
      const rim = 1 - smooth((fade[i] - 0.52) / 0.38);
      if (loose && (rim < 0.08 || d < 0.42)) continue;
      if ((v > 0.73 && d < 0.76) || m > 0.86 || abs(m - fine[i]) > 0.132) continue;
      const shade = clamp(0.12 + 0.95 * v + 0.9 * (fine[i] - mid[i]));
      const strength =
        (0.11 + 0.89 * power) *
        (0.52 + 0.48 * smooth((v - 0.012) / 0.25)) *
        (1 - 0.75 * smooth((y / h - 0.85) / 0.15));
      if (!loose && r() > strength + 0.2) continue;
      const a = at(x, y) + g() * (loose ? 0.31 : bundle ? 0.142 : 0.21);
      const u = cos(a),
        b = sin(a);
      const localPeak = flow.crest[j];
      if (localPeak > 0.11 && loose) continue;
      const size =
        flow.length[j] * (1 - 0.7 * localPeak) * (0.5 + 0.22 * power + 0.53 * chest + 0.049 * rim) * s;
      const length = (bundle ? 164 : loose ? 77 : 61) * size * (0.65 + 0.87 * r()) * opts.length;
      let left = 0,
        right = 0;
      const severity = (v > 0.44 ? 0.14 : 0.11) + 0.08 * power;
      for (const sign of [-1, 1]) {
        const end = length * (sign < 0 ? 0.38 : 0.62);
        for (let l = 3 * s; l <= end + 1; l += 3 * s) {
          const X = x + u * l * sign,
            Y = y + b * l * sign,
            z = loc(X, Y);
          const outside = X < 0 || Y < 0 || X >= w - 1 || Y >= h - 1 || mask[z] < 0.43;
          if (outside) {
            if (sign > 0 && d > 0.4 && localPeak < 0.2 && l < end * 0.9)
              right = l + (end - l) * (0.38 + 0.56 * r());
            break;
          }
          if (edge[z] > 0.214 || abs(mid[z] - m) > severity || abs(fine[z] - fine[i]) > severity + 0.06)
            break;
          if (sign < 0) left = l;
          else right = l;
        }
      }
      const L = left + right;
      if (L < max(9 * s, length * (bundle ? 0.5 : 0.35))) continue;
      const X = x - u * left,
        Y = y - b * left;
      const width = min(L * 0.19, (bundle ? 25 : loose ? 13 : 6) * size) * (0.53 + 0.71 * r());
      const bend = 0.122 * g() * L,
        swing = 0.052 * g() * L;
      const amount = bundle ? 8 + round(r() * 10) : loose ? 4 + round(r() * 5) : 1;
      const side = r() < 0.5 ? -1 : 1;
      const base = 0.19 + 0.66 * r();
      const p = colors?.at(x, y) ?? 0;
      const t = colors?.samples;
      const warm = t ? smooth((t[p] - t[p + 2] - 3) / 34) : 0;
      const color = colors?.pigment(p);
      for (let n = 0; n < amount; n++) {
        const lift = bundle ? n < amount * 0.535 : r() < (loose ? 0.24 : 0.18);
        const spot = (bundle ? (lift ? -1 : 1) * side * r() : g()) * width;
        const start = spot + g() * 0.27 * width;
        const end = (0.14 + 0.57 * r()) * spot + g() * 0.12 * width;
        const along = g() * 0.152 * L,
          tip = g() * 0.16 * L;
        const c = bend + 1.23 * spot + g() * width * 0.27,
          e = bend + 0.68 * spot + g() * width * 0.28;
        const gain =
          (0.178 + 0.822 * flow.border(x, y)) *
          base *
          (0.54 + 0.76 * r()) *
          (0.42 + 0.58 * strength) *
          (1 - 0.44 * rim) *
          opts.ink;
        const alpha = clamp(
          gain *
            (1 - 0.56 * localPeak) *
            (lift
              ? 0.46 + 0.39 * shade
              : bundle
                ? 0.21 + 0.68 * shade
                : loose
                  ? 0.21 + 0.41 * shade
                  : 0.092 + 0.41 * shade),
        );
        const pen = (lift ? 1.15 : 1) * (0.48 + 1.07 * r()) * Math.sqrt(s);
        const pigment = lift
          ? 3
          : !color
            ? r() < 0.6
              ? 1
              : 0
            : r() < warm
              ? r() < 0.44
                ? 21
                : r() < 0.22
                  ? 0
                  : r() < 0.35
                    ? 19
                    : 24
              : r() < 0.39
                ? color.line
                : r() < 0.66
                  ? 24
                  : 1;
        if (alpha < 0.014) continue;
        const xx = X + u * along - b * start,
          yy = Y + b * along + u * start,
          xx1 = X + u * (L + tip) - b * end,
          yy1 = Y + b * (L + tip) + u * end;
        if (rim < 0.65 && (abs(mid[loc(xx, yy)] - m) > 0.159 || abs(mid[loc(xx1, yy1)] - m) > 0.159))
          continue;
        if (abs(mid[loc((xx + xx1) * 0.5 - b * c * 0.74, (yy + yy1) * 0.5 + u * c * 0.74)] - m) > 0.145)
          continue;
        // Allow flyaways into blank paper. Stop light bundles on a
        // dark flat surface even if their original seed lay on its rim.
        const q = loc((xx + xx1) * 0.5, (yy + yy1) * 0.5);
        if (lift && mask[q] > 0.48 && mid[q] > 0.64 && max(abs(mid[q] - m), abs(fine[q] - m)) > 0.19)
          continue;
        const softness = lift
          ? 1 - 0.88 * smooth((mid[q] - 0.56) / 0.27) * (1 - smooth(edge[q] / 0.087))
          : 1;
        out.push(
          xx,
          yy,
          X + u * (0.31 * L + 0.53 * along) - b * (c + swing),
          Y + b * (0.31 * L + 0.53 * along) + u * (c + swing),
          X + u * (0.72 * L + 0.48 * tip) - b * (e - swing),
          Y + b * (0.72 * L + 0.48 * tip) + u * (e - swing),
          xx1,
          yy1,
          pen,
          alpha * softness,
          pigment,
        );
      }
    }
  }
  return new Float32Array(out);
}
