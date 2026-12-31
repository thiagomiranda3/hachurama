import { filaments } from './filaments.ts';
import { clamp, smooth } from './focus.ts';
import { glintAt } from './glints.ts';
import type { CoatLight, CoatFrame } from './fur-direction.ts';
const { max, min, hypot, round, sqrt } = Math;

// A short group of strokes lifts the actual light peak and its shoulders.
// The core stays centered between the measured half-height crossings.
export function catchlights(frame: CoatFrame, source: CoatLight, scale: number) {
  const { w, h, mask, raw } = frame;
  const { low, fine } = source;
  const out: number[] = [];
  const step = min(1, scale);
  for (let y = 9; y < h - 9; y++)
    for (let x = 9; x < w - 9; x++) {
      const i = x + y * w;
      if (
        mask[i] < 0.92 ||
        low[i] < 0.56 ||
        fine[i] > 0.8 ||
        fine[i] > fine[i - 1] ||
        fine[i] > fine[i + 1]
      )
        continue;
      const spot = glintAt(fine, w, x, y);
      if (!spot || spot.contrast < 0.086 || raw[i] > 0.74) continue;
      const q = spot.contrast;
      const reach = (d: number) => {
        const v = fine[i] + q * 0.55;
        for (let k = 1; k <= spot.radius; k++) {
          const b = fine[i + k * d];
          if (b >= v) {
            const a = fine[i + (k - 1) * d];
            return k - 1 + (v - a) / max(0.00001, b - a);
          }
        }
        return spot.radius;
      };
      const left = reach(-1),
        right = reach(1),
        top = reach(-w),
        bottom = reach(w);
      const a = 0.5 * (left + right),
        b = 0.5 * (top + bottom);
      if (max(a, b) > min(a, b) * 2.17 || hypot(a, b) > 6.9 * max(1, scale)) continue;
      const key = smooth((q - 0.09) / 0.21);
      const X = x + (right - left) * 0.5,
        Y = y + (bottom - top) * 0.5;
      const rx = a * (0.87 + 0.17 * key),
        ry = b * (0.87 + 0.17 * key);
      const intensity = (0.16 + 0.84 * key) * smooth((0.81 - raw[i]) / 0.27);
      if (intensity < 0.07) continue;
      const bands = max(3, round((3 * ry) / step));
      for (let t = 0; t < bands; t++) {
        const h = ((t + 0.5) / bands) * 2 - 1;
        const size = rx * sqrt(1 - h * h),
          v = Y + ry * h;
        out.push(
          X - size,
          v,
          X - 0.48 * size,
          v - 0.28 * step,
          X + 0.42 * size,
          v + 0.28 * step,
          X + size,
          v,
          (2.65 * ry * 2) / bands,
          clamp(intensity * (1 - 0.19 * h * h)),
          3,
        );
      }
    }
  return Float32Array.from(out);
}
// Trace bright, narrow lines on both sides of their center. Require
// measured support for every step, even through a tuft of similar hue.
export function paleThreads(frame: CoatFrame, scale: number) {
  const raw = new Float32Array(frame.raw.length);
  for (let i = 0; i < raw.length; i++) raw[i] = 1 - frame.raw[i];
  const p = filaments({ ...frame, raw }, { width: 1.07 * scale, pressure: 1.36, scale });
  for (let i = 10; i < p.length; i += 11) p[i] = 3;
  return Float32Array.from(p);
}
