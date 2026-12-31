import { blur, clamp } from './focus.ts';
import type { Sketch } from './types.ts';

export type Gesture = { width: number; pressure: number; variation: number; slant: number };
export function validGesture(value: Gesture) {
  return (
    value &&
    [value.width, value.pressure, value.variation, value.slant].every(Number.isFinite) &&
    value.width >= 0.7 &&
    value.width <= 1.4 &&
    value.pressure >= 0.7 &&
    value.pressure <= 1.3 &&
    Math.abs(value.slant) <= 1 &&
    value.variation >= 0 &&
    value.variation <= 1
  );
}
// Estimate local paper illumination before measuring dark line cross sections.
// Keep only four bounded summaries. Stroke positions are discarded.
export function measure(pixels: Uint8ClampedArray, w: number, h: number): Gesture {
  const gray = Float32Array.from(
    { length: w * h },
    (_, i) => (pixels[i * 4] * 0.34 + pixels[i * 4 + 1] * 0.57 + pixels[i * 4 + 2] * 0.09) / 255,
  );
  let paper = gray;
  for (const radius of [15, 9, 5]) {
    const average = blur(paper, w, h, radius);
    paper = gray.map((v, i) => Math.max(v, average[i]));
  }
  const strength = gray.map((v, i) => clamp((paper[i] - v - 0.025) / Math.max(0.12, paper[i] - 0.025)));
  const samples: number[] = [],
    widths: number[] = [];
  let angle = 0;
  for (let y = 10; y < h - 10; y++)
    for (let x = 10; x < w - 10; x++) {
      const i = x + y * w,
        s = strength[i];
      if (s < 0.095) continue;
      const horizontal = 2 * s - strength[i - 1] - strength[i + 1];
      const vertical = 2 * s - strength[i - w] - strength[i + w];
      const stride = horizontal > vertical ? 1 : w;
      if (s <= strength[i - stride] || s < strength[i + stride]) continue;
      let width = 1;
      for (const sign of [-1, 1])
        for (let j = 1; j <= 8; j++) {
          if (strength[i + sign * j * stride] < s * 0.46) break;
          width++;
        }
      if (width > 8) continue;
      samples.push(s);
      widths.push(width);
      angle += stride === 1 ? 1 : -1;
    }
  if (samples.length < 80) throw Error('Use a larger, well-lit pen drawing on plain paper.');
  samples.sort((a, b) => a - b);
  widths.sort((a, b) => a - b);
  const at = (q: number) => Math.floor(q * samples.length);
  return {
    width: 0.7 + clamp((widths[at(0.6)] - 0.5) / 4) * 0.7,
    pressure: 0.7 + 0.6 * clamp(samples[at(0.68)] * 1.22),
    variation: clamp(samples[at(0.87)] - samples[at(0.13)]),
    slant: angle / samples.length,
  };
}
export function applyGesture(base: Sketch, gesture?: Gesture) {
  if (!gesture) return base;
  const points = base.points.slice();
  for (let i = 0; i < points.length; i += 11) {
    if (points[i + 10] === 3) continue;
    const dx = points[i + 6] - points[i],
      dy = points[i + 7] - points[i + 1];
    const alignment = (dy * dy - dx * dx) / (dx * dx + dy * dy || 1);
    const shift = Math.sin(points[i] * 0.75 + points[i + 1] * 0.6);
    points[i + 8] *= gesture.width * (1 + alignment * 0.18 * gesture.slant);
    points[i + 9] = clamp(points[i + 9] * gesture.pressure * (1 + shift * 0.26 * gesture.variation));
  }
  return { ...base, points };
}
