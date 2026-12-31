import type { Sketch } from './types.ts';
import { clamp, blur } from './focus.ts';
const { min, max, hypot, floor, exp, ceil } = Math;

// A fast optical-depth estimate for allocating strokes. Integrate pieces
// of the actual cubic at the analysis pitch. A half-pixel splat avoids
// concentrating marks at cell boundaries. Calibrate against a real render.
export function loadMap(art: Sketch, w: number, h: number, radius = 2) {
  const p = art.points,
    rx = w / (art.w - 2 * art.margin),
    ry = h / (art.h - 2 * art.margin);
  const ink = new Float32Array(w * h);
  for (let j = 0; j < p.length; j += 11) {
    const l = hypot(p[j + 6] - p[j], p[j + 7] - p[j + 1]);
    const steps = max(4, min(80, ceil(l * max(rx, ry) * 1.45)));
    const paper = p[j + 10] === 3;
    const mass = (l * p[j + 8] * p[j + 9] * rx * ry * 0.79) / steps;
    if (mass <= 0) continue;
    for (let k = 0; k < steps; k++) {
      const t = (k + 0.5) / steps,
        u = 1 - t;
      const a = u * u * u,
        b = 3 * t * u * u,
        c = 3 * t * t * u,
        d = t * t * t;
      const x = (a * p[j] + b * p[j + 2] + c * p[j + 4] + d * p[j + 6] + 0.5) * rx - 0.5;
      const y = (a * p[j + 1] + b * p[j + 3] + c * p[j + 5] + d * p[j + 7] + 0.5) * ry - 0.5;
      const X = floor(x),
        Y = floor(y);
      if (X < 0 || Y < 0 || X + 1 >= w || Y + 1 >= h) continue;
      const value = 6 * t * u * mass,
        v = x - X,
        z = y - Y;
      const pos = X + Y * w;
      if (paper) {
        ink[pos] *= 1 - clamp((1 - v) * (1 - z) * value);
        ink[pos + 1] *= 1 - clamp(v * (1 - z) * value);
        ink[pos + w] *= 1 - clamp((1 - v) * z * value);
        ink[pos + 1 + w] *= 1 - clamp(v * z * value);
      } else {
        ink[pos] += (1 - v) * (1 - z) * value;
        ink[pos + 1] += v * (1 - z) * value;
        ink[pos + w] += (1 - v) * z * value;
        ink[pos + w + 1] += v * z * value;
      }
    }
  }
  for (let i = 0; i < ink.length; i++) ink[i] = 0.76 * (1 - exp(-ink[i]));
  return radius > 0 ? blur(ink, w, h, radius) : ink;
}
