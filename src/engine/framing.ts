import type { Region } from './types.ts';
import { smooth, blur } from './focus.ts';
// Measure structure and color on a coarse grid.
export function study(data: Uint8ClampedArray, W: number, H: number, limit = 220) {
  const s = Math.min(1, limit / Math.max(W, H)),
    w = Math.max(3, Math.round(W * s)),
    h = Math.max(3, Math.round(H * s)),
    n = w * h;
  const [Y, A, B, N, E] = Array.from({ length: 5 }, () => new Float32Array(n));
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = Math.floor((y * h) / H) * w + Math.floor((x * w) / W),
        j = 4 * (x + y * W);
      const r = data[j],
        g = data[j + 1],
        b = data[j + 2];
      Y[i] += 0.34 * r + 0.57 * g + 0.09 * b;
      A[i] += r - g;
      B[i] += g - b;
      N[i]++;
    }
  for (let i = 0; i < n; i++) {
    Y[i] /= N[i];
    A[i] /= N[i];
    B[i] /= N[i];
  }
  const diff = (i: number, j: number) => Math.hypot(Y[i] - Y[j], A[i] - A[j], B[i] - B[j]);
  let core = 0,
    sides = 0,
    top = 0,
    c = 0,
    d = 0,
    t = 0;
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = x + y * w,
        u = Math.abs(x / w - 0.5),
        v = y / h;
      E[i] = Math.min(85, Math.hypot(diff(i - 1, i + 1), diff(i - w, i + w)));
      if (v < 0.165) {
        top += E[i];
        t++;
      }
      if (v > 0.2 && v < 0.74) {
        if (u < 0.181) {
          core += E[i];
          c++;
        }
        if (u > 0.35) {
          sides += E[i];
          d++;
        }
      }
    }
  return {
    w,
    h,
    Y,
    A,
    B,
    E,
    diff,
    core: core / (c || 1),
    sides: sides / (d || 1),
    top: top / (t || 1),
  };
}

// Follow both sides of the subject against a quiet background.
// Avoid cutting into the face or hair with an inner ellipse.
function silhouette({ w, h, E, diff }: ReturnType<typeof study>) {
  const mask = new Float32Array(w * h),
    cx = Math.floor(w * 0.5);
  let top = 0;
  for (let y = Math.floor(h * 0.04); y < 0.41 * h; y++) {
    let count = 0;
    for (let x = Math.floor(w * 0.37); x < w * 0.63; x++) if (E[y * w + x] > 22) count++;
    if (count > w * 0.035) {
      top = y;
      break;
    }
  }
  if (!top) return null;
  const ends = (sign: number) => {
    const m = Math.floor(0.47 * w);
    let prev = new Float32Array(m),
      curr = prev.slice();
    const link = new Uint16Array(m * h);
    for (let y = top; y < h; y++) {
      const v = y / h;
      const width =
        w *
        (0.2 + 0.25 * smooth((v - 0.67) / 0.17)) *
        Math.sqrt(smooth((y - top) / (h * 0.14)) * 0.96 + 0.04);
      for (let j = 0; j < m; j++) {
        const i = cx + j * sign + y * w;
        let best = -Infinity,
          pick = j;
        for (let k = Math.max(0, j - 9); k <= Math.min(m - 1, j + 9); k++) {
          const value = prev[k] - 0.16 * Math.abs(k - j) - 0.019 * (k - j) ** 2;
          if (value > best) {
            best = value;
            pick = k;
          }
        }
        const border = Math.min(2.3, diff(i - 2 * sign, i + 2 * sign) / 34) + Math.min(2, E[i] / 36);
        curr[j] = best + border - 0.0033 * (j - width) ** 2 + 0.022 * j;
        link[y * m + j] = pick;
      }
      [prev, curr] = [curr, prev];
    }
    const rows = new Uint16Array(h);
    let j = prev.indexOf(Math.max(...prev));
    for (let y = h - 1; y >= top; y--) {
      rows[y] = cx + j * sign;
      j = link[y * m + j];
    }
    return rows;
  };
  const left = ends(-1),
    right = ends(1);
  // Prevent sharp shadows from pulling the outline inward.
  const centers = [],
    spans = [];
  for (let y = Math.max(top, Math.round(h * 0.34)); y < 0.55 * h; y++) {
    centers.push((left[y] + right[y]) / 2);
    spans.push(right[y] - left[y]);
  }
  const median = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1];
  const axis = median(centers),
    span = median(spans);
  if (!span) return null;
  let count = 0;
  for (let y = top; y < h; y++) {
    const keep = smooth((y - top) / (0.12 * h)) * (1 - smooth((y / h - 0.68) / 0.1));
    const half = span * (0.499 - 0.091 * smooth((y / h - 0.55) / 0.135)) * keep;
    left[y] = Math.max(0, Math.floor(Math.min(left[y], axis - half)));
    right[y] = Math.min(w - 1, Math.ceil(Math.max(right[y], axis + half)));
    if (right[y] - left[y] > 0.26 * w) count++;
    for (let x = left[y]; x <= right[y]; x++) mask[x + w * y] = 1;
  }
  if (count < h * 0.4) return null;
  return { w, h, mask: blur(mask, w, h, 1), box: [0, Math.max(0, top / h - 0.045), 1, 1], bust: true };
}
export function choose(data: Uint8ClampedArray, W: number, H: number, region: Region | null) {
  if (Math.min(W, H) < 65 || !region) return null;
  const metrics = study(data, W, H);
  const { core, sides, top } = metrics;
  if (H > W && core > 10 && sides < core * 0.32 && top < core * 0.45) return silhouette(metrics);
  const [x, y, u, v] = region.box;
  // Require sufficient height and central contrast before isolating a subject.
  if (
    W >= H &&
    v - y > 0.54 &&
    u - x < 0.54 &&
    (u - x) * W < (v - y) * H &&
    core > sides * 1.13 &&
    core > top * 1.29 &&
    y > 0.055 &&
    v < 0.95
  )
    return region;
  return null;
}

// A screenshot bar has a sharp horizontal edge, a flat color and sparse icons.
export function topStrip(data: Uint8ClampedArray, w: number, h: number) {
  if (h < w || w < 200) return 0;
  const sample = (x: number, y: number) => 4 * (y * w + x);
  const delta = (a: number, b: number) =>
    Math.abs(data[a] - data[b]) +
    Math.abs(data[a + 1] - data[b + 1]) +
    Math.abs(data[a + 2] - data[b + 2]);
  for (let y = Math.max(4, Math.round(h * 0.015)); y < h * 0.08; y++) {
    let cut = 0;
    for (let x = 0; x < w; x += 4) {
      const i = sample(x, y);
      if (delta(i, i - 4 * w) > 83) cut++;
    }
    if (cut * 4 < w * 0.93) continue;
    let flat = 0,
      white = 0,
      n = 0;
    for (let j = 0; j < y; j += 2)
      for (let x = 0; x < w; x += 3) {
        const i = sample(x, j);
        if (delta(0, i) < 10) flat++;
        if (Math.min(...data.subarray(i, i + 3)) > 230) white++;
        n++;
      }
    if (flat / n > 0.65 && white / n > 0.015 && white / n < 0.31) return y / h;
  }
  return 0;
}
