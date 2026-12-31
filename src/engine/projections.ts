import { partition } from './cut.ts';
import { blur, smooth } from './focus.ts';
import type { grid } from './background.ts';

const { abs, min, max, round, hypot, log } = Math;
const array = (size: number) => new Float32Array(size);
type Grid = ReturnType<typeof grid>;

// Retain only the component at the chosen focus. Flooding the outside
// afterwards fills enclosed details such as the pupil of a pale animal.
export function connected(mask: Float32Array, w: number, h: number, cx: number, cy: number) {
  const n = w * h,
    stack = new Int32Array(n);
  const filled = array(n);
  const flood = (on: number, mark: number) => {
    let top = 0;
    const push = (i: number) => {
      if (filled[i] !== on) return;
      if (!on && !mask[i]) return;
      filled[i] = mark;
      stack[top++] = i;
    };
    if (!on) push(Math.floor(cy * h) * w + Math.floor(cx * w));
    else for (let i = 0; i < n; i++) if (i < w || i >= n - w || i % w === 0 || i % w === w - 1) push(i);
    while (top) {
      const i = stack[--top];
      if (i % w) push(i - 1);
      if (i % w < w - 1) push(i + 1);
      if (i >= w) push(i - w);
      if (i < n - w) push(i + w);
    }
  };
  flood(0, 1);
  for (let i = 0; i < n; i++) filled[i] = 1 - filled[i];
  flood(1, 2);
  for (let i = 0; i < n; i++) filled[i] = Number(filled[i] !== 2);
  return filled;
}

// Compare the colors across the local normal, not just adjacent pixels.
// A shortcut through a coat can be cheap even if both ends touch real edges.
function unsupported(g: Grid, mask: Float32Array) {
  const { w, h, n, Y, A, B, energy } = g;
  const channels = [Y, A, B].map((f) => blur(f, w, h, 2));
  const field = blur(mask, w, h, 3);
  let weak = 0,
    edges = 0,
    frame = 0,
    area = 0;
  for (let i = 0; i < n; i++) {
    const x = i % w,
      y = Math.floor(i / w);
    if (mask[i]) {
      area++;
      frame += Number(!x || x === w - 1) + Number(!y || y === h - 1);
    }
    const across =
      Number(x < w - 1 && mask[i] !== mask[i + 1]) + Number(i + w < n && mask[i] !== mask[i + w]);
    if (!across) continue;
    const nx = field[x + 1 < w ? i + 1 : i] - field[x ? i - 1 : i];
    const ny = field[i + w < n ? i + w : i] - field[y ? i - w : i];
    const step = 5 / max(0.01, hypot(nx, ny));
    const at = (scale: number) =>
      max(0, min(w - 1, round(x + scale * nx))) + w * max(0, min(h - 1, round(y + scale * ny)));
    const p = at(-step),
      q = at(step);
    let distance = 0;
    for (const v of channels) distance += (v[p] - v[q]) ** 2;
    const contrast = Math.sqrt(distance) / (18 + 0.8 * (energy[p] + energy[q]));
    weak += across * (1 - smooth((contrast - 0.55) / 1.4));
    edges += across;
  }
  // Rails, floorboards and siding often produce a long meandering mask.
  // Include the frame in the perimeter even when the subject is cropped.
  if ((edges + frame) ** 2 > 4 * (4 * Math.PI * area)) return 1;
  return edges ? weak / edges : 1;
}

// The fine residual distinguishes wiry hair from a blurred tree of a similar
// color. Bound its scale to twice the cut resolution even for large uploads.
function fineDetail(g: Grid, data: Uint8ClampedArray, W: number, H: number, mirror: boolean) {
  const { w, h, n } = g;
  const width = min(W, 2 * w),
    height = min(H, 2 * h);
  const raw = array(width * height),
    count = array(width * height);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const k = 4 * (y * W + (mirror ? W - 1 - x : x));
      const i = Math.floor((y * height) / H) * width + Math.floor((x * width) / W);
      raw[i] += 0.3 * data[k] + 0.59 * data[k + 1] + 0.11 * data[k + 2];
      count[i]++;
    }
  for (let i = 0; i < raw.length; i++) raw[i] /= count[i];
  const fine = blur(raw, width, height, 1);
  const high = array(n),
    samples = array(n);
  for (let y = 0, p = 0; y < height; y++)
    for (let x = 0; x < width; x++, p++) {
      const i = Math.floor((y * h) / height) * w + Math.floor((x * w) / width);
      high[i] += abs(raw[p] - fine[p]);
      samples[i]++;
    }
  return blur(
    high.map((v, i) => v / samples[i]),
    w,
    h,
    2,
  );
}

