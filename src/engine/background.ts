import { connected, unexplained, disputed, recheck, retainDetail } from './projections.ts';
import type { Sketch, BackgroundHint } from './types.ts';
import { partition } from './cut.ts';
import { blur, clamp, smooth, sample } from './focus.ts';

const array = (n: number) => new Float32Array(n);
const { min, max, abs, hypot, log, round } = Math;
type Focus = { cx?: number; cy?: number; reach?: number; backgroundHints?: BackgroundHint[] };

export function grid(data: Uint8ClampedArray, W: number, H: number, mirror = false) {
  const k = min(1, 208 / max(W, H));
  const w = max(1, round(W * k)),
    h = max(1, round(H * k)),
    n = w * h;
  const Y = array(n),
    A = array(n),
    B = array(n),
    count = array(n);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const p = 4 * (y * W + (mirror ? W - 1 - x : x));
      const i = Math.floor((y * h) / H) * w + Math.floor((x * w) / W);
      const r = data[p],
        g = data[p + 1],
        b = data[p + 2];
      Y[i] += 0.3 * r + 0.59 * g + 0.11 * b;
      A[i] += r - g;
      B[i] += g - b;
      count[i]++;
    }
  for (let i = 0; i < n; i++) {
    Y[i] /= count[i];
    A[i] /= count[i];
    B[i] /= count[i];
  }
  const mean = blur(Y, w, h, 2);
  const energy = blur(
    Y.map((v, i) => abs(v - mean[i])),
    w,
    h,
    2,
  );
  return { Y, A, B, w, h, n, energy };
}

// Refine the cut using the two local color averages along each boundary.
// This softens staircase artifacts without drawing a high-contrast ring.
function feather(g: ReturnType<typeof grid>, mask: Float32Array) {
  const { w, h, n, Y, A, B } = g;
  const density = blur(mask, w, h, 6);
  const channels = [Y, A, B].map((values) => ({
    values,
    average: blur(values, w, h, 6),
    inside: blur(
      values.map((v, i) => v * mask[i]),
      w,
      h,
      6,
    ),
  }));
  const prior = blur(mask, w, h, 3);
  const refined = mask.slice(),
    evidence = array(n),
    band = array(n);
  let change = 0,
    weight = 0;
  for (let i = 0; i < n; i++) {
    const p = density[i];
    if (p < 0.05 || p > 0.95) continue;
    let distance = 0,
      projection = 0;
    for (const { values, average, inside } of channels) {
      const outside = (average[i] - inside[i]) / (1 - p);
      const difference = inside[i] / p - outside;
      distance += difference * difference;
      projection += (values[i] - outside) * difference;
    }
    const trust = distance / (distance + 24 * 24);
    const coverage = clamp(projection / (distance + 1));
    refined[i] = (1 - trust) * prior[i] + trust * (0.82 * coverage + 0.18 * prior[i]);
    band[i] = 4 * p * (1 - p);
    evidence[i] = trust * band[i];
    change += trust;
    weight++;
  }
  const outsideTexture = blur(
    g.energy.map((v, i) => v * (1 - mask[i])),
    w,
    h,
    6,
  );
  // A structured surround is liable to leave marks just inside the cut.
  // Limit these strokes while retaining edges against a smooth dark backdrop.
  const field = blur(refined, w, h, 1);
  const radius = min(w, h) * 0.06;
  const spread = (a: Float32Array) => blur(blur(a, w, h, radius), w, h, radius * 0.86);
  const broad = spread(mask),
    sum = spread(band),
    edge = spread(evidence);
  for (let i = 0; i < n; i++) {
    const noise = outsideTexture[i] / max(0.25, 1 - density[i]);
    const threshold = 0.18 + 0.46 * smooth((noise - 4) / 10);
    const sharp = smooth((field[i] - threshold) / (0.98 - threshold));
    // When the local contrast fails, taper away over a wide area. This avoids
    // turning an arbitrary cut through a dark coat into a crisp chin.
    const lock = max(smooth((edge[i] / max(0.0005, sum[i]) - 0.48) / 0.36), smooth((noise - 5) / 8));
    const soft = smooth((broad[i] - 0.1) / 0.9);
    field[i] = soft + (sharp - soft) * lock;
  }
  return { mask: field, contrast: change / max(1, weight) };
}

