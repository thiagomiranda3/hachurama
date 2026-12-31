import { blur, sample, smooth } from './focus.ts';
import { study } from './framing.ts';
import type { Sketch } from './types.ts';
import { measuredSpokes } from './spokes.ts';
import { instruments, type resolve } from './profiles.ts';

type Grid = ReturnType<typeof study>;
type Pitch = { step: number; value: number };
type Tile = { i: number; Y: number; A: number; B: number; energy: number; gap: Pitch[] };
const { min, max, abs, sqrt, hypot, round } = Math;
const spacing = 24;

// Look for a repeat after a genuine trough in the correlation curve.
// Scale by the local amplitude so flat tiles carry no vote.
function pitch(
  signal: Float32Array,
  length: number,
  width: number,
  stride: number,
  across: number,
  near: number,
  other: number,
  limit: number,
): Pitch {
  const begin = max(1, near - 37),
    end = min(length - 1, near + 37);
  const left = max(1, other - 20),
    right = min(width - 1, other + 20);
  let last = 0,
    old = 0,
    rms = 0,
    trough = 1,
    step = 0,
    value = 0;
  for (let d = 1; d <= limit && d <= 0.5 * (end - begin) + 1; d++) {
    let x = 1,
      y = 1,
      sum = 0,
      n = 0;
    for (let row = begin; row < end - d; row++) {
      for (let u = left; u < right; u += 3) {
        const i = row * stride + u * across,
          a = signal[i],
          b = signal[i + d * stride];
        x += a * a;
        y += b * b;
        sum += a * b;
        n++;
      }
    }
    const c = sum / sqrt(x * y);
    if (d >= 3 && last >= c && last > old && last > 0) {
      const score =
        last * (0.35 + 0.65 * smooth((last - trough - 0.065) / 0.25)) * smooth((rms - 2.1) / 7.1);
      if (score > value) {
        value = score;
        step = d - 1;
      }
    }
    trough = min(trough, c);
    old = last;
    last = c;
    rms = sqrt(((x + y) * 0.5) / max(1, n));
  }
  return { step, value };
}

function support(a: Pitch, d: number) {
  return (
    smooth((a.value - 0.11) / 0.18) *
    smooth((max(2.3, 0.17 * d) - abs(a.step - d)) / max(1.5, 0.12 * d))
  );
}
function median(
  tiles: Tile[],
  key: 'Y' | 'A' | 'B' | 'energy',
  axis: number,
  d: number,
  count: number,
) {
  const sorted = tiles.slice().sort((a, b) => a[key] - b[key]);
  let middle = count * 0.5;
  for (const row of sorted) if ((middle -= support(row.gap[axis], d)) <= 0) return row[key];
  return 0;
}

// A bright surround between dark shutters is often just the building.
// Trace such areas inward from the photo edge. A light object separated
// from the edge by the wall can still interrupt the pattern.
function brightSurround(tiles: Tile[], columns: number, light: number) {
  const outside = new Uint8Array(tiles.length),
    pending: number[] = [];
  function add(i: number) {
    if (i < 0 || i >= tiles.length || outside[i] || tiles[i].Y < light + 42) return;
    outside[i] = 1;
    pending.push(i);
  }
  for (let i = 0; i < tiles.length; i++) {
    const x = i % columns;
    if (!x || x === columns - 1 || i < columns || i >= tiles.length - columns) add(i);
  }
  while (pending.length) {
    const i = pending.pop()!;
    if (i % columns) add(i - 1);
    if (i % columns !== columns - 1) add(i + 1);
    add(i - columns);
    add(i + columns);
  }
  return outside;
}