// Color and fine detail vote independently. This allows a dark nose to be
// supported by texture even when it is a better color match for the room.
function votes(
  g: Grid,
  prior: Float32Array,
  radius: Float32Array,
  mask: Float32Array,
  detail: Float32Array,
) {
  const { w, h, n, Y, A, B, energy } = g;
  const inner: number[] = [],
    outer: number[] = [];
  const micro = detail.map((v) => log(1 + v));
  const sharp = blur(
    detail.map((v, i) => log((1 + v * 2) / (2 + energy[i]))),
    w,
    h,
    2,
  );
  for (let i = 0; i < n; i++) {
    const x = ((i % w) + 0.5) / w,
      y = (Math.floor(i / w) + 0.5) / h;
    if (mask[i] && radius[i] < 0.85) inner.push(i);
    if ((x < 0.05 || x > 0.95 || y < 0.05 || y > 0.95 || radius[i] > 1.54) && !mask[i]) outer.push(i);
  }
  if (min(outer.length, inner.length) < 16) return null;
  const samples = (list: number[]) =>
    Array.from({ length: 96 }, (_, i) => list[Math.floor(((i + 0.5) * list.length) / 96)]);
  const pos = samples(inner),
    neg = samples(outer);
  const color = (i: number, j: number) => {
    const y = (Y[i] - Y[j]) / 22,
      a = (A[i] - A[j]) / 6,
      b = (B[i] - B[j]) / 7,
      t = (energy[i] - energy[j]) / 6;
    const q = 1 + y * y + a * a + b * b + t * t * 0.3;
    return 1 / (q * q);
  };
  const texture = (i: number, j: number) => {
    const t = (micro[i] - micro[j]) / 0.37,
      r = (sharp[i] - sharp[j]) / 0.21;
    const q = 1 + t * t + r * r;
    return 1 / (q * q);
  };
  const avg = (list: number[], arr: Float32Array) => list.reduce((s, p) => s + arr[p], 0) / list.length;
  // A large animal can touch the border. The median reduces the effect
  // of a single paw or ear on the brightness of an otherwise clear rim.
  const median = (list: number[]) => list.map((i) => Y[i]).sort((a, b) => a - b)[list.length >> 1];
  const innerLight = avg(pos, Y),
    outerLight = median(neg);
  const contrast = innerLight - outerLight;
  const center = 0.4 * innerLight + 0.6 * outerLight;
  const brightness = (smooth((abs(contrast) - 92) / 56) * Math.sign(contrast)) / 28;
  // Discount unusual colors when the rim itself has little color repetition.
  // Subtract the self-match before counting other similar samples.
  const neighbors =
    neg.reduce((sum, i) => sum + neg.reduce((s, j) => s + color(i, j), -1), 0) / neg.length;
  const diverse = smooth((5 - neighbors) / 4);
  const focus = smooth((avg(pos, micro) - avg(neg, micro) - 0.1) / 0.43);
  const bias = 0.42 * focus * (1 - diverse) - diverse;
  const scores = array(n),
    preference = array(n);
  for (let i = 0; i < n; i++) {
    let f = 1.5,
      b = 0.32,
      l = 0.72,
      r = 0.72;
    for (let j = 0; j < pos.length; j++) {
      f += color(i, pos[j]);
      b += color(i, neg[j]);
      l += texture(i, pos[j]);
      r += texture(i, neg[j]);
    }
    const evidence =
      log(f / b) +
      bias +
      (1 + 1.5 * diverse) * log(l / r) +
      max(-2.7, min(2.7, brightness * (Y[i] - center)));
    preference[i] = smooth(0.5 + evidence / 3);
    scores[i] =
      radius[i] < 0.26 ? 90 : max(-3, min(3, evidence)) + 0.12 * prior[i] + (mask[i] ? 0.52 : 0.08);
  }
  return { scores, preference };
}

