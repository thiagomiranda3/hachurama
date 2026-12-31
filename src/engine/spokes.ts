import { sample, clamp } from './focus.ts';
import type { study } from './framing.ts';
import type { Sketch } from './types.ts';

type Grid = ReturnType<typeof study>;
type Backdrop = { w: number; h: number; a: number; b: number; l: number; relief: Float32Array };
type Segment = {
  ox: number;
  oy: number;
  u: number;
  v: number;
  first: number;
  last: number;
  score: number;
  depth: number;
};
const { min, max, hypot, round, abs } = Math;

// A spoke is a thin dark valley across the surface being faded. Use
// the wall's chroma direction to help distinguish neutral metal from
// colored mortar. No angle, rim or center is taken from a template.
function segments(source: Grid, result: Backdrop, scale: number) {
  const { w, h, Y, A, B } = source,
    { w: W, h: H, a, b, relief } = result;
  const flanks = 1.65 * scale,
    radius = round(13 * scale) + round(flanks) + 3;
  const cross = 0.68 / max(18, hypot(a, b));
  const p = Float32Array.from(Y, (c, i) => c + cross * (A[i] * a + B[i] * b));
  const diff = (i: number, d: number) => min(p[i + d], p[i - d]) - p[i];
  const directions = Array.from({ length: 48 }, (_, i) => {
    const t = (i * Math.PI) / 48,
      u = Math.cos(t),
      v = Math.sin(t);
    const steps = [-12, -9, -7, -5, -3, -1, 1, 3, 5, 7, 9, 12].map(
      (t) => round(u * t * scale) + round(v * t * scale) * w,
    );
    return { steps, offset: round(-v * flanks) + w * round(u * flanks) };
  });
  // Screen on integer samples, then refine both angle and lateral
  // position over the clearest candidates first.
  const positions = [];
  for (let y = radius; y < h - radius; y += 2)
    for (let x = radius + (y % 4 === 0 ? 1 : 0); x < w - radius; x += 2) {
      const i = y * w + x;
      if (max(diff(i, 2), diff(i, w * 2), diff(i, w + 1), diff(i, w - 1)) < 13) continue;
      const depth = sample(relief, W, H, ((x + 0.5) * W) / w - 0.5, ((y + 0.5) * H) / h - 0.5);
      if (depth < 0.06) continue;
      let best = 5.8,
        j = -1;
      for (let k = 0; k < directions.length; k++) {
        const { offset, steps } = directions[k];
        if (diff(i, offset) < 4) continue;
        let sum = 0,
          pass = 0;
        for (const t of steps) {
          const s = diff(i + t, offset);
          if (s >= 6) pass++;
          sum += max(-14, min(34, s));
        }
        if (pass < 5) continue;
        const n = sum / steps.length;
        if (n > best) {
          best = n;
          j = k;
        }
      }
      if (j >= 0) positions.push({ x, y, j, best });
    }
  positions.sort((a, b) => b.best - a.best);
  const used = new Uint8Array(p.length),
    lines: Segment[] = [];
  for (const { x, y, j } of positions) {
    if (used[y * w + x]) continue;
    const t = (j * Math.PI) / 48;
    let top = 5,
      ox = 0,
      oy = 0,
      u = 0,
      v = 0;
    for (let angle = -2; angle <= 2; angle++) {
      const direction = t + (angle * Math.PI) / 108,
        dx = Math.cos(direction),
        dy = Math.sin(direction);
      for (let shift = -1; shift <= 1; shift++) {
        const X = x - dy * shift * 0.4 * scale,
          Y = y + dx * shift * 0.4 * scale;
        let total = 0;
        for (let m = -12; m <= 12; m += 2) {
          const px = X + m * dx * scale,
            py = Y + m * dy * scale;
          const C = sample(p, w, h, px, py),
            L = sample(p, w, h, px - dy * flanks, py + dx * flanks) - C,
            R = sample(p, w, h, px + dy * flanks, py - dx * flanks) - C;
          total += min(38, max(-17, min(L, R) * 0.65 + (L + R) * 0.175));
        }
        if (total / 13 > top) {
          top = total / 13;
          u = dx;
          v = dy;
          ox = X;
          oy = Y;
        }
      }
    }
    if (top < 10) continue;
    const measure = (m: number, r = flanks) => {
      const px = ox + u * m * scale,
        py = oy + v * m * scale;
      const C = sample(p, w, h, px, py),
        L = sample(p, w, h, px - v * r, py + u * r) - C,
        R = sample(p, w, h, px + v * r, py - u * r) - C;
      return min(44, max(-18, 0.62 * min(L, R) + 0.19 * (L + R)));
    };
    const idx = (m: number) => round(ox + u * m * scale) + round(oy + v * m * scale) * w;
    // Tolerate a brief interruption where a wire crosses a joint.
    // Finish at the last independently observed dark center.
    const walk = (step: number) => {
      let end = 0,
        prev = 0;
      for (let m = step; abs(m) < 48; m += step) {
        const px = ox + u * m * scale,
          py = oy + v * m * scale;
        if (px < 4 || px >= w - 4 || py < 4 || py >= h - 4) break;
        if (used[idx(m)]) prev++;
        else prev = 0;
        if (prev > 4) break;
        if (measure(m) > 6) end = m;
        if (abs(m - end) > 6) break;
      }
      return end;
    };
    const first = walk(-1),
      last = walk(1),
      n = last - first + 1;
    if (n < 20) continue;
    let total = 0,
      sides = 0,
      hits = 0,
      overlap = 0,
      deep = 0;
    for (let i = first; i <= last; i++) {
      const q = measure(i);
      total += q;
      sides += measure(i, 3.3 * scale);
      hits += q > 6 ? 1 : 0;
      overlap += used[idx(i)];
      const px = ox + u * i * scale,
        py = oy + v * i * scale;
      deep += sample(relief, W, H, ((px + 0.5) * W) / w - 0.5, ((py + 0.5) * H) / h - 0.5);
    }
    if (total < 8.4 * n || hits < 0.5 * n || sides < total * 0.4 || overlap > n * 0.26) continue;
    for (let i = first; i <= last; i++)
      for (let d = -1; d <= 1; d++) for (let k = -1; k <= 1; k++) used[idx(i) + k * w + d] = 1;

    lines.push({ ox, oy, first, last, u, v, score: total / n, depth: deep / n });
  }
  return lines;
}

