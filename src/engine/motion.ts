// Local pen movement primitives. Times in a Stroke are fractions of
// its interval. Coordinates are in the caller's planar drawing system.
const { abs, min, max, sqrt, exp, log, atan2, hypot, sin, cos, PI, round, floor } = Math;
const unit = (v: number) => max(0, min(1, v));
export type XY = { x: number; y: number };
export type Stroke = { a: XY; b: XY; bend: number; start: number; end: number };
export function minimumJerk(t: number) {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return t * t * t * (10 + t * (-15 + 6 * t));
}
export function jerkSpeed(t: number) {
  return t <= 0 || t >= 1 ? 0 : 30 * t * t * (1 - t) * (1 - t);
}
// Tangential velocity proportional to R^(1/3), or angular velocity
// proportional to curvature^(2/3). The caps keep lines and corners finite.
export function bendSpeed(curvature: number, scale = 1, exponent = 1 / 3) {
  const c = abs(curvature * scale);
  if (exponent === 0) return 1;
  return max(0.22, min(1.82, (1.32 / max(0.044, c)) ** exponent));
}
function gaussian(t: number) {
  // Standard normal CDF, Abramowitz and Stegun 26.2.17.
  const x = abs(t);
  const p = 1 / (1 + 0.2316419 * x);
  const q =
    0.3989422804014327 *
    exp(-0.5 * x * x) *
    p *
    (0.31938153 + p * (-0.356563782 + p * (1.781477937 + p * (-1.821255978 + p * 1.330274429))));
  return t >= 0 ? 1 - q : q;
}
// Pick mu from the most likely time. Each motor pulse turns through
// its angle in proportion to the traveled distance. Give all pulses a
// finite planning interval and normalize the retained probability.
export function pulse(s: Stroke, sigma = 0.34, peak = 0.39) {
  if (!(s.end > s.start && sigma > 0 && peak > 0 && peak < 1))
    throw new RangeError('Invalid motor impulse');
  const dt = s.end - s.start;
  const mu = log(peak * dt) + sigma * sigma;
  const span = gaussian((log(dt) - mu) / sigma);
  const theta = min(PI * 1.75, max(-PI * 1.75, s.bend));
  const dx = s.b.x - s.a.x,
    dy = s.b.y - s.a.y;
  const distance = hypot(dx, dy) * (abs(theta) < 1e-6 ? 1 : theta / (2 * sin(0.5 * theta)));
  const first = atan2(dy, dx) - 0.5 * theta;
  function read(t: number) {
    const delta = t - s.start;
    if (t <= s.start) return { x: 0, y: 0, vx: 0, vy: 0 };
    if (t >= s.end) return { x: dx, y: dy, vx: 0, vy: 0 };
    const z = (log(delta) - mu) / sigma;
    const q = unit(gaussian(z) / span);
    const speed = (distance * exp(-0.5 * z * z)) / (delta * sigma * sqrt(2 * PI) * span);
    const phi = first + q * theta;
    const d = q * theta * 0.5;
    const chord = q * distance * (abs(d) < 1e-6 ? 1 : sin(d) / d);
    return {
      x: chord * cos(first + d),
      y: chord * sin(first + d),
      vx: speed * cos(phi),
      vy: speed * sin(phi),
    };
  }
  return { read, mu, theta, distance, sigma };
}
export function combine(strokes: Stroke[], sigma?: number, peak?: number) {
  const units = strokes.map((s) => pulse(s, sigma, peak));
  return (t: number) => {
    let x = strokes[0]?.a.x ?? 0,
      y = strokes[0]?.a.y ?? 0,
      vx = 0,
      vy = 0;
    for (const p of units) {
      const s = p.read(t);
      x += s.x;
      y += s.y;
      vx += s.vx;
      vy += s.vy;
    }
    return { x, y, vx, vy };
  };
}
export function distance(a: XY, b: XY) {
  return hypot(a.x - b.x, a.y - b.y);
}
function turn(a: XY, b: XY, c: XY) {
  const x = b.x - a.x,
    y = b.y - a.y,
    u = c.x - b.x,
    v = c.y - b.y;
  return atan2(x * v - y * u, x * u + y * v);
}
export function interpolate(a: XY, b: XY, t: number) {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}
export function resample(points: XY[], n: number, times?: ArrayLike<number>) {
  if (points.length < 1 || n < 1) throw Error('Invalid sample count');
  const p = new Float64Array(points.length);
  for (let i = 1; i < p.length; i++)
    p[i] = times ? times[i] : p[i - 1] + distance(points[i - 1], points[i]);
  const length = p[p.length - 1];
  let j = 1;
  const path = Array.from({ length: n + 1 }, (_, i) => {
    const u = (length * i) / n;
    if (i === 0 || !length) return points[0];
    if (i === n) return points.at(-1)!;
    while (j < p.length - 1 && p[j] < u) j++;
    return interpolate(points[j - 1], points[j], unit((u - p[j - 1]) / max(1e-12, p[j] - p[j - 1])));
  });
  return { path, length };
}
// Infer timing from 2D shape alone. Select spatial extrema on an equally
// spaced path. None of the original sample times enter this plan.
export function divide(points: XY[], threshold = 1.01) {
  const n = 128;
  const { path, length } = resample(points, n);
  const curvature = path.map((b, i) =>
    i === 0 || i === n ? 0 : turn(path[max(i - 3, 0)], b, path[min(i + 3, n)]),
  );
  const extrema = path
    .map((_, i) => i)
    .filter((i) => i >= 6 && i <= n - 6 && abs(curvature[i]) > threshold);
  extrema.sort((i, j) => abs(curvature[j]) - abs(curvature[i]) || i - j);
  const knots = [0, n];
  for (const i of extrema) if (knots.every((k) => abs(k - i) >= 8)) knots.push(i);
  knots.sort((a, b) => a - b);
  // A long, smooth loop can turn through a full revolution without
  // having a sharp extremum. Split it into arcs with distinct endpoints.
  const spans = [0];
  for (let j = 1; j < knots.length; j++) {
    let k = knots[j - 1],
      total = 0;
    const end = knots[j];
    for (let i = k + 1; i < end - 4; i++) {
      total += curvature[i] / 3;
      if (abs(total) >= 1.92 && i - k >= 7) {
        spans.push(i);
        k = i;
        total = 0;
      }
    }
    spans.push(end);
  }
  const segments = spans.slice(1).map((b, j) => {
    const a = spans[j];
    const angle = 2 * turn(path[a], path[round(0.5 * (a + b))], path[b]);
    return { a, b, angle: abs(angle) > PI * 1.25 ? 0 : angle, corner: abs(curvature[b]) >= 1.76 };
  });
  return { path, length, curvature, segments };
}
export type Shape = ReturnType<typeof divide>;
export function byCurvature(shape: Shape, n: number, exponent = 1 / 3) {
  const { path, curvature } = shape;
  const times = new Float64Array(path.length);
  for (let i = 1; i < times.length; i++) {
    const v = bendSpeed(
      0.5 * (abs(curvature[i - 1]) + abs(curvature[i])),
      (path.length - 1) / 3,
      exponent,
    );
    times[i] = times[i - 1] + 1 / v;
  }
  return resample(path, n, times).path;
}
export function movements(
  shape: Shape,
  n: number,
  mode: 'pulse' | 'quintic' | 'linear',
  options: { overlap?: number; sigma?: number; peak?: number; power?: number } = {},
) {
  const { segments: s, path } = shape;
  const weights = s.map((q) => (q.b - q.a) ** (options.power ?? 0.66));
  const times = [0];
  for (const w of weights) times.push(times.at(-1)! + w);
  const duration = times.at(-1)!;
  const knots = times.map((t) => t / duration);
  if (mode === 'pulse') {
    const spread = options.overlap ?? 0.53;
    const impulses = s.map(({ a, b, angle, corner }, i) => {
      const length = knots[i + 1] - knots[i];
      const start =
        i && !s[i - 1].corner
          ? knots[i] - spread * 0.58 * min(length, knots[i] - knots[i - 1])
          : knots[i];
      const end =
        i === s.length - 1 || corner
          ? knots[i + 1]
          : knots[i + 1] + spread * min(length, knots[i + 2] - knots[i + 1]);
      return { a: path[a], b: path[b], bend: angle, start, end };
    });
    const sample = combine(impulses, options.sigma, options.peak);
    return Array.from({ length: n + 1 }, (_, i) => sample(i / n));
  }
  let j = 0;
  return Array.from({ length: n + 1 }, (_, i) => {
    const q = i / n;
    while (q > knots[j + 1] && j < s.length - 1) j++;
    const f = unit((q - knots[j]) / (knots[j + 1] - knots[j]));
    const t = mode === 'quintic' ? minimumJerk(f) : f;
    const k = s[j].a + t * (s[j].b - s[j].a);
    const l = min(path.length - 2, max(0, floor(k)));
    return interpolate(path[l], path[l + 1], k - l);
  });
}