// If the outline ran past a strong local light/dark transition, move it
// back onto the photograph's edge. Leave low-contrast patches to the vote.
function align(g: Grid, mask: Float32Array, scores: Float32Array) {
  const { w, h, n, Y } = g;
  const r = round(0.11 * min(w, h));
  const mass = blur(mask, w, h, r);
  const sum = blur(
    Y.map((v, i) => v * mask[i]),
    w,
    h,
    r,
  );
  const mean = blur(Y, w, h, r);
  const local = blur(Y, w, h, 1);
  const adjusted = array(n);
  for (let i = 0; i < n; i++) {
    const p = mass[i];
    const anchor = mask[i] ? 1 : -1;
    if (p < 0.07 || p > 0.93) {
      adjusted[i] = 10 * anchor;
      continue;
    }
    const inside = sum[i] / p,
      outside = (mean[i] - sum[i]) / (1 - p);
    const d = inside - outside;
    const tendency = max(-1, min(1, ((local[i] - (inside + outside) / 2) * Math.sign(d)) / 30));
    adjusted[i] = anchor * 0.62 + scores[i] * 0.45 + 4.5 * smooth((abs(d) - 39) / 36) * tendency;
  }
  return adjusted;
}

type Estimate = { mask: Float32Array; scores?: Float32Array };

// A smooth studio backdrop can create two strong edges. The first lies
// between a pale subject and a darker projection, the second is the actual
// boundary. Keep connected colors that the measured surround cannot explain.
function studio(g: Grid, mask: Float32Array): Estimate | null {
  const { w, h, n, Y, A, B } = g;
  const outside: number[] = [];
  for (let i = 0; i < n; i++) if (!mask[i]) outside.push(i);
  if (outside.length < n * 0.09 || outside.length > n * 0.94) return null;
  const channels = [Y, A, B];
  const samples = Array.from(
    { length: 128 },
    (_, k) => outside[Math.floor(((k + 0.5) * outside.length) / 128)],
  );
  const residual = samples.map((i) => g.energy[i]).sort((a, b) => a - b);
  if (residual[samples.length >> 1] > 0.75) return null;
  const median = channels.map(
    (field) => samples.map((i) => field[i]).sort((a, b) => a - b)[samples.length >> 1],
  );
  // Estimate spread by channel. A smooth brightness gradient says little
  // about how much red-green variation to expect from the same backdrop.
  const spread = channels.map(
    (field, k) =>
      samples.map((i) => abs(field[i] - median[k])).sort((a, b) => a - b)[
        Math.floor(samples.length * 0.8)
      ],
  );
  if (spread[0] > 24 || max(spread[1], spread[2]) > 4) return null;
  const limits = spread.map((noise, k) => max(k === 0 ? 64 : 36, noise * noise * 5));
  const labels = mask.map((_, i) =>
    Number(channels.reduce((sum, field, k) => sum + (field[i] - median[k]) ** 2 / limits[k], 0) > 1),
  );
  const extra = connected(labels, w, h, 0.5, 0.5);
  const added = extra.reduce((s, v, i) => s + v * (1 - mask[i]), 0);
  const removed = mask.reduce((s, v, i) => s + v * (1 - extra[i]), 0);
  if (removed > (n - outside.length) * 0.22) return null;
  if (added < n * 0.002 || added > outside.length * 0.34) return null;
  return { mask: extra, scores: extra.map((v) => v * 2) };
}

// Average over a patch large enough to ignore a few strands, but small
// enough to detect a lost tip. The upper two thirds include the focus
// and ears in a centered portrait. A torso can run into the lower edge.
export function disputed(delta: Float32Array, w: number, h: number) {
  const r = round(0.09 * min(w, h));
  const change = blur(delta, w, h, r);
  // Look only at complete windows. Extending the last column or row
  // would give a single antialiased pixel many votes in a corner.
  for (let y = r; y < Math.ceil((2 * h) / 3); y++)
    for (let x = r; x < w - r; x++) if (change[y * w + x] > 0.35) return true;
  return false;
}

