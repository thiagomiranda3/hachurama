import { study } from './framing.ts';
import { clamp, smooth } from './focus.ts';
import type { frameData, analyze } from './analysis.ts';
import type { Sketch } from './types.ts';

type Grid = ReturnType<typeof study>;
const { abs, min, max, hypot, sin, cos, atan2, round } = Math;

function waterColor(a: number, b: number) {
  return (a < 7 && b < 14) || (a < -14 && b < 32);
}

// Detect a transition rather than a single long line. Sky has low
// curvature. A repeating pattern below the line must have a stronger
// vertical derivative and sit in a cool, reasonably continuous band.
export function horizon(grid: Grid) {
  const { w, h, Y, A, B, E, diff } = grid;
  if (w < 100 || h < 88) return;
  const rows = Array.from({ length: h }, () => ({
    dx: 0,
    dy: 0,
    water: 0,
    clear: 0,
    ripple: 0,
    step: 0,
    support: 0,
  }));
  for (let y = 2; y < h - 2; y++) {
    const row = rows[y];
    for (let x = 2, i = y * w + 2; x < w - 2; x++, i++) {
      const rise = diff(i - 2 * w, i + 2 * w),
        run = diff(i - 2, i + 2);
      row.step += min(30, max(0, rise - run * 1.28));
      if (rise > 6 && rise > 1.52 * run) row.support++;
      row.ripple += min(25, abs(2 * Y[i] - Y[i - w] - Y[i + w]));
      if (E[i] < 16 && Y[i] > 38) row.clear++;
      if (waterColor(A[i], B[i])) row.water++;
      row.dx += min(18, diff(i - 1, i + 1));
      row.dy += min(18, diff(i - w, i + w));
    }
  }
  const span = round(h * 0.11);
  const n = (w - 4) * (span - 1);
  let level = 0,
    confidence = 0;
  for (let y = Math.ceil(0.13 * h); y < 0.79 * h; y++) {
    const { step, support } = rows[y];
    if (support < (w - 4) * 0.53) continue;
    let clear = 0,
      cool = 0,
      light = 0,
      scatter = 0,
      dx = 0,
      dy = 0;
    for (let k = 2; k <= span; k++) {
      const above = rows[y - k],
        below = rows[y + k];
      scatter += below.ripple - above.ripple;
      clear += above.clear;
      cool += below.water;
      dx += below.dx;
      dy += below.dy;
      for (let i = y * w + 2; i < (y + 1) * w - 2; i++) if (Y[i - k * w] - Y[i + k * w] > 4) light++;
    }
    if (clear < 0.7 * n || scatter < 2.25 * n || cool < 0.72 * n || dy < 1.18 * dx || light < 0.49 * n)
      continue;
    const score =
      (step / (w - 4) + (0.25 * scatter) / n) *
      (cool / n) ** 2 *
      (clear / n) ** 1.4 *
      min(1, dy / (dx + 0.2 * n) - 0.36) *
      min(1, scatter / n / 6) *
      min(1, (light / n) * 1.35);
    if (score > confidence) {
      level = y;
      confidence = score;
    }
  }
  if (confidence < 4.5) return;
  // Stop at the first sustained loss of cool, horizontally flowing water.
  const gap = max(3, round(h * 0.028));
  let bottom = h,
    misses = 0;
  for (let y = level; y < h - 2; y++) {
    const { water, dx, dy } = rows[y];
    misses = water < (w - 4) * 0.54 || dy < dx * 1.06 || dy < (w - 4) * 1.1 ? misses + 1 : 0;
    if (misses >= gap) {
      bottom = y - gap + 1;
      break;
    }
  }
  if (bottom - level < 0.045 * h) return;
  return { level: level / h, bottom: bottom / h };
}

type Frame = ReturnType<typeof frameData>;
type Fields = ReturnType<typeof analyze>;