// Compare small neighborhoods in brightness, red-green, green-blue and texture.
// Use a bounded, spatially stratified set of observed colors from both regions.
function likelihood(g: ReturnType<typeof grid>, labels: Float32Array) {
  const { Y, A, B, n, energy } = g;
  const inner: number[] = [],
    outer: number[] = [];
  for (let i = 0; i < n; i++) {
    if (labels[i] >= 0.93) inner.push(i);
    if (labels[i] <= 0.07) outer.push(i);
  }
  if (min(inner.length, outer.length) < 16) return null;
  const samples = (list: number[]) =>
    Array.from({ length: 96 }, (_, i) => list[Math.floor(((i + 0.5) * list.length) / 96)]);
  const foreground = samples(inner),
    background = samples(outer);
  const distance = (i: number, j: number) => {
    const y = (Y[i] - Y[j]) / 36,
      a = (A[i] - A[j]) / 12,
      b = (B[i] - B[j]) / 14,
      t = (energy[i] - energy[j]) / 10;
    const q = 1 + y * y + a * a + b * b + t * t;
    return 1 / (q * q);
  };
  const response = array(n);
  for (let i = 0; i < n; i++) {
    let pos = 0.36,
      neg = 0.36;
    for (let j = 0; j < foreground.length; j++) {
      pos += distance(i, foreground[j]);
      neg += distance(i, background[j]);
    }
    response[i] = log(pos / neg);
  }
  return response;
}

function estimate(
  automatic: boolean,
  mirror: boolean,
  data: Uint8ClampedArray,
  W: number,
  H: number,
  { cx = 0.5, cy = 0.5, reach = 1, backgroundHints = [] }: Focus = {},
) {
  const g = grid(data, W, H, mirror),
    { Y, A, B, w, h, n, energy } = g;
  const short = min(w, h);
  if (short < 36) return null;
  const right = array(n),
    down = array(n),
    radius = array(n),
    prior = array(n),
    seeds = array(n),
    penalty = array(n);
  function bond(i: number, j: number) {
    const d = (Y[i] - Y[j]) ** 2 + 2 * ((A[i] - A[j]) ** 2 + (B[i] - B[j]) ** 2);
    const noise = 10 + 0.54 * (energy[i] + energy[j]);
    return 0.7 + 14 / (1 + d / (noise * noise));
  }
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i++) {
      if (x < w - 1) right[i] = bond(i, i + 1);
      if (y < h - 1) down[i] = bond(i, i + w);
      const u = (x + 0.5) / w,
        v = (y + 0.5) / h;
      const a = ((u - cx) * w) / (0.31 * short + 0.055 * w) / reach;
      const b = ((v - cy) * h) / (0.35 * short + 0.06 * h) / reach;
      const dist = hypot(a, b * (b > 0 ? 0.71 : 1));
      radius[i] = dist;
      prior[i] = max(-3.3, min(2.9, (0.97 - dist) * 3));
      // Optional taps mark overlapping subjects. Only bias the area on the
      // far side of a background hint's bisector with the focus. A keep hint
      // can bring a nearby ear back. The color and edge costs choose the cut.
      for (const [px, py, sign] of backgroundHints) {
        const span = hypot((px - cx) * w, (py - cy) * h);
        if (span < short * 0.07 && sign < 0) continue;
        const tap = hypot((px - u) * w, (py - v) * h);
        const center = hypot((cx - u) * w, (cy - v) * h);
        const across = sign < 0 ? smooth((center - tap) / span + 0.05) : 1;
        const radius = sign < 0 ? min(0.115 * short, 0.47 * span) : 0.053 * short;
        const support = smooth(1.66 - tap / radius);
        const value = -sign * 6.5 * support * across;
        if (abs(value) >= abs(penalty[i])) penalty[i] = value;
      }
      // The lower center often belongs to the chest, even at the frame boundary.
      seeds[i] =
        penalty[i] > 4
          ? 0
          : penalty[i] < -4 || dist < 0.46
            ? 1
            : dist > 1.4 || ((u < 0.055 || u > 0.945 || v < 0.065) && dist > 1)
              ? 0
              : 0.5;
    }
  let mask: Float32Array = seeds;
  for (let pass = 0; pass < 2; pass++) {
    const scores = likelihood(g, pass ? blur(mask, w, h, 3) : mask);
    if (!scores) return null;
    const preference = scores.map((v, i) => {
      const d = radius[i];
      if (d < 0.26 && penalty[i] < 1) return 90;
      return (
        prior[i] +
        max(-3.4, min(3.4, v)) * (pass ? 0.92 : 0.75) -
        smooth((d - 1.4) * 4) * 2 -
        penalty[i]
      );
    });
    mask = connected(partition(w, h, preference, right, down), w, h, cx, cy);
  }
  const cut = automatic ? recheck(g, mask, prior, radius, right, down, data, W, H, mirror) : { mask };
  if (!cut) return null;
  mask = cut.mask;
  if (automatic && unexplained(g, mask)) return null;
  const output = feather(g, mask);
  if (cut.scores) retainDetail(g, mask, output.mask, cut.scores);
  const coverage = mask.reduce((a, b) => a + b, 0) / n;
  if (coverage < 0.06 || coverage > 0.95) return null;
  if (output.contrast < 0.4) return null;
  return {
    w,
    h,
    luma: Y,
    redGreen: A,
    greenBlue: B,
    mask: output.mask,
    coverage,
    contrast: output.contrast,
  };
}

