import type { Sketch } from './types.ts';
import type { Mark } from './edits.ts';
import { candidates } from './spatial.ts';
import { penWeight } from './gesture.ts';
import { terrainFor, spread, type Source } from './guide-field.ts';
import { smooth } from './focus.ts';

const { cos, sin, atan2, abs, min, max, floor } = Math;
export type EditContext = {
  source?: Source;
  // Only the final gesture reports its effect to the preview.
  changed?: (index: number, weight: number) => void;
  protected?: (weights: Float32Array) => void;
};

// Move the shading on both sides of a curved gesture. Never add strokes
// and never let a newly rotated curve cross a hard image boundary.
export function guide(
  base: Sketch,
  p: Float32Array,
  mark: Mark,
  protection: Float32Array,
  context: EditContext,
  indexed = true,
) {
  const { source, changed } = context;
  const { toneMix, protectedFace: face, margin } = base;
  if (!source || !toneMix || !mark.amount || face === null || base.continuous) return;
  const plane = terrainFor(source, base);
  const sx = plane.w / (base.w - 2 * margin),
    sy = plane.h / (base.h - 2 * margin);
  const path = mark.path.map((v, i) =>
    i % 2 ? (v * base.h - margin) * sy : (v * base.w - margin) * sx,
  );
  const region = spread(plane, path, mark.radius * max(base.w, base.h) * min(sx, sy));
  if (!region) return;
  const { left, top, w, h, distance, heading, inside, cutoff } = region;
  const nearby = indexed
    ? candidates(base, left / sx, top / sy, (left + w) / sx, (top + h) / sy, 1, base.points.length)
    : undefined;
  const near = new Float32Array(8),
    next = new Float32Array(8);
  function open(v: Float32Array, j: number) {
    for (let k = 0; k < 8; k += 2) {
      near[k] = v[j + k] * sx - left;
      near[k + 1] = v[j + k + 1] * sy - top;
    }
    return inside(near, 0);
  }
  const count = nearby?.length ?? base.count;
  for (let m = 0; m < count; m++) {
    const i = nearby ? nearby[m] : m * 11,
      n = i / 11;
    if (!toneMix[n] || p[i + 10] === 3 || p[i + 9] <= 0 || protection[n] >= 1) continue;
    const x = (p[i] + p[i + 6]) * 0.5,
      y = (p[i + 1] + p[i + 7]) * 0.5;
    const X = floor(x * sx) - left,
      Y = floor(y * sy) - top;
    if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
    const j = Y * w + X;
    if (distance[j] >= cutoff || !open(p, i) || (face && penWeight(p, i, face) < 1)) continue;
    const weight =
      mark.amount * (1 - protection[n]) * abs(toneMix[n]) * smooth(1 - distance[j] / cutoff);
    const dx = p[i + 6] - p[i],
      dy = p[i + 7] - p[i + 1];
    if (dx * dx + dy * dy < 4) continue;
    const relative = heading[j] - atan2(dy, dx);
    const rotation = 0.5 * atan2(sin(2 * relative), cos(2 * relative)) * weight;
    if (abs(rotation) < 0.002) continue;
    const a = cos(rotation),
      b = sin(rotation);
    for (let k = 0; k < 8; k += 2) {
      const u = p[i + k] - x,
        v = p[i + k + 1] - y;
      next[k] = x + a * u - b * v;
      next[k + 1] = y + b * u + a * v;
    }
    if (!open(next, 0) || (face && penWeight(next, 0, face) < 1)) continue;
    p.set(next, i);
    changed?.(n, weight);
  }
}
