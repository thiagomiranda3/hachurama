// Follow visible centerline fragments between junctions. A scan cannot reveal
// stroke order or the actual forces and speeds used by the artist.
export type Quantiles = [number, number, number];
export const features = [
  'length',
  'curve',
  'width',
  'darkness',
  'angle',
  'crossings',
  'spacing',
  'wobble',
] as const;
export type Statistics = Record<(typeof features)[number], Quantiles>;
export function quantiles(values: number[]): Quantiles {
  values.sort((a, b) => a - b);
  const at = (q: number) => values[Math.floor((values.length - 1) * q)] ?? 0;
  return [at(0.1), at(0.5), at(0.9)];
}
function skeleton(ink: Float32Array, w: number, h: number) {
  const d = [-w, 1 - w, 1, 1 + w, w, w - 1, -1, -1 - w];
  const grid = new Uint8Array(ink.length);
  let active: number[] = [];
  for (let y = 2; y < h - 2; y++)
    for (let x = 2; x < w - 2; x++) {
      const i = y * w + x;
      if (ink[i] > 0.095) {
        grid[i] = 1;
        active.push(i);
      }
    }
  const around = (i: number) => {
    let starts = 0;
    for (let k = 0; k < 8; k++) if (!grid[i + d[k]] && grid[i + d[(k + 1) & 7]]) starts++;
    return starts;
  };
  // Two alternating deletion passes remove contour pixels while retaining connectivity.
  for (let pass = 0; pass < 12; pass++) {
    let changed = false;
    for (let phase = 0; phase < 2; phase++) {
      const remove = [];
      for (const i of active) {
        let count = 0;
        for (const v of d) count += grid[i + v];
        if (count < 2 || count > 6 || around(i) !== 1) continue;
        const n = grid[i - w],
          e = grid[i + 1],
          s = grid[i + w],
          a = grid[i - 1];
        if (phase ? n * e * a || n * s * a : n * e * s || e * s * a) continue;
        remove.push(i);
      }
      if (remove.length) {
        changed = true;
        for (const i of remove) grid[i] = 0;
        active = active.filter((i) => grid[i]);
      }
    }
    if (!changed) break;
  }
  return { grid, active, around, d };
}

export function traceStats(
  ink: Float32Array,
  w: number,
  h: number,
  widths: number[],
  dark: number[],
): Statistics {
  const { grid, active, around, d } = skeleton(ink, w, h);
  const degree = new Uint8Array(grid.length),
    seen = new Uint8Array(grid.length);
  const distance = (i: number, j: number) =>
    Math.hypot((i % w) - (j % w), Math.floor(i / w) - Math.floor(j / w));
  const length: number[] = [],
    curve: number[] = [],
    angle: number[] = [],
    wobble: number[] = [],
    spacing: number[] = [],
    crossings: number[] = [];
  const cols = Math.ceil(w / 48),
    tiles = new Uint32Array(cols * Math.ceil(h / 48) * 2);
  // Ignore diagonal shortcuts when an orthogonal step already connects the pair.
  const neighbor = (i: number, k: number) =>
    grid[i + d[k]] && (!(k & 1) || !(grid[i + d[k - 1]] || grid[i + d[(k + 1) & 7]]));
  for (const i of active) {
    const block = 2 * (Math.floor((i % w) / 48) + Math.floor(i / w / 48) * cols);
    tiles[block]++;

    for (let k = 0; k < 8; k++) if (neighbor(i, k)) degree[i]++;
  }
  // A slanted intersection may thin to two three-way junctions with a short bridge.
  // Count it once and exclude single T endings.
  const used = new Uint8Array(grid.length);
  for (const i of active) {
    if (degree[i] < 3 || used[i]) continue;
    const block = 2 * (Math.floor((i % w) / 48) + Math.floor(i / w / 48) * cols);
    if (around(i) >= 4 || degree[i] >= 4) {
      tiles[block + 1]++;
      used[i] = 1;
      continue;
    }
    for (let k = 0; k < 8; k++) {
      if (!neighbor(i, k)) continue;
      let prev = i,
        p = i + d[k];
      for (let step = 1; step < 8 && degree[p] === 2; step++) {
        let q = -1;
        for (let m = 0; m < 8; m++)
          if (neighbor(p, m) && p + d[m] !== prev) {
            q = p + d[m];
            break;
          }
        if (q < 0) break;
        prev = p;
        p = q;
      }
      if (p !== i && degree[p] === 3 && !used[p]) {
        tiles[block + 1]++;
        used[i] = used[p] = 1;
        break;
      }
    }
  }
  for (let i = 0; i < tiles.length; i += 2)
    if (tiles[i] >= 24) crossings.push((100 * tiles[i + 1]) / tiles[i]);
  function follow(start: number) {
    let i = start,
      points: number[] = [];
    while (!seen[i] && degree[i] <= 2) {
      seen[i] = 1;
      points.push(i);
      let next = -1;
      for (let k = 0; k < 8; k++)
        if (neighbor(i, k) && !seen[i + d[k]] && degree[i + d[k]] <= 2) {
          next = i + d[k];
          break;
        }
      if (next < 0) break;
      i = next;
    }
    if (points.length < 7) return;
    let span = 0;
    for (let k = 1; k < points.length; k++) span += distance(points[k - 1], points[k]);
    length.push(span);
    curve.push(1 - distance(start, points.at(-1)!) / span);
    for (let k = 3; k < points.length - 3; k += 4) {
      const l = points[k - 3],
        r = points[k + 3],
        center = points[k];
      const dx = (r % w) - (l % w),
        dy = Math.floor(r / w) - Math.floor(l / w),
        norm = Math.hypot(dx, dy);
      if (norm < 3) continue;
      const theta = Math.atan2(dy, dx);
      angle.push((theta + Math.PI) % Math.PI);
      const off = (p: number) =>
        (((p % w) - (l % w)) * dy - (Math.floor(p / w) - Math.floor(l / w)) * dx) / norm;
      wobble.push(Math.abs(off(center) - 0.5 * (off(points[k - 2]) + off(points[k + 2]))));
      if (k % 12 !== 3) continue;
      const distances = [];
      for (const sign of [-1, 1]) {
        for (let step = 3; step <= 48; step++) {
          const x = Math.round((center % w) + (sign * dy * step) / norm),
            y = Math.round(Math.floor(center / w) - (sign * dx * step) / norm);
          if (x < 1 || x >= w - 1 || y < 1 || y >= h - 1) break;
          const j = y * w + x;
          if (grid[j] && degree[j] === 2) {
            distances.push(step);
            break;
          }
        }
      }
      if (distances.length === 2) spacing.push(Math.min(...distances) / Math.max(...distances));
    }
  }
  for (const i of active) if (degree[i] === 1 && !seen[i]) follow(i);
  for (const i of active) if (degree[i] === 2 && !seen[i]) follow(i);
  return {
    length: quantiles(length),
    curve: quantiles(curve),
    width: quantiles(widths),
    darkness: quantiles(dark),
    angle: quantiles(angle),
    crossings: quantiles(crossings),
    spacing: quantiles(spacing),
    wobble: quantiles(wobble),
  };
}
