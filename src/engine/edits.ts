import { guide, type EditContext } from './guide.ts';
import { candidates } from './spatial.ts';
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
  'brow',
  'beard',
  'glass',
  'wood',
  'fabric',
  'water',
  'stone',
  'leaves',
  'restore',
  'contour',
  'guide',
  'release',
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
export function edit(base: Sketch, marks: Mark[], indexed = true, context: EditContext = {}) {
  if (!marks.length) return base;
  const additions = marks.filter((m) => m.tool === 'contour').length;
  const p = new Float32Array(base.points.length + 11 * additions);
  p.set(base.points);
  let end = base.points.length;
  const protectedArea = new Float32Array(p.length / 11);
  for (const [index, mark] of marks.entries()) {
    const { tool, path, amount, radius } = mark;
    const changed = index === marks.length - 1 ? context.changed : undefined;
    if (tool === 'guide') {
      guide(base, p, mark, protectedArea, { source: context.source, changed }, indexed);
      continue;
    }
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
    const nearby = indexed ? candidates(base, x, y, u, v, reach, end) : null;
    for (let m = 0; m < (nearby ? nearby.length : end / 11); m++) {
      const j = nearby ? nearby[m] : m * 11;
      const cx = (p[j] + p[j + 6]) / 2,
        cy = (p[j + 1] + p[j + 7]) / 2;
      const t = clamp(((cx - x) * dx + (cy - y) * dy) / (norm || 1));
      const distance = Math.hypot(cx - x - t * dx, cy - y - t * dy);
      if (distance >= reach) continue;
      const coverage = smooth((1 - distance / reach) * 2) * amount;
      if (tool === 'release') {
        const removed = protectedArea[j / 11] * coverage;
        if (removed > 0) changed?.(j / 11, removed);
        protectedArea[j / 11] -= removed;
        continue;
      }
      const weight = coverage * (1 - protectedArea[j / 11]);
      if (tool === 'protect') {
        if (weight > 0) changed?.(j / 11, weight);
        protectedArea[j / 11] += weight;
        continue;
      }
      if (tool === 'restore') {
        if (j < base.points.length)
          for (let k = 0; k < 10; k++) p[j + k] += weight * (base.points[j + k] - p[j + k]);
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
      if (tool === 'brow' || tool === 'beard') {
        const u = p[j + 6] - p[j],
          v = p[j + 7] - p[j + 1],
          length = Math.hypot(u, v);
        // Keep dense contours fixed. Favor short, parallel hair marks on a beard.
        const mix = weight * (1 - smooth((p[j + 9] - 0.52) / 0.37));
        const sign = dx * u + dy * v < 0 ? -1 : 1;
        const a = norm > 0 ? Math.atan2(sign * dy, sign * dx) : Math.atan2(v, u);
        const cap = Math.max(base.w, base.h) * (tool === 'beard' ? 0.009 : 0.016);
        const target = Math.min(length, cap * (0.75 + 0.25 * Math.sin(0.7 * cx + 0.9 * cy)));
        for (let k = 0; k < 4; k++) {
          const along = (k / 3 - 0.5) * target;
          const across = k === 1 || k === 2 ? target * (tool === 'brow' ? -0.065 : 0.021) : 0;
          p[j + 2 * k] += mix * (cx + along * Math.cos(a) - across * Math.sin(a) - p[j + 2 * k]);
          p[j + 2 * k + 1] +=
            mix * (cy + along * Math.sin(a) + across * Math.cos(a) - p[j + 2 * k + 1]);
        }
        p[j + 8] *= 1 - 0.15 * mix;
      }
      if (tool === 'pressure') p[j + 8] *= 1 + weight * 0.48;
      if (tool === 'emphasize') p[j + 9] = clamp(p[j + 9] * (1 + weight * 0.76));
      if (tool === 'lighten') p[j + 9] *= 1 - weight * 0.6;
      if (tool === 'skin') p[j + 9] *= 1 - weight * 0.46 * (1 - p[j + 9]);
      if (tool === 'metal') p[j + 9] = clamp(p[j + 9] * (1 + weight * (p[j + 9] - 0.34)));
      if (tool === 'glass') p[j + 9] *= 1 - weight * (0.3 + 0.6 * Math.sin(cx * 0.09 + cy * 0.03) ** 8);
      if (tool === 'stone' || tool === 'leaves') {
        const shrink = weight * (tool === 'stone' ? 0.78 : 0.48);
        for (let k = 0; k < 4; k++) {
          p[j + 2 * k] += shrink * (cx - p[j + 2 * k]);
          p[j + 2 * k + 1] += shrink * (cy - p[j + 2 * k + 1]);
        }
        p[j + 8] *= 1 + shrink;
      }
      if (tool === 'water' || tool === 'wood' || tool === 'fabric') {
        const a = tool === 'water' ? 0.055 * Math.sin(cx * 0.1 + cy * 0.04) : Math.atan2(dy, dx);
        const bend = tool === 'fabric' ? 2.6 : tool === 'water' ? 0.7 : 1.15;
        const length = Math.hypot(p[j + 6] - p[j], p[j + 7] - p[j + 1]);
        const blend = weight * (1 - 0.81 * p[j + 9]);
        for (let k = 0; k < 4; k++) {
          const along = (k / 3 - 0.5) * length;
          const across = (k === 1 || k === 2 ? 1 : 0) * bend * Math.sin(cx * 0.016 + cy * 0.028 + k);
          p[j + 2 * k] += blend * (cx + along * Math.cos(a) - across * Math.sin(a) - p[j + 2 * k]);
          p[j + 2 * k + 1] +=
            blend * (cy + along * Math.sin(a) + across * Math.cos(a) - p[j + 2 * k + 1]);
        }
        if (tool === 'fabric')
          p[j + 9] *= 1 - 0.38 * weight * (0.5 + 0.5 * Math.sin(cx * 0.08 + cy * 0.02));
      }
      if (tool === 'fur') {
        p[j + 8] *= 1 - weight * 0.25;
        for (let k = 0; k < 4; k++) {
          p[j + 2 * k] += weight * 0.25 * (p[j + 2 * k] - cx);
          p[j + 2 * k + 1] += weight * 0.25 * (p[j + 2 * k + 1] - cy);
        }
      }
    }
  }
  context.protected?.(protectedArea);
  // Repeated brush passes must not create unbounded marks.
  for (let j = 0; j < end; j += 11) {
    p[j + 8] = Math.max(0.02, Math.min(12, p[j + 8]));
    for (let k = 0; k < 8; k++)
      if (p[j + k] !== base.points[j + k])
        p[j + k] = Math.max(
          -(base.margin ?? 0),
          Math.min((k % 2 ? base.h : base.w) - (base.margin ?? 0), p[j + k]),
        );
  }
  const layers = additions ? [...base.layers, { name: 'Contours', end: end / 11 }] : base.layers;
  let tipPressure = base.tipPressure;
  if (tipPressure && additions) {
    const full = new Float32Array(end / 11);
    full.set(tipPressure);
    for (let i = tipPressure.length; i < full.length; i++) full[i] = p[11 * i + 9];
    tipPressure = full;
  }
  return { ...base, layers, points: p, count: end / 11, tipPressure };
}

export const layerNames = [
  'Base',
  'Color',
  'Glaze',
  'Texture',
  'Shadows',
  'Structure',
  'Finish',
  'Strands',
  'Flyaways',
  'Edges',
  'Spokes',
  'Midtones',
  'Coat',
  'Accents',
  'Contours',
];
export function visibleLayers(base: Sketch, hidden: string[]) {
  if (!hidden.length) return base;
  const tipPressure = base.tipPressure && new Float32Array(base.count);
  const toneMix = base.toneMix && new Float32Array(base.count);
  let start = 0,
    end = 0;
  const layers = [],
    points = new Float32Array(base.points.length);
  for (const layer of base.layers) {
    if (!hidden.includes(layer.name)) {
      if (tipPressure && base.tipPressure)
        tipPressure.set(base.tipPressure.subarray(start, layer.end), end);
      if (toneMix && base.toneMix) toneMix.set(base.toneMix.subarray(start, layer.end), end);
      points.set(base.points.subarray(start * 11, layer.end * 11), end * 11);
      end += layer.end - start;
      layers.push({ name: layer.name, end });
    }
    start = layer.end;
  }
  return {
    ...base,
    toneMix: toneMix?.subarray(0, end),
    tipPressure: tipPressure?.subarray(0, end),
    points: points.subarray(0, end * 11),
    layers,
    count: end,
  };
}
