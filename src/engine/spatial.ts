import type { Sketch } from './types.ts';

// Brush transforms preserve the midpoint until the final paper clip.
// Index the immutable base, include a guard for rounding and always check new contours.
const grid = 32;
const maps = new WeakMap<Float32Array, { cells: number[][]; side: number }>();
export function candidates(
  base: Sketch,
  x: number,
  y: number,
  u: number,
  v: number,
  r: number,
  end: number,
) {
  const p = base.points;
  let index = maps.get(p);
  if (!index) {
    const cells = Array.from({ length: grid * grid }, () => [] as number[]),
      side = Math.max(base.w, base.h) / grid;
    for (let j = 0; j < p.length; j += 11) {
      const a = cell((p[j] + p[j + 6]) * 0.5, side),
        b = cell((p[j + 1] + p[j + 7]) * 0.5, side);
      cells[a + grid * b].push(j);
    }
    index = { cells, side };
    maps.set(p, index);
  }
  const { cells, side } = index,
    result: number[] = [];
  const left = cell(Math.min(x, u) - r - 2, side),
    right = cell(Math.max(x, u) + r + 2, side);
  const top = cell(Math.min(y, v) - r - 2, side),
    bottom = cell(Math.max(y, v) + r + 2, side);
  for (let b = top; b <= bottom; b++)
    for (let a = left; a <= right; a++) {
      const list = cells[a + b * grid];
      for (let k = 0; k < list.length; k++) result.push(list[k]);
    }
  for (let j = p.length; j < end; j += 11) result.push(j);
  return result;
}
function cell(x: number, side: number) {
  return Math.min(grid - 1, Math.max(0, Math.floor(x / side)));
}

function bounds(p: Float32Array, j: number) {
  const pad = p[j + 8] * 2 + 3;
  return [
    Math.min(p[j], p[j + 2], p[j + 4], p[j + 6]) - pad,
    Math.min(p[j + 1], p[j + 3], p[j + 5], p[j + 7]) - pad,
    Math.max(p[j], p[j + 2], p[j + 4], p[j + 6]) + pad,
    Math.max(p[j + 1], p[j + 3], p[j + 5], p[j + 7]) + pad,
  ];
}
// Compare the actual cubics, including previous bounds for undo and deletion.
export function damage(before: Sketch, after: Sketch) {
  const a = before.points,
    b = after.points;
  let l = Infinity,
    t = Infinity,
    r = -Infinity,
    d = -Infinity;
  for (let j = 0; j < Math.max(a.length, b.length); j += 11) {
    let k = 0;
    while (k < 11 && a[j + k] === b[j + k]) k++;
    if (k === 11) continue;
    for (const p of [a, b]) {
      if (j >= p.length) continue;
      const box = bounds(p, j);
      l = Math.min(l, box[0]);
      t = Math.min(t, box[1]);
      r = Math.max(r, box[2]);
      d = Math.max(d, box[3]);
    }
    if ((r - l) * (d - t) > after.w * after.h * 0.43) return null;
  }
  if (!Number.isFinite(l)) return { box: [], sketch: after };
  // Repaint every overlapping mark in original order, including paper highlights.
  const indices: number[] = [];
  for (let j = 0; j < b.length; j += 11) {
    const box = bounds(b, j);
    if (box[0] <= r && box[1] <= d && box[2] >= l && box[3] >= t) indices.push(j);
  }
  const points = new Float32Array(indices.length * 11);
  for (let i = 0; i < indices.length; i++)
    for (let k = 0; k < 11; k++) points[11 * i + k] = b[indices[i] + k];
  const tipPressure =
    after.tipPressure && Float32Array.from(indices, (i) => after.tipPressure![i / 11]);
  return { box: [l, t, r, d], sketch: { ...after, count: indices.length, points, tipPressure } };
}