// Vote with extensions but never draw those extensions. Require
// directional diversity around a dark hub, then independent evidence
// of a surrounding dark rim with visible gaps inside. Parallel mortar
// courses and even accidental crossings can pass the first two tests.
function insideRims(lines: Segment[], source: Grid, result: Backdrop, scale: number) {
  const { w, h, Y } = source,
    { w: W, h: H, relief } = result;
  const cell = 7 * scale,
    cw = Math.ceil(w / cell),
    ch = Math.ceil(h / cell),
    votes = new Uint16Array(cw * ch);
  const visit = (l: Segment, fn: (i: number) => void) => {
    const { ox, oy, first, last, u, v } = l;
    for (let i = first - 59; i <= last + 59; i += 4) {
      const x = Math.floor((ox + u * i * scale) / cell),
        y = Math.floor((oy + v * i * scale) / cell);
      if (x >= 0 && x < cw && y >= 0 && y < ch) fn(y * cw + x);
    }
  };
  for (const l of lines) {
    const t = round((12 * Math.atan2(l.v, l.u)) / Math.PI + 12) % 12;
    visit(l, (i) => {
      votes[i] |= 1 << t;
    });
  }
  const hubs = new Uint8Array(votes.length),
    spokes = Array.from({ length: 32 }, (_, i) => [
      Math.cos((i * Math.PI) / 16),
      Math.sin((i * Math.PI) / 16),
    ]);
  const dark = (x: number, y: number) =>
    x >= 0 &&
    y >= 0 &&
    x < w &&
    y < h &&
    sample(Y, w, h, x, y) < 0.77 * result.l &&
    sample(relief, W, H, ((x + 0.5) * W) / w - 0.5, ((y + 0.5) * H) / h - 0.5) < 0.23;
  for (let i = cw + 1; i < (ch - 1) * cw; i++) {
    if (i % cw === 0 || i % cw === cw - 1) continue;
    let mask = votes[i] | votes[i + 1] | votes[i - 1] | votes[i - cw] | votes[i + cw];
    let k = 0;
    for (; mask; mask &= mask - 1) k++;
    if (k < 7) continue;
    const cx = ((i % cw) + 0.5) * cell,
      cy = (Math.floor(i / cw) + 0.5) * cell;
    if (!dark(cx, cy)) continue;
    for (let r = 30; r <= min(160, (min(w, h) / scale) * 0.52); r += 4) {
      let count = 0,
        light = 0;
      for (const [dx, dy] of spokes) {
        const u = dx * scale,
          v = dy * scale;
        if (
          dark(cx + r * u, cy + r * v) ||
          dark(cx + (r + 4) * u, cy + (r + 4) * v) ||
          dark(cx + (r - 4) * u, cy + (r - 4) * v)
        )
          count++;
        if (!dark(cx + 0.69 * r * u, cy + 0.69 * r * v)) light++;
      }
      if (count >= 22 && light >= 17) hubs[i] = r;
    }
  }
  return lines.filter((l) => {
    let found = false;
    visit(l, (i) => {
      const r = hubs[i];
      if (!r) return;
      const cx = ((i % cw) + 0.5) * cell,
        cy = (Math.floor(i / cw) + 0.5) * cell;
      const d = (t: number) => hypot(l.ox - cx + l.u * t * scale, l.oy - cy + l.v * t * scale) / scale;
      const k = min(d(l.first), d(l.last)),
        m = max(d(l.first), d(l.last));
      if (m <= r + (0.6 * cell) / scale && m > r * 0.28 && k < r * 0.81) found = true;
    });
    return found;
  });
}
export function measuredSpokes(
  source: Grid,
  result: Backdrop,
  art: Sketch,
  width: number,
  pressure: number,
) {
  const { w, h } = source,
    scale = max(w, h) / 648;
  const sx = (art.w - 2 * art.margin) / w,
    sy = (art.h - 2 * art.margin) / h;
  const lines = segments(source, result, scale);
  const out: number[] = [];
  const size = max(w * sx, h * sy) / 1376;
  for (const { ox, oy, first, last, u: dx, v: dy, score, depth } of insideRims(
    lines,
    source,
    result,
    scale,
  )) {
    const x = (ox + 0.5 + dx * first * scale) * sx,
      y = (oy + 0.5 + dy * first * scale) * sy;
    const u = (ox + 0.5 + dx * last * scale) * sx,
      v = (oy + 0.5 + dy * last * scale) * sy;
    const strength = clamp(0.38 + (0.31 * score) / 25 + (0.15 * (last - first - 19)) / 34);
    const opacity = clamp(strength * pressure * min(1, 0.2 + 1.03 * depth));
    out.push(
      x,
      y,
      x * 0.66 + u * 0.34,
      y * 0.66 + v * 0.34,
      u * 0.66 + x * 0.34,
      v * 0.66 + y * 0.34,
      u,
      v,
      1.39 * size * width,
      opacity,
      2,
    );
  }
  return out;
}