// Only for a centered, unmarked photo. An uncertain pair of cuts must
// retain the full drawing. A tap or a change of frame always takes priority.
export function recheck(
  g: Grid,
  mask: Float32Array,
  prior: Float32Array,
  radius: Float32Array,
  right: Float32Array,
  down: Float32Array,
  data: Uint8ClampedArray,
  W: number,
  H: number,
  mirror: boolean,
): Estimate | null {
  const even = studio(g, mask);
  if (even && unsupported(g, even.mask) <= 0.32) return even;
  const first = unsupported(g, mask);
  if (first < 0.07) return { mask };
  const { w, h, n } = g;
  const estimate = votes(g, prior, radius, mask, fineDetail(g, data, W, H, mirror));
  if (!estimate) return null;
  const { scores, preference } = estimate;
  // Check the completed outline against the soft per-cell evidence before
  // the connectivity and hole-filling steps. Reject even a smooth perimeter
  // if the vote contradicts it across more than one eighth of the frame.
  const trusted = (field: Float32Array) => {
    let disagreement = 0;
    for (let i = 0; i < n; i++) disagreement += abs(field[i] - preference[i]);
    return disagreement <= n / 8;
  };
  const horizontal = right.map((v) => v * 0.5),
    vertical = down.map((v) => v * 0.5);
  const cut = (input: Float32Array) =>
    connected(partition(w, h, input, horizontal, vertical), w, h, 0.5, 0.5);
  const proposed = cut(scores);
  // A failed second cut does not certify the original. Only keep it when
  // both cuts agree near the focus and above it (ears, eyes and snout).
  // A face can be stable even where a torso blends into the lower edge.
  function fallback() {
    if (first > 0.32 || !trusted(mask)) return null;
    if (
      disputed(
        mask.map((v, i) => abs(v - proposed[i])),
        w,
        h,
      )
    )
      return null;
    return { mask };
  }
  const second = unsupported(g, proposed);
  if (second > 0.32 || second > first + 0.08) return fallback();
  const candidate = cut(align(g, proposed, scores));
  const size = candidate.reduce((s, v) => s + v, 0) / n;
  // When the first contour has already failed, a marginal improvement
  // is unreliable. Require at least four fifths support on the final cut.
  const limit = first > 0.32 ? 0.2 : 0.32;
  if (size < 0.06 || size > 0.92 || !trusted(candidate) || unsupported(g, candidate) > limit)
    return fallback();
  // Ignore a correction concentrated on the photo border. Narrow strips of
  // furniture or floor often join the subject where it reaches the frame.
  let rim = 0,
    interior = 0;
  const margin = 0.06 * min(w, h);
  for (let i = 0; i < n; i++)
    if (mask[i] !== candidate[i]) {
      const x = i % w,
        y = Math.floor(i / w);
      if (min(x, y, w - 1 - x, h - 1 - y) < margin) rim++;
      else interior++;
    }
  if (rim > 2 * interior || !interior) return fallback();
  return { mask: candidate, scores };
}

// A wide feather can erase thin projections on both sides at once.
// Limit erosion inside locally supported patches without hardening the rim.
export function retainDetail(g: Grid, mask: Float32Array, field: Float32Array, scores: Float32Array) {
  const support = blur(mask, g.w, g.h, 3);
  for (let i = 0; i < g.n; i++) {
    const force = smooth((scores[i] + 0.45) / 2);
    field[i] = max(field[i], smooth((support[i] - 0.36) / 0.55) * force);
  }
}

// A dark flap can have moderate contrast with noisy paving and a very
// strong edge against a pale coat. Test the rejected area at a wider scale.
// If a connected patch cannot be explained by the dominant ground, keep
// the whole drawing. This evidence alone cannot establish a new boundary.
export function unexplained(g: Grid, mask: Float32Array) {
  const { w, h, n, Y, A, B } = g;
  const surround = blur(mask, w, h, 3);
  const outside: number[] = [];
  for (let i = 0; i < n; i++) if (surround[i] < 0.04) outside.push(i);
  if (outside.length < n * 0.12) return false;
  const samples = Array.from(
    { length: 192 },
    (_, k) => outside[Math.floor(((k + 0.5) * outside.length) / 192)],
  );
  const stats = [Y, A, B].map((channel, j) => {
    const field = blur(channel, w, h, 2);
    const center = samples.map((i) => field[i]).sort((a, b) => a - b)[96];
    const spread = samples.map((i) => abs(field[i] - center)).sort((a, b) => a - b)[153];
    const width = max(j ? 6 : 15, spread * 2.5);
    return { field, center, spread, width };
  });
  if (stats[0].spread > 20 || max(stats[1].spread, stats[2].spread) > 8) return false;
  const evidence = array(n);
  for (let i = 0; i < n; i++) {
    let score = 0;
    for (const { field, center, width } of stats) score += ((field[i] - center) / width) ** 2;
    evidence[i] = Number(score > 1);
  }
  const union = connected(
    evidence.map((v, i) => max(v, mask[i])),
    w,
    h,
    0.5,
    0.5,
  );
  const radius = round(min(w, h) * 0.04);
  const patch = blur(
    evidence.map((v, i) => v * union[i] * Number(surround[i] < 0.04)),
    w,
    h,
    radius,
  );
  for (let y = radius; y < Math.ceil((2 * h) / 3); y++)
    for (let x = radius; x < w - radius; x++) if (patch[y * w + x] > 0.65) return true;
  return false;
}
