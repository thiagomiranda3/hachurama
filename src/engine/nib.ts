import type { Impression } from './pencil-paper.ts';
import { fibers } from './fibers.ts';
import { clamp } from './focus.ts';
import type { Controls } from './profiles.ts';

export type Nib = Exclude<Controls['instrument'], 'dry ballpoint'>;

// Diameter, pressure gain, peak opacity, entry, release, longitudinal roughness.
// Only diameter uses drawing units. Only relative widths of
// the three media on the same test sheet have a common physical scale.
const tips = {
  ballpoint: [0.86, 0.34, 1, 0.48, 0.24, 0.14],
  gel: [0.86, 0.14, 0.89, 1.04, 0.89, 0.062],
  fineliner: [0.64, 0.07, 0.91, 0.95, 0.91, 0.041],
  'india ink': [1.16, 0.56, 1, 0.84, 0.063, 0.098],
  fountain: [1.09, 0.22, 1, 1.12, 0.62, 0.067],
  'colored pencil': [1, 0.32, 1, 0.44, 0.19, 0.425],
  graphite: [0.82, 0.28, 0.61, 0.72, 0.45, 0.34],
} as const satisfies Record<Nib, readonly number[]>;

export const nibDescriptions: Record<Controls['instrument'], string> = {
  ballpoint: 'Vary the line with speed and lift the tip gently.',
  gel: 'Lay down a smooth line with a small bead at contact.',
  fineliner: 'Keep a narrow line and nearly even ends.',
  'india ink': 'Widen under pressure and lift to a fine point.',
  fountain: 'Change width with direction and pool ink at contact.',
  'colored pencil': 'Build color in light layers and leave small gaps in the grain.',
  graphite: 'Let the paper grain break up a softer, paler mark.',
  'dry ballpoint': 'Dry ballpoint already simulates pressure and skips.',
};

// A fixed spatial field makes repeated passes over the same paper agree.
// It does not depend on order, selected layers or the current replay frame.
function grain(x: number, y: number) {
  return Math.sin(4.913 * x + 1.47 * y) * Math.cos(5.12 * y - 2.022 * x);
}

// This stage changes neither the centerline nor the number of strokes.
// Preserve white recovery strokes and the user's ink-density control.
export function inkResponse(points: Float32Array, nib: Nib) {
  const [size, flex, peak] = tips[nib];
  for (let i = 0; i < points.length; i += 11) {
    if (points[i + 10] === 3) continue;
    const dx = points[i + 6] - points[i],
      dy = points[i + 7] - points[i + 1];
    const length = Math.hypot(dx, dy) || 1;
    const speed = length / (length + 34);
    const weight = clamp(points[i + 9]);
    const tooth = grain(points[i], points[i + 1]);
    const spread = nib === 'fountain' ? Math.sqrt(1 + 1.22 * (dy / length) ** 2) : 1;
    const flow =
      nib === 'fineliner' ? 0.04 : nib === 'graphite' ? 0.23 : nib === 'ballpoint' ? 0.16 : 0.09;
    points[i + 8] *= size * spread * (1 - flex * (1 - weight) * 0.66) * (1 + flow * tooth * 0.43);
    // Build wet marks faster at low pressure without filling the unmarked page.
    const pool =
      nib === 'fineliner'
        ? 0.58
        : nib === 'gel'
          ? 0.37
          : nib === 'graphite'
            ? 0.2
            : nib === 'fountain'
              ? 0.06
              : nib === 'india ink'
                ? 0.3
                : 0.24;
    points[i + 9] = clamp(
      peak * weight * (1 + pool * (1 - weight)) * (1 + flow * (tooth + 0.32 - speed)),
    );
  }
}

// Query the same sheet for every curve. Optional pencil modes vary both
// sides of the ribbon at common subintervals, leaving its axis fixed.
let cached: { seed: number; read: ReturnType<typeof fibers> } | undefined;
function surfaceGrain(x: number, y: number, paper?: Impression) {
  if (!paper) return grain(x, y);
  if (!cached || cached.seed !== paper.seed)
    cached = { seed: paper.seed, read: fibers(paper.seed ^ 0xd927, 0.04) };
  const bump = cached.read((x + paper.margin) * paper.mm, (y + paper.margin) * paper.mm);
  return Math.max(-1, Math.min(1, bump * 0.69));
}

export function openness(pressure: number, paper?: Impression) {
  if (!paper) return 1;
  const f = clamp(Math.sqrt(pressure * 1.93));
  return paper.mode === 'open' ? 1.46 - 0.54 * f : 1.07 - 0.82 * f;
}