// Test whether overlapping velocity profiles are useful without spatial
// corner-cutting. Transfer elapsed time per unit distance to the original
// polyline. Split at intentional corners, optionally mix in bend timing.
export function project(shape: Shape, n: number, blend = 0.25) {
  const { path, segments } = shape;
  const tick = new Float64Array(path.length);
  let start = 0;
  for (let j = 0; j < segments.length; j++) {
    if (!segments[j].corner && j < segments.length - 1) continue;
    const b = segments[j].b,
      a = segments[start].a;
    const piece = {
      path: path.slice(a, b + 1),
      curvature: shape.curvature.slice(a, b + 1),
      length: (shape.length * (b - a)) / (path.length - 1),
      segments: segments.slice(start, j + 1).map((q) => ({ ...q, a: q.a - a, b: q.b - a })),
    };
    const intervals = max(20, b - a);
    const s = movements(piece, intervals, 'pulse', {
      overlap: 0.67,
      power: 0.75,
      peak: 0.452,
      sigma: 0.355,
    });
    const q = [0],
      k = [0];
    for (let i = 1; i <= intervals; i++) q.push(q.at(-1)! + distance(s[i - 1], s[i]));
    for (let i = a; i < b; i++)
      k.push(
        k.at(-1)! +
          1 /
            bendSpeed(
              0.5 * (abs(shape.curvature[i]) + abs(shape.curvature[i + 1])),
              (path.length - 1) / 3,
              0.205,
            ),
      );
    const duration = (b - a) ** 0.76;
    let v = 1;
    for (let u = 1; u <= b - a; u++) {
      const target = (q.at(-1)! * u) / (b - a);
      while (v < intervals && target > q[v]) v++;
      const time = (v - 1 + unit((target - q[v - 1]) / max(1e-14, q[v] - q[v - 1]))) / intervals;
      const clock = blend * (k[u] / k.at(-1)!) + (1 - blend) * (u === b - a ? 1 : time);
      tick[a + u] = tick[a] + duration * clock;
    }
    start = j + 1;
  }
  return resample(path, n, tick).path;
}