export function patterns(grid: Grid) {
  const { w, h, Y, A, B } = grid,
    n = w * h;
  if (min(w, h) < 128) return;
  const limit = min(34, round(max(w, h) * 0.056));
  const base = blur(Y, w, h, 5);
  const signal = Float32Array.from(Y, (v, i) => max(-47, min(47, v - base[i])));
  const delta = Float32Array.from(
    Y,
    (v, i) => (i % w ? abs(v - Y[i - 1]) : 0) + (i >= w ? abs(v - Y[i - w]) : 0),
  );
  const energy = blur(delta, w, h, 10);
  const L = blur(Y, w, h, 10),
    R = blur(A, w, h, 10),
    G = blur(B, w, h, 10);
  const tiles: Tile[] = [];
  for (let y = spacing / 2; y < h; y += spacing)
    for (let x = spacing / 2; x < w; x += spacing) {
      const i = y * w + x,
        gap = [pitch(signal, h, w, w, 1, y, x, limit), pitch(signal, w, h, 1, w, x, y, limit)];
      tiles.push({ i, Y: L[i], A: R[i], B: G[i], energy: energy[i], gap });
    }
  let best = 0,
    axis = 0,
    d = 0;
  for (let k = 0; k < 2; k++)
    for (let j = 2; j < limit; j++) {
      let count = 0;
      for (const t of tiles) count += support(t.gap[k], j);
      if (count > best) {
        axis = k;
        d = j;
        best = count;
      }
    }
  // A large field of tiles must agree on a pitch. Weight the
  // background color and energy estimates by that same evidence.
  const score = best / tiles.length;
  if (score < 0.115) return;
  const l = median(tiles, 'Y', axis, d, best),
    a = median(tiles, 'A', axis, d, best),
    b = median(tiles, 'B', axis, d, best);
  const chroma = hypot(a, b);
  const power = median(tiles, 'energy', axis, d, best);
  if (power < 13) return;
  let match = 0,
    interrupt = 0,
    distinct = 0,
    dots = 0,
    strong = 0,
    breaks = 0;
  const distance = (y: number, r: number, g: number) => hypot((y - l) / 53, (r - a) / 13, (g - b) / 12);
  const outside = brightSurround(tiles, Math.ceil((w - spacing / 2) / spacing), l);
  for (const [index, t] of tiles.entries()) {
    const difference = distance(t.Y, t.A, t.B);
    if (difference < 1.04) match++;
    const x = (t.i % w) / w,
      y = t.i / n;
    const inside = x > 0.09 && x < 0.91 && y > 0.09 && y < 0.91;
    if (inside && !outside[index] && difference > 1.9) {
      interrupt++;
      // At a steep angle, averaging the same wall over successively
      // smaller bricks changes its saturation. Require a change in
      // brightness, hue or neutrality across part of the interruption.
      if (
        abs(t.Y - l) > 40 ||
        chroma < 20 ||
        hypot(t.A, t.B) < 20 ||
        t.A * a + t.B * b < 0 ||
        abs(t.A * b - t.B * a) > 13 * chroma
      )
        distinct++;
    }
    if (t.gap[axis].value > 0.68 && support(t.gap[axis], d) > 0.5) strong++;
    if (inside && t.Y < l - 65 && t.gap[axis].value < 0.36) breaks++;
    if (t.gap.every((s) => s.step <= 7 && s.value > 0.35)) dots++;
  }
  // For a perforated panel the dots disappear at a sign or a railing.
  // For grayscale louvers seek broken periodicity in a darker region.
  // Otherwise demand a substantial interruption in color or value.
  const perforated =
    d <= 7 &&
    dots > 0.06 * tiles.length &&
    tiles.filter((t) => t.energy < 0.48 * power && t.gap.every((s) => s.value < 0.28)).length >
      0.12 * tiles.length;
  const along =
    strong > 0.29 * tiles.length && breaks > 0.02 * tiles.length
      ? blur(
          Float32Array.from(Y, (v, i) =>
            (axis ? i >= w : i % w) ? abs(v - Y[i - (axis ? w : 1)]) : 0,
          ),
          w,
          h,
          6,
        )
      : undefined;
  const slats =
    !!along && tiles.filter((t) => along[t.i] < t.energy * 0.17).length > tiles.length * 0.42;
  if (
    match < tiles.length * 0.53 ||
    (!slats && !perforated && (interrupt < tiles.length * 0.019 || distinct < interrupt / 4))
  )
    return;
  const red = blur(A, w, h, 3),
    green = blur(B, w, h, 3);
  const amplitude = blur(Float32Array.from(signal, abs), w, h, 5);
  const relief = new Float32Array(n);
  const changed = blur(
    Float32Array.from(red, (r, i) => smooth((hypot(r - a, green[i] - b) - 14) / 14)),
    w,
    h,
    11,
  );
  const near = blur(changed, w, h, 14);
  // Protect small color accents such as a saddle or a rack.
  const vivid = blur(
    Float32Array.from(A, (r, i) => smooth((hypot(r, B[i]) - chroma - 30) / 22)),
    w,
    h,
    14,
  );
  const variation = slats ? along : undefined;
  const plate = perforated ? blur(energy, w, h, 11) : undefined;

  for (let i = 0; i < n; i++) {
    const k = hypot((base[i] - l) / 82, (red[i] - a) / 16, (green[i] - b) / 14);
    const similar = smooth((1.65 - k) / 0.87);
    const close = smooth((2.12 - distance(L[i], R[i], G[i])) / 1.21);
    const grain = smooth((amplitude[i] - 3) / 6.1) * smooth((energy[i] - 5) / 10);
    let amount =
      similar *
      close *
      grain *
      (1 - smooth((changed[i] - 0.077) / 0.28)) *
      (1 - 0.9 * smooth((near[i] - 0.1) / 0.35));
    if (variation)
      amount *=
        0.85 * smooth((0.35 - variation[i] / max(1, energy[i])) / 0.24) * smooth((energy[i] - 6) / 10);
    if (plate)
      amount *=
        smooth((plate[i] - 0.71 * power) / (0.17 * power)) *
        smooth((energy[i] - 0.6 * power) / (0.22 * power)) *
        smooth((Y[i] - l + 78) / 39);
    relief[i] = amount * (1 - 0.96 * smooth((vivid[i] - 0.009) / 0.044));
  }
  return { w, h, relief, slats, perforated, l, a, b };
}