// Closed vector ribbon. Each side follows exact cubic subintervals offset
// along the chord normal. Quadratic caps allow contact and release to differ.
// Layout: M, n × C, Q, n × C, Q. The final cap returns to the initial point.
export function nibPath(p: Float32Array, i: number, nib: Nib, out: Float64Array, paper?: Impression) {
  const x = p[i],
    y = p[i + 1],
    a = p[i + 2],
    b = p[i + 3],
    c = p[i + 4],
    d = p[i + 5],
    u = p[i + 6],
    v = p[i + 7];
  const dx = u - x,
    dy = v - y,
    length = Math.hypot(dx, dy) || 1;
  const [, flex, , contact, release, texture] = tips[nib],
    rough = texture * openness(p[i + 9], paper),
    radius = p[i + 8] * 0.5;
  const nx = -dy / length,
    ny = dx / length;
  const count =
    nib === 'graphite'
      ? Math.min(12, Math.max(1, Math.ceil(length / 3.6)))
      : nib === 'colored pencil'
        ? Math.min(3, Math.max(1, Math.ceil(length / 13)))
        : nib === 'fineliner'
          ? 1
          : Math.min(4, Math.max(1, Math.ceil(length / 36)));
  const speed = length / (length + 16);
  const first = radius * contact * (1 + flex * (1 - speed) * 0.2);
  const last = radius * release * (1 - flex * speed * 0.23);
  const half = 2 + 6 * count;
  out[0] = x + first * nx;
  out[1] = y + first * ny;
  const head = half * 2;
  out[head] = x - first * nx;
  out[head + 1] = y - first * ny;
  out[head + 2] = x - 1.7 * first * ny;
  out[head + 3] = y + 1.7 * first * nx;
  out[head + 4] = out[0];
  out[head + 5] = out[1];
  out[half] = u + 1.7 * last * ny;
  out[half + 1] = v - 1.7 * last * nx;
  let prevX = x,
    prevY = y,
    prevDX = (a - x) / count,
    prevDY = (b - y) / count,
    prevRadius = first;
  for (let j = 1; j <= count; j++) {
    const t = j / count,
      s = 1 - t;
    const X = x * s * s * s + 3 * a * t * s * s + 3 * c * t * t * s + u * t * t * t;
    const Y = y * s * s * s + 3 * b * t * s * s + 3 * d * t * t * s + v * t * t * t;
    const TX = ((a - x) * s * s + 2 * (c - a) * s * t + (u - c) * t * t) / count;
    const TY = ((b - y) * s * s + 2 * (d - b) * s * t + (v - d) * t * t) / count;
    const r = j === count ? last : radius * (1 + rough * surfaceGrain(X, Y, paper));
    const left = 2 + 6 * (j - 1),
      right = head - 6 * j;
    const start =
      radius * (1 + rough * surfaceGrain(prevX + prevDX, prevY + prevDY, paper)) +
      (radius - prevRadius) * 0.28;
    const finish = radius * (1 + rough * surfaceGrain(X - TX, Y - TY, paper)) + (radius - r) * 0.28;
    out[left] = prevX + prevDX + nx * start;
    out[left + 1] = prevY + prevDY + ny * start;
    out[left + 2] = X - TX + nx * finish;
    out[left + 3] = Y - TY + ny * finish;
    out[left + 4] = X + nx * r;
    out[left + 5] = Y + ny * r;
    out[right] = X - nx * r;
    out[right + 1] = Y - ny * r;
    out[right + 2] = X - TX - nx * finish;
    out[right + 3] = Y - TY - ny * finish;
    out[right + 4] = prevX + prevDX - nx * start;
    out[right + 5] = prevY + prevDY - ny * start;
    prevX = X;
    prevY = Y;
    prevDX = TX;
    prevDY = TY;
    prevRadius = r;
  }
  return count;
}

export const nibBuffer = () => new Float64Array(10 + 12 * 12);

// Lift tiny flecks of graphite out of a mark. Sampling between both evaluated
// sides keeps the texture inside a curve, including when its width tapers.
// Per-stroke holes let a later pencil pass cover the same spot.
export const toothBuffer = () => new Float64Array(6 * 16);
export function tooth(path: Float64Array, parts: number, out: Float64Array, depth = 1) {
  const u = 2 + 6 * parts;
  const length = Math.hypot(path[0] - path[u - 2], path[1] - path[u - 1]);
  const n = Math.min(16, Math.floor(length * 1.2));
  if (!n) return 0;
  let state = (Math.imul(Math.trunc(path[0] * 128), 192797) ^ Math.trunc(path[1] * 4096)) >>> 0;
  const next = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
  function point(t: number, side: number, index: number) {
    const j = Math.min(parts - 1, Math.floor(t * parts));
    const b = t * parts - j,
      a = 1 - b;
    const i = j * 6,
      k = 2 * u - i;
    for (let axis = 0; axis < 2; axis++) {
      const l = i + axis,
        r = k + axis;
      const from =
        path[l] * a * a * a +
        3 * path[l + 2] * a * a * b +
        3 * path[l + 4] * a * b * b +
        path[l + 6] * b * b * b;
      const to =
        path[r] * a * a * a +
        3 * path[r - 2] * a * a * b +
        3 * path[r - 4] * a * b * b +
        path[r - 6] * b * b * b;
      out[index + axis] = from + (to - from) * side;
    }
  }
  for (let i = 0; i < n; i++) {
    const span = 0.12 + 0.17 * next();
    const t = (i + span + (1 - 2 * span) * next()) / n,
      d = Math.min(span / n, (0.042 + 0.18 * next()) / length);
    const w = (0.035 + 0.123 * next()) * depth,
      q = w + 0.04 + (0.92 - 2 * w) * next();
    point(t - d, q - w, 6 * i);
    point(t + d, q + w * (next() - 0.5), 6 * i + 2);
    point(t - d * next(), q + w, 6 * i + 4);
  }
  return n;
}