// Guard compact islands, bright foam and dark figures before turning any
// mark. Each cubic keeps its midpoint and the character of its original bend.
export function seascape(
  data: Uint8ClampedArray,
  W: number,
  H: number,
  frame: Frame,
  fields: Fields,
  art: Sketch,
) {
  const grid = study(data, W, H, 384);
  const band = horizon(grid);
  if (!band) return;
  const { w, h } = frame;
  const { fine, mid, low, edge, angle } = fields;
  const horizonY = h * band.level,
    limit = h * band.bottom;
  const stride = w + 1;
  const blocked = new Uint32Array(stride * (h + 1));
  for (let y = 0, i = 0; y < h; y++) {
    let sum = 0;
    for (let x = 0; x < w; x++, i++) {
      const q = Math.floor(((y + 0.5) * grid.h) / h) * grid.w + Math.floor(((x + 0.5) * grid.w) / w);
      const sky = y < horizonY;
      const vertical = abs(sin(angle[i])) > 0.54;
      if (
        y > limit ||
        (!sky &&
          (!waterColor(grid.A[q], grid.B[q]) || (grid.Y[q] > 217 && mid[i] - fine[i] > 0.026))) ||
        edge[i] > (sky ? 0.141 : vertical ? 0.195 : 0.31) ||
        abs(fine[i] - mid[i]) > 0.115 ||
        fine[i] - low[i] > 0.177 ||
        (grid.E[q] > 66 && vertical && edge[i] > 0.112)
      )
        sum++;
      blocked[(y + 1) * stride + x + 1] = blocked[y * stride + x + 1] + sum;
    }
  }
  const p = art.points;
  let start = 0,
    air = 0,
    waves = 0;
  const next = new Float32Array(8);
  const halves = Array.from({ length: 3 }, () => new Float32Array(14));
  // A cubic stays within the convex hull of its controls. Test the
  // enclosing box of each hull, with a nib-sized allowance on all sides.
  function open(v: Float32Array, j: number, depth = 0): boolean {
    const pad = max(2, round(max(w, h) * 0.0019));
    const x0 = min(v[j], v[j + 2], v[j + 4], v[j + 6]);
    const y0 = min(v[j + 1], v[j + 3], v[j + 5], v[j + 7]);
    const x1 = max(v[j], v[j + 2], v[j + 4], v[j + 6]);
    const y1 = max(v[j + 1], v[j + 3], v[j + 5], v[j + 7]);
    if (x0 < 0 || x1 >= w || y0 < 0 || y1 >= limit) return false;
    const a = max(0, (x0 | 0) - pad),
      b = max(0, (y0 | 0) - pad) * stride;
    const c = min(w, (x1 | 0) + pad + 1),
      d = min(h, (y1 | 0) + pad + 1) * stride;
    if (blocked[d + c] - blocked[d + a] === blocked[b + c] - blocked[b + a]) return true;
    if (depth === halves.length || x1 - x0 + y1 - y0 < 7) return false;
    // Split once the hull is large enough to touch a neighboring feature.
    // Each child must still clear the full barrier.
    const half = halves[depth];
    for (let axis = 0; axis < 2; axis++) {
      const u = j + axis;
      half[axis] = v[u];
      half[2 + axis] = 0.5 * (v[u] + v[u + 2]);
      half[4 + axis] = 0.25 * (v[u] + 2 * v[u + 2] + v[u + 4]);
      half[6 + axis] = 0.125 * (v[u] + 3 * v[u + 2] + 3 * v[u + 4] + v[u + 6]);
      half[8 + axis] = 0.25 * (v[u + 2] + 2 * v[u + 4] + v[u + 6]);
      half[10 + axis] = 0.5 * (v[u + 4] + v[u + 6]);
      half[12 + axis] = v[u + 6];
    }
    return open(half, 0, depth + 1) && open(half, 6, depth + 1);
  }
  function reshape(j: number) {
    if (p[j + 10] === 3) return;
    const x = 0.5 * (p[j] + p[j + 6]),
      y = 0.5 * (p[j + 1] + p[j + 7]);
    const sky = y < horizonY;
    if (y < 0 || y >= limit || x < 0 || x >= w || !open(p, j)) return;
    const i = (y | 0) * w + (x | 0);
    const dx = p[j + 6] - p[j],
      dy = p[j + 7] - p[j + 1];
    const length = hypot(dx, dy);
    if (length < 4) return;
    const extent = clamp((y - horizonY) / (h * 0.26));
    const response = smooth((edge[i] - 0.007) / 0.069);
    // Differentiate atmospheric veils from the shorter, denser ripples
    // of distant water. Keep the local tilt of a measured swell.
    const drift = sky
      ? 0.12 * sin(y * 0.009 - x * 0.003) + 0.034 * cos(x * 0.016)
      : 0.028 * sin(0.039 * y + 0.005 * x);
    const slope = drift + response * sin(2 * angle[i]) * 0.17;
    const a = atan2(dy, dx);
    const delta = atan2(sin(2 * (slope - a)), cos(2 * (slope - a))) * 0.5;
    const turn = delta * (sky ? 0.91 - 0.21 * response : 0.97 - 0.09 * response);
    const scale = sky ? 1.32 - 0.27 * response : 0.64 + 0.43 * extent;
    const ca = cos(turn) * scale,
      sa = sin(turn) * scale;
    for (let k = 0; k < 8; k += 2) {
      const u = p[j + k] - x,
        v = p[j + k + 1] - y;
      next[k] = x + u * ca - v * sa;
      next[k + 1] = y + u * sa + v * ca;
    }
    if (!open(next, 0)) {
      // Shorten a long gesture at the edge of an island or the paper.
      for (let k = 0; k < 8; k += 2) {
        next[k] = x + (next[k] - x) * 0.69;
        next[k + 1] = y + (next[k + 1] - y) * 0.69;
      }
      if (!open(next, 0)) return;
    }
    for (let k = 0; k < 8; k++) p[j + k] = next[k];
    const density = sky ? 0.56 + 0.24 * response : 0.61 + 0.19 * response;
    p[j + 9] = clamp((p[j + 9] * density) / scale);
    if (sky) air++;
    else waves++;
  }
  for (const layer of art.layers) {
    const end = layer.end * 11;
    if (layer.name !== 'Structure') for (let i = start; i < end; i += 11) reshape(i);
    start = end;
  }
  return air + waves ? { ...band, air, waves } : undefined;
}
