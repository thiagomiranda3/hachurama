import type { Sketch } from './types.ts';
import { clamp, smooth } from './focus.ts';

export const tools = [
  'emphasize',
  'protect',
  'direction',
  'exclude',
  'lighten',
  'pressure',
  'fur',
  'metal',
  'skin',
  'contour',
] as const;
export type Mark = { tool: (typeof tools)[number]; radius: number; amount: number; path: number[] };
export function validMark(mark: Mark) {
  return (
    mark &&
    tools.includes(mark.tool) &&
    Number.isFinite(mark.radius) &&
    mark.radius >= 0.005 &&
    mark.radius <= 0.25 &&
    Number.isFinite(mark.amount) &&
    mark.amount >= 0 &&
    mark.amount <= 1 &&
    Array.isArray(mark.path) &&
    mark.path.length === 8 &&
    mark.path.every((n) => Number.isFinite(n) && n >= 0 && n <= 1)
  );
}
// Brush paths live in normalized paper space so recipes are independent of pixel density.
export function edit(base: Sketch, marks: Mark[]) {
  if (!marks.length) return base;
  const additions = marks.filter((m) => m.tool === 'contour').length;
  const p = new Float32Array(base.points.length + 11 * additions);
  p.set(base.points);
  let end = base.points.length;
  const protectedArea = new Float32Array(p.length / 11);
  for (const { tool, path, amount, radius } of marks) {
    const xy = path.map((v, i) => v * (i % 2 ? base.h : base.w) - base.margin);
    if (tool === 'contour') {
      p.set([...xy, 0.35 + radius * 20, amount, 2], end);
      end += 11;
      continue;
    }
    const [x, y, , , , , u, v] = xy,
      dx = u - x,
      dy = v - y,
      norm = dx * dx + dy * dy,
      reach = radius * Math.max(base.w, base.h);
    for (let j = 0; j < end; j += 11) {
      const cx = (p[j] + p[j + 6]) / 2,
        cy = (p[j + 1] + p[j + 7]) / 2;
      const t = clamp(((cx - x) * dx + (cy - y) * dy) / (norm || 1));
      const distance = Math.hypot(cx - x - t * dx, cy - y - t * dy);
      if (distance >= reach) continue;
      const weight = smooth((1 - distance / reach) * 2) * amount * (1 - protectedArea[j / 11]);
      if (tool === 'protect') {
        protectedArea[j / 11] += weight;
        continue;
      }
      if (tool === 'exclude') {
        p[j + 9] *= 1 - weight;
        continue;
      }
      if (p[j + 10] === 3) continue;
      if (tool === 'direction' && norm > 0) {
        const length = Math.hypot(p[j] - p[j + 6], p[j + 1] - p[j + 7]);
        const sign = dx * (p[j + 6] - p[j]) + dy * (p[j + 7] - p[j + 1]) < 0 ? -1 : 1;
        for (let k = 0; k < 4; k++) {
          const d = ((k / 3 - 0.5) * length * sign) / Math.sqrt(norm);
          p[j + 2 * k] += weight * (cx + d * dx - p[j + 2 * k]);
          p[j + 2 * k + 1] += weight * (cy + d * dy - p[j + 2 * k + 1]);
        }
      }
      if (tool === 'pressure') p[j + 8] *= 1 + weight * 0.48;
      if (tool === 'emphasize') p[j + 9] = clamp(p[j + 9] * (1 + weight * 0.76));
      if (tool === 'lighten') p[j + 9] *= 1 - weight * 0.6;
      if (tool === 'skin') p[j + 9] *= 1 - weight * 0.46 * (1 - p[j + 9]);
      if (tool === 'metal') p[j + 9] = clamp(p[j + 9] * (1 + weight * (p[j + 9] - 0.34)));
      if (tool === 'fur') {
        p[j + 8] *= 1 - weight * 0.25;
        for (let k = 0; k < 4; k++) {
          p[j + 2 * k] += weight * 0.25 * (p[j + 2 * k] - cx);
          p[j + 2 * k + 1] += weight * 0.25 * (p[j + 2 * k + 1] - cy);
        }
      }
    }
  }
  const layers = additions ? [...base.layers, { name: 'Contours', end: end / 11 }] : base.layers;
  return { ...base, layers, points: p, count: end / 11 };
}

export const layerNames = ['Texture', 'Shadows', 'Structure', 'Finish', 'Contours'];
export function visibleLayers(base: Sketch, hidden: string[]) {
  if (!hidden.length) return base;
  let start = 0,
    end = 0;
  const layers = [],
    points = new Float32Array(base.points.length);
  for (const layer of base.layers) {
    if (!hidden.includes(layer.name)) {
      points.set(base.points.subarray(start * 11, layer.end * 11), end * 11);
      end += layer.end - start;
      layers.push({ name: layer.name, end });
    }
    start = layer.end;
  }
  return { ...base, points: points.subarray(0, end * 11), layers, count: end };
}
