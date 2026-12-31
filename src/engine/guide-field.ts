import type { Request, Sketch } from './types.ts';
import { clearance } from './clearance.ts';
import { smooth } from './focus.ts';

const { max, min, round, floor, ceil, abs, atan2, hypot } = Math;
export type Source = Pick<Request, 'pixels' | 'w' | 'h'>;
type Terrain = { w: number; h: number; cost: Uint8Array };
const maps = new WeakMap<Uint8ClampedArray, { key: string; terrain: Terrain }>();

// A bounded, crop-aligned color field for interactive edits. Keep it local to
// the decoded input. Neither a color sample nor this field enters a recipe.
export function terrainFor(photo: Source, art: Pick<Sketch, 'box' | 'w' | 'h' | 'margin'>) {
  const { pixels, w: W, h: H } = photo;
  const width = art.w - 2 * art.margin,
    height = art.h - 2 * art.margin;
  const scale = min(1, 512 / max(width, height));
  const w = max(2, round(width * scale)),
    h = max(2, round(height * scale));
  const key = [W, H, w, h, ...art.box].join('/');
  const cached = maps.get(pixels);
  if (cached?.key === key) return cached.terrain;

  const [x0, y0, x1, y1] = art.box;
  const cost = new Uint8Array(w * h),
    color = new Uint8Array(w * h * 3);
  const sample = (x: number, y: number) =>
    4 *
    (min(W - 1, max(0, floor((x0 + (x * (x1 - x0)) / w) * W))) +
      min(H - 1, max(0, floor((y0 + (y * (y1 - y0)) / h) * H))) * W);
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i++) {
      const a = sample(x + 0.23, y + 0.23),
        b = sample(x + 0.77, y + 0.23);
      const c = sample(x + 0.23, y + 0.77),
        d = sample(x + 0.77, y + 0.77);
      let high = 0;
      for (let k = 0; k < 3; k++) {
        const p = pixels[a + k],
          q = pixels[b + k],
          r = pixels[c + k],
          s = pixels[d + k];
        color[i * 3 + k] = (p + q + r + s + 2) >> 2;
        high = max(high, max(p, q, r, s) - min(p, q, r, s));
      }
      cost[i] = high;
    }
  // Test the channels before averaging them into brightness. Two nearby
  // swatches can have equal brightness and a strong chromatic boundary.
  const mean = color.slice();
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = (x + y * w) * 3,
        row = 3 * w;
      for (let k = i; k < i + 3; k++) {
        const stripe = (j: number) => color[j - 3] + color[j] + color[j + 3];
        mean[k] = round((stripe(k - row) + stripe(k) + stripe(k + row)) / 9);
      }
    }
  const contrast = (i: number, j: number, plane = color) => {
    const a = abs(plane[i * 3] - plane[j * 3]),
      b = abs(plane[i * 3 + 1] - plane[j * 3 + 1]),
      c = abs(plane[i * 3 + 2] - plane[j * 3 + 2]);
    return 0.58 * max(a, b, c) + 0.42 * (a * 0.34 + b * 0.57 + c * 0.09);
  };
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i++) {
      const high = max(
        cost[i] * 0.68,
        contrast(x ? i - 1 : i, x + 1 < w ? i + 1 : i),
        contrast(y ? i - w : i, y + 1 < h ? i + w : i),
      );
      // The larger baseline catches soft but sustained object boundaries.
      // Blurring first keeps individual threads from filling a textile.
      const wide = max(
        contrast(i - min(x, 3), i + min(w - 1 - x, 3), mean),
        contrast(i - min(y, 3) * w, i + min(h - 1 - y, 3) * w, mean),
      );
      // In deep shadows the same relative step spans fewer input levels.
      // Require a second, wider pair before promoting that step to a cut.
      const value = mean[i * 3] * 0.34 + mean[i * 3 + 1] * 0.57 + mean[i * 3 + 2] * 0.09;
      const dark = smooth((136 - value) / 72);
      const shadow =
        dark > 0 &&
        wide > 20 &&
        high > 6 &&
        max(
          contrast(i - min(x, 5), i + min(w - 1 - x, 5), mean),
          contrast(i - min(y, 5) * w, i + min(h - 1 - y, 5) * w, mean),
        ) >
          53 - 24 * dark;
      cost[i] =
        high >= 76 || wide >= 63 || (wide >= 42 && high >= 18) || shadow
          ? 255
          : round(10 + 56 * smooth((max(high, 1.3 * wide) * (1 + 0.38 * dark) - 6) / 70));
    }
  const terrain = { w, h, cost };
  maps.set(pixels, { key, terrain });
  return terrain;
}

