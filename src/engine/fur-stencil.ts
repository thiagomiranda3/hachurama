import { blur, smooth, sample } from './focus.ts';
import { removeEmpty } from './background.ts';
import { planCoat, finishCoat } from './fur-finish.ts';
import type { Sketch } from './types.ts';
import type { CoatFrame, CoatLight } from './fur-direction.ts';

type Settings = Parameters<typeof planCoat>[2];
const { min, max, round } = Math;

// When a second estimate isolates the head from a busy scene, retain
// the page's value range, scale and stroke registration until the last
// stage. Re-exposing the cut can turn a broad nose into solid ink.
export function stencilCoat(art: Sketch, f: CoatFrame, light: CoatLight, opts: Settings) {
  const { stencil: m, w, h } = f;
  if (!m) return;
  const mask = new Float32Array(w * h);
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i++) {
      mask[i] = sample(m.mask, m.w, m.h, ((x + 0.5) * m.w) / w - 0.5, ((y + 0.5) * m.h) / h - 0.5);
    }
  const fade = blur(mask, w, h, max(1, round((48 * max(w, h)) / 1376)));
  const target = { ...f, mask, isolated: true, box: m.box };
  const fields = { ...light, fade };
  const model = planCoat(target, fields, opts);
  if (!model) return;
  const p = art.points;
  for (let i = 0; i < p.length; i += 11) {
    const x = (p[i] + p[i + 6]) / 2,
      y = (p[i + 1] + p[i + 7]) / 2;
    const a = sample(mask, w, h, x, y);
    const b = min(sample(mask, w, h, p[i], p[i + 1]), sample(mask, w, h, p[i + 6], p[i + 7]));
    const gain = smooth(a) * (0.21 + 0.79 * b);
    p[i + 9] *= gain;
    if (p[i + 9] < 0.008) p[i + 9] = 0;
  }
  removeEmpty(art);
  finishCoat(art, target, fields, opts, model);
  const [x0, y0, x1, y1] = m.box;
  const left = round(x0 * w),
    top = round(y0 * h),
    right = round(x1 * w),
    bottom = round(y1 * h);
  const margin = max(1, round((106 * max(right - left, bottom - top)) / 1376));
  const a = art.points;
  for (let i = 0; i < a.length; i += 11)
    for (let j = i; j < i + 8; j += 2) {
      a[j] -= left;
      a[j + 1] -= top;
    }
  art.w = right - left + 2 * margin;
  art.h = bottom - top + 2 * margin;
  art.margin = margin;
  art.isolated = true;
  art.box = [left / w, top / h, right / w, bottom / h];
}