// Sample each centerline, keeping endpoints, width and highlights
// unchanged. Only a measured vehicle wheel may receive extra lines.
export function subdue(
  data: Uint8ClampedArray,
  W: number,
  H: number,
  art: Sketch,
  opts: ReturnType<typeof resolve>,
) {
  const amount = opts.pattern;
  if (!amount) return;
  const result = patterns(study(data, W, H, 624));
  if (!result) return;
  const { w, h, relief } = result;
  const sx = w / (art.w - 2 * art.margin),
    sy = h / (art.h - 2 * art.margin);
  const p = art.points;
  let count = 0;
  for (let j = 0; j < p.length; j += 11) {
    if (p[j + 10] === 3) continue;
    let depth = 0;
    for (let k = 0; k < 4; k++) {
      const t = (k + 0.5) / 4,
        s = 1 - t;
      const x =
        (s * s * s * p[j] +
          3 * s * s * t * p[j + 2] +
          3 * s * t * t * p[j + 4] +
          t * t * t * p[j + 6]) *
          sx -
        0.5;
      const y =
        (s * s * s * p[j + 1] +
          3 * s * s * t * p[j + 3] +
          3 * s * t * t * p[j + 5] +
          t * t * t * p[j + 7]) *
          sy -
        0.5;
      depth += sample(relief, w, h, x, y);
    }
    depth *= 0.25;
    if (depth < 0.035) continue;
    p[j + 9] *= 1 - 0.8 * depth * amount;
    count++;
  }
  if (!count) return;
  art.patterned = count;
  if (art.subject !== 'vehicle' || result.perforated || result.slats || max(W, H) < 320) return;
  const [width, pressure] = instruments[opts.instrument];
  const lines = measuredSpokes(
    study(data, W, H, 1000),
    result,
    art,
    width,
    pressure * opts.ink * amount,
  );
  if (!lines.length) return;
  const points = new Float32Array(p.length + lines.length);
  points.set(p);
  points.set(lines, p.length);
  art.points = points;
  art.count = points.length / 11;
  art.layers.push({ name: 'Spokes', end: art.count });
  if (art.toneMix) {
    const weights = new Float32Array(art.count);
    weights.set(art.toneMix);
    art.toneMix = weights;
  }
}
