import { clamp } from './focus.ts';

export type EdgeSample = { x: number; y: number; signal: number; distance: number };
type Ink = { width: number; pressure: number; scale: number };

// Chord length approximates pen travel. Fit the two inner control points
// by least squares, keeping the observed endpoints fixed. Work in offsets
// from the chord so straight lines remain straight even in short spans.
function fit(path: EdgeSample[], a: number, b: number) {
  const left = path[a],
    right = path[b],
    dx = right.x - left.x,
    dy = right.y - left.y;
  const length = right.distance - left.distance;
  let aa = 0,
    ab = 0,
    bb = 0,
    ax = 0,
    ay = 0,
    bx = 0,
    by = 0;
  for (let j = a + 1; j < b; j++) {
    const t = (path[j].distance - left.distance) / length,
      s = 1 - t,
      u = 3 * t * s * s,
      v = 3 * t * t * s,
      x = path[j].x - left.x - t * dx,
      y = path[j].y - left.y - t * dy;
    aa += u * u;
    ab += u * v;
    bb += v * v;
    ax += x * u;
    ay += y * u;
    bx += x * v;
    by += y * v;
  }
  const det = aa * bb - ab * ab;
  const ex = det > 0.001 ? (ax * bb - bx * ab) / det : 0,
    ey = det > 0.001 ? (ay * bb - by * ab) / det : 0,
    fx = det > 0.001 ? (bx * aa - ax * ab) / det : 0,
    fy = det > 0.001 ? (by * aa - ay * ab) / det : 0;
  let at = a,
    error = 0,
    signal = left.signal + right.signal;
  for (let j = a + 1; j < b; j++) {
    const p = path[j],
      t = (p.distance - left.distance) / length,
      s = 1 - t,
      u = 3 * t * s * s,
      v = 3 * t * t * s;
    const x = p.x - left.x - dx * t - ex * u - fx * v,
      y = p.y - left.y - dy * t - ey * u - fy * v;
    const d = x * x + y * y;
    if (d > error) {
      at = j;
      error = d;
    }
    signal += p.signal;
  }
  return {
    at,
    error,
    signal: signal / (b - a + 1),
    length,
    controls: [
      left.x,
      left.y,
      left.x + dx / 3 + ex,
      left.y + dy / 3 + ey,
      right.x - dx / 3 + fx,
      right.y - dy / 3 + fy,
      right.x,
      right.y,
    ],
  };
}

export function edgeCurves(path: EdgeSample[], ink: Ink, out: number[]) {
  const { scale, width, pressure } = ink;
  const last = path.length - 1,
    minGap = Math.max(3, Math.round(5 * scale));
  const limit = Math.max(28, Math.round(62 * scale));
  function trace(first: number, end: number) {
    if (end - first < 2) return;
    const curve = fit(path, first, end);
    if (curve.error > 0.72 ** 2 && end - first > 6) {
      // Subdivide only inside the observed run. No extrapolation over a gap.
      const cut = Math.max(first + 3, Math.min(end - 3, curve.at));
      trace(first, cut);
      trace(cut, end);
      return;
    }
    const strength = clamp((curve.signal - 0.025) * 2.75);
    const size = (1.08 + 1.28 * strength) * width;
    const opacity = clamp((0.34 + 0.56 * Math.sqrt(strength)) * pressure);
    if (curve.length >= 2 && opacity > 0.012) out.push(...curve.controls, size, opacity, 2);
  }
  function section(first: number, end: number) {
    // Overlap the light ends of successive strokes on a long run. Real
    // corners are separate sections, so their tangents never bleed together.
    const n = end - first,
      k = Math.max(1, Math.ceil(n / limit));
    const overlap = k > 1 ? Math.floor((0.32 * n) / k) : 0;
    for (let j = 0; j < k; j++) {
      trace(
        Math.max(first, first + Math.round((j * n) / k) - overlap),
        Math.min(end, first + Math.round(((j + 1) * n) / k) + overlap),
      );
    }
  }
  function turn(i: number) {
    const a = path[i - minGap],
      b = path[i],
      c = path[i + minGap],
      x = b.x - a.x,
      y = b.y - a.y,
      u = c.x - b.x,
      v = c.y - b.y;
    return (x * u + y * v) / (Math.hypot(x, y) * Math.hypot(u, v) || 1);
  }
  let start = 0;
  for (let j = minGap; j <= last - minGap; j++) {
    let best = turn(j);
    if (best > 0.66) continue;
    let at = j;
    for (let i = j + 1; i <= Math.min(last - minGap, j + minGap); i++) {
      const t = turn(i);
      if (t < best) {
        at = i;
        best = t;
      }
    }
    section(start, at);
    start = at;
    j = at + minGap - 1;
  }
  section(start, last);
}
