import { smooth, blur } from './focus.ts';
import type { analyze } from './analysis.ts';
import { penWeight } from './gesture.ts';
import type { Sketch } from './types.ts';

export const neutral = { line: 100, hatch: 100, shade: 100 };
export type Balance = typeof neutral;
export const roles = Object.keys(neutral) as (keyof Balance)[];
export function validBalance(b: Balance) {
  return (
    !!b &&
    typeof b === 'object' &&
    !Array.isArray(b) &&
    Object.keys(b).length === roles.length &&
    roles.every((key) => Number.isInteger(b[key]) && b[key] >= 0 && b[key] <= 180)
  );
}

// A positive weight belongs to hatching, a negative one to shadows.
// The remainder is line work. Keep short, locally dark accents even when
// the surrounding shading is dialed out. A large even shadow gets no such
// protection. This measurement uses the same planes as the drawing pass.
export function classifyInk(
  art: Sketch,
  { fine, mid, low, edge }: ReturnType<typeof analyze>,
  cuts?: { hatchEnd: number; deepEnd: number },
) {
  const { points: p } = art;
  const w = art.w - 2 * art.margin,
    h = art.h - 2 * art.margin;
  const side = Math.max(w, h),
    out = new Float32Array(art.count);
  const wide = blur(low, w, h, side * 0.064);
  let j = 0;
  for (const { name, end } of art.layers) {
    for (; j < end; j++) {
      const k = j * 11;
      if (p[k + 10] === 3) continue;
      const fill = name === 'Shadows' || name === 'Texture';
      const deep = name === 'Finish' && cuts && j < cuts.deepEnd;
      if (!fill && !deep && !(name === 'Finish' && cuts)) continue;
      const x = (p[k] + p[k + 6]) * 0.5,
        y = (p[k + 1] + p[k + 7]) * 0.5;
      const i =
        Math.min(h - 1, Math.max(0, Math.round(y))) * w + Math.min(w - 1, Math.max(0, Math.round(x)));
      const length = Math.hypot(p[k] - p[k + 6], p[k + 1] - p[k + 7]) / side;
      if (!fill && !deep) {
        // A late accent can be a sweeping hatch on a flat surface.
        out[j] = smooth((length - 0.01) / 0.014) * (1 - smooth((edge[i] - 0.014) / 0.11));
        continue;
      }
      const value = fine[i];
      const relief = value - low[i] + 0.65 * (value - mid[i]);
      const local = smooth((value - 0.42) / 0.38) * smooth((relief - 0.034) / 0.19);
      const core = smooth((value - 0.8) / 0.16) * smooth((value - wide[i] - 0.06) / 0.125);
      const accent = Math.max(local, core) * (1 - smooth((length - 0.011) / 0.027));
      out[j] =
        (name === 'Texture' || (name === 'Shadows' && cuts && j < cuts.hatchEnd) ? 1 : -1) *
        (1 - accent);
    }
  }
  return out;
}

export function lineBalance(base: Sketch, mix: Balance = neutral) {
  if (base.protectedFace === null || roles.every((key) => mix[key] === 100)) return base;
  const points = base.points.slice();
  const line = mix.line / 100,
    hatch = mix.hatch / 100,
    shade = mix.shade / 100;
  // Appended manual contours are outside the automatic passes.
  const count = base.toneMix?.length ?? (base.continuous ? base.count : 0);
  for (let j = 0; j < count; j++) {
    const i = 11 * j;
    if (points[i + 10] === 3) continue;
    const tone = base.toneMix?.[j] ?? 0;
    const amount = line + (tone > 0 ? hatch - line : shade - line) * Math.abs(tone);
    if (amount === 1) continue;
    const a = points[i + 9];
    const alpha = amount < 1 ? a * amount : a + (1 - a) * a * (amount - 1);
    const weight = base.protectedFace ? penWeight(points, i, base.protectedFace) : 1;
    points[i + 9] = a + (alpha - a) * weight;
  }
  return { ...base, points };
}