// Build a connected set of seeds from the leading end of the gesture.
// A single swipe through a boundary cannot seed a second patch behind it.
function pathSeeds(p: number[], { w, h, cost }: Terrain) {
  const seeds: { index: number; angle: number }[] = [];
  const span = (i: number) => hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]);
  const length = span(0) + span(2) + span(4);
  if (length < 1) return seeds;
  const steps = ceil(max(span(0), span(2), span(4)) * 7);
  let last = -1;
  for (let k = 0; k <= steps; k++) {
    const t = k / steps,
      u = 1 - t;
    const at = (i: number) =>
      p[i] * u ** 3 + 3 * p[i + 2] * t * u * u + 3 * p[i + 4] * u * t * t + p[i + 6] * t ** 3;
    const slope = (i: number) =>
      (p[i + 2] - p[i]) * u * u + 2 * (p[i + 4] - p[i + 2]) * t * u + (p[i + 6] - p[i + 4]) * t * t;
    const x = floor(at(0)),
      y = floor(at(1)),
      index = x + y * w;
    if (x < 0 || x >= w || y < 0 || y >= h || cost[index] === 255) break;
    if (index === last) continue;
    if (last >= 0 && (cost[(last % w) + y * w] === 255 || cost[x + floor(last / w) * w] === 255)) break;
    const dx = slope(0),
      dy = slope(1);
    if (abs(dx) + abs(dy) < 0.0001) continue;
    seeds.push({ index, angle: atan2(dy, dx) });
    last = index;
  }
  return seeds;
}

// Integer travel costs allow a bounded Dijkstra queue. Four directions
// cost at least 10 and diagonal steps at least 14. Do not cut corners.
export function spread(terrain: Terrain, p: number[], radius: number) {
  const { w: W, h: H, cost } = terrain;
  const seeds = pathSeeds(p, terrain);
  if (!seeds.length || radius < 1) return;
  let left = W,
    top = H,
    right = 0,
    bottom = 0;
  for (const { index: i } of seeds) {
    const x = i % W,
      y = floor(i / W);
    left = min(left, x);
    right = max(right, x);
    top = min(top, y);
    bottom = max(bottom, y);
  }
  const pad = ceil(radius);
  left = max(0, left - pad);
  top = max(0, top - pad);
  const w = min(W, right + pad + 1) - left,
    h = min(H, bottom + pad + 1) - top;
  const cutoff = ceil(radius * 10);
  const distance = new Uint16Array(w * h).fill(cutoff),
    heading = new Float32Array(w * h);
  const buckets: number[][] = Array.from({ length: cutoff }, () => []);
  for (const { index: i, angle } of seeds) {
    const j = (floor(i / W) - top) * w + (i % W) - left;
    if (distance[j] === 0) continue;
    buckets[0].push(j);
    distance[j] = 0;
    heading[j] = angle;
  }
  for (let d = 0; d < cutoff; d++) {
    for (const j of buckets[d]) {
      if (d !== distance[j]) continue;
      const x = j % w,
        y = floor(j / w),
        i = (y + top) * W + x + left;
      for (let v = -1; v <= 1; v++)
        for (let u = -1; u <= 1; u++) {
          if (!(u || v) || x + u < 0 || y + v < 0 || x + u >= w || y + v >= h) continue;
          const k = j + v * w + u;
          if (distance[k] <= d + 10) continue;
          const toll = cost[i + v * W + u];
          if (toll === 255 || (u && v && (cost[i + v * W] === 255 || cost[i + u] === 255))) continue;
          const step = d + (u && v ? round(1.414 * toll) : toll);
          if (step >= distance[k]) continue;
          distance[k] = step;
          heading[k] = heading[j];
          buckets[step].push(k);
        }
    }
  }
  // The entire old and new Bézier, including its tips, must stay inside
  // the reachable footprint. Test smaller hulls near its boundary.
  const stride = w + 1,
    blocked = new Uint32Array(stride * (h + 1));
  for (let y = 0, j = 0; y < h; y++) {
    let sum = 0;
    for (let x = 0; x < w; x++, j++) {
      if (distance[j] >= cutoff) sum++;
      blocked[(y + 1) * stride + x + 1] = blocked[y * stride + x + 1] + sum;
    }
  }
  return { left, top, w, h, cutoff, distance, heading, inside: clearance(blocked, w, h, h, 1) };
}