// Integrate every source pixel over a common grid at four times the cut
// resolution. Fractional coverage avoids assigning a whole boundary pixel
// to one side. Integer overlap lengths also make the integral independent
// of traversal order. The studio limits its input to a 2048 px long edge.
export function averagePhoto(data: Uint8ClampedArray, W: number, H: number, w: number, h: number) {
  const sum = new Float64Array(3 * w * h);
  function add(i: number, p: number, a: number) {
    sum[i] += a * data[p];
    sum[i + 1] += a * data[p + 1];
    sum[i + 2] += a * data[p + 2];
  }
  for (let y = 0, p = 0; y < H; y++) {
    const j = Math.floor((y * h) / H);
    const dy = max(0, (y + 1) * h - (j + 1) * H);
    for (let x = 0; x < W; x++, p += 4) {
      const i = Math.floor((x * w) / W);
      const dx = max(0, (x + 1) * w - (i + 1) * W);
      const address = 3 * (j * w + i);
      add(address, p, (w - dx) * (h - dy));
      if (dx) add(address + 3, p, dx * (h - dy));
      if (dy) {
        add(address + 3 * w, p, (w - dx) * dy);
        if (dx) add(address + 3 * w + 3, p, dx * dy);
      }
    }
  }
  const result = new Uint8ClampedArray(w * h * 4);
  for (let i = 0, j = 0; i < result.length; i += 4, j += 3) {
    result[i] = sum[j] / (W * H);
    result[i + 1] = sum[j + 1] / (W * H);
    result[i + 2] = sum[j + 2] / (W * H);
    result[i + 3] = 255;
  }
  return result;
}

export function separate(data: Uint8ClampedArray, W: number, H: number, focus: Focus = {}) {
  const { cx = 0.5, cy = 0.5, reach = 1, backgroundHints = [] } = focus;
  const automatic = cx === 0.5 && cy === 0.5 && reach === 1 && !backgroundHints.length;
  // Two integer reductions preserve the 208 grid and its 2x fine
  // residual. Keep small inputs and all manual hints at native sampling.
  if (automatic && max(W, H) > 208 * 4) {
    const k = 208 / max(W, H);
    const width = max(1, round(W * k)) * 4,
      height = max(1, round(H * k)) * 4;
    if (width <= W && height <= H && min(width, height) >= 36 * 4) {
      data = averagePhoto(data, W, H, width, height);
      W = width;
      H = height;
    }
  }
  const cut = estimate(automatic, false, data, W, H, focus);
  if (!cut || !automatic) return cut;
  // Mirroring changes the pixel bins and the order of stratified samples.
  // A reliable outline should survive either reading direction. A local
  // hint is already an explicit choice, so leave the directed cut alone.
  const other = estimate(true, true, data, W, H, focus);
  if (!other) return null;
  const { w, h, mask } = cut;
  const delta = new Float32Array(mask.length);
  let visible = 0;
  for (let i = 0; i < mask.length; i++) {
    const v = other.mask[i + w - 1 - 2 * (i % w)];
    delta[i] = abs(mask[i] - v);
    mask[i] = max(mask[i], v);
    visible += Number(mask[i] >= 0.5);
  }
  if (disputed(delta, w, h)) return null;
  return { ...cut, coverage: visible / mask.length, contrast: min(cut.contrast, other.contrast) };
}

export type Matte = NonNullable<ReturnType<typeof separate>>;

export function quietStrokes(points: Float32Array, w: number, h: number, matte: Matte, amount: number) {
  const sx = matte.w / w,
    sy = matte.h / h;
  const at = (x: number, y: number) => sample(matte.mask, matte.w, matte.h, x * sx - 0.5, y * sy - 0.5);
  for (let i = 0; i < points.length; i += 11) {
    if (points[i + 10] === 3 && amount < 1) continue;
    const x0 = points[i],
      x1 = points[i + 6],
      y0 = points[i + 1],
      y1 = points[i + 7];
    const x = (x0 + x1 + 3 * (points[i + 2] + points[i + 4])) / 8;
    const y = (y0 + y1 + 3 * (points[i + 3] + points[i + 5])) / 8;
    const mean = 0.6 * at(x, y) + 0.2 * at(x0, y0) + 0.2 * at(x1, y1);
    const opacity = 1 - clamp(amount) * (1 - smooth((mean - 0.08) / 0.91));
    points[i + 9] *= opacity;
  }
}

// Removing empty records after the pen simulation preserves seeded dry-tip
// skips and cumulative layer boundaries. Do not export invisible paths.
export function removeEmpty(sketch: Sketch) {
  const p = sketch.points;
  let read = 0,
    write = 0;
  for (const layer of sketch.layers) {
    for (; read < layer.end * 11; read += 11) {
      if (p[read + 9] <= 0) continue;
      if (sketch.toneMix) sketch.toneMix[write / 11] = sketch.toneMix[read / 11];
      if (read !== write) p.copyWithin(write, read, read + 11);
      write += 11;
    }
    layer.end = write / 11;
  }
  sketch.points = p.slice(0, write);
  sketch.count = write / 11;
  if (sketch.toneMix) sketch.toneMix = sketch.toneMix.slice(0, sketch.count);
  return sketch;
}
