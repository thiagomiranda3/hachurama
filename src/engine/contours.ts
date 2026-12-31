import { filaments } from './filaments.ts';
import type { analyze, frameData } from './analysis.ts';
import { sample, clamp, blur, smooth } from './focus.ts';
import { penWeight } from './gesture.ts';
import { edgeCurves, type EdgeSample } from './edge-curves.ts';
import { instruments, type resolve } from './profiles.ts';
import type { Sketch } from './types.ts';

type Light = Pick<ReturnType<typeof analyze>, 'fine' | 'mid'>;
type Plane = Pick<ReturnType<typeof frameData>, 'w' | 'h' | 'raw' | 'mask'>;

function maxima({ w, h, raw, mask }: Plane, { fine, mid }: Light) {
  const n = w * h,
    nx = new Float32Array(n),
    ny = new Float32Array(n),
    amp = new Float32Array(n);
  const soft = blur(fine, w, h, 1);
  const signal = new Float32Array(n),
    offset = new Float32Array(n);
  // A little unsmoothed detail breaks up plateaus on isolated bright wires.
  // Keep signed normals. The two sides of a wire have opposite polarity.
  for (let y = 1; y < h - 1; y++)
    for (let i = y * w + 1; i < (y + 1) * w - 1; i++) {
      const gx = 0.87 * (soft[i + 1] - soft[i - 1]) + 0.13 * (raw[i + 1] - raw[i - 1]),
        gy = 0.87 * (soft[i + w] - soft[i - w]) + 0.13 * (raw[i + w] - raw[i - w]);
      const m = Math.sqrt(gx * gx + gy * gy);
      if (m < 0.007) continue;
      amp[i] = m;
      nx[i] = gx / m;
      ny[i] = gy / m;
    }
  for (let y = 2; y < h - 2; y++)
    for (let x = 2; x < w - 2; x++) {
      const i = y * w + x,
        m = amp[i];
      if (m < 0.012 || mask[i] < 0.74) continue;
      const u = nx[i],
        v = ny[i];
      // Suppress along just the dominant axis. Interpolating along
      // both axes can duplicate a ridge where a curve crosses 45 degrees.
      const gap = Math.abs(u) > Math.abs(v) ? 1 : w,
        sign = gap === 1 ? u : v;
      const left = amp[i - gap],
        right = amp[i + gap];
      if (m <= left || m < right) continue;
      // A parabola through the three normal samples locates the maximum
      // between pixel centers, even at a half-pixel step.
      const shift = (0.5 * sign * (right - left)) / (2 * m - left - right);
      const X = x + u * shift,
        Y = y + v * shift;
      const small =
        sample(fine, w, h, X + 1.85 * u, Y + 1.85 * v) - sample(fine, w, h, X - 1.85 * u, Y - 1.85 * v);
      if (small < 0.019) continue;
      const wide =
        sample(mid, w, h, X + 5.5 * u, Y + 5.5 * v) - sample(mid, w, h, X - 5.5 * u, Y - 5.5 * v);
      const strength = 0.68 * small + 0.32 * clamp(Math.min(small * 1.8, wide));
      if (strength < 0.021) continue;
      signal[i] = strength * mask[i];
      offset[i] = shift;
    }
  return { signal, offset, nx, ny, amp };
}

// The positive traversal direction puts the darker flank to the right.
// Preserve the transition itself between a small paper lift and the pen.
function flanks(marks: number[], frame: Plane, light: Light) {
  const { w, h } = frame;
  const out: number[] = [];
  for (let i = 0; i < marks.length; i += 11) {
    const width = marks[i + 8],
      power = marks[i + 9];
    const a: number[] = [],
      b: number[] = [];
    let white = 0,
      depth = 0;
    for (let k = 0; k < 8; k += 2) {
      const lo = i + Math.max(0, k - 2),
        hi = i + Math.min(6, k + 2);
      const x = marks[i + k],
        y = marks[i + k + 1];
      const xx = marks[hi + 1] - marks[lo + 1],
        yy = marks[lo] - marks[hi],
        r = Math.hypot(xx, yy) || 1;
      const u = xx / r,
        v = yy / r;
      a.push(x - 0.52 * u * width, y - 0.52 * v * width);
      b.push(x + 0.53 * u * width, y + 0.53 * v * width);
      // The inner controls lie off the curve. Read both sides at
      // points on the fitted segment instead.
      const t = k / 6,
        s = 1 - t;
      const at = (j: number) =>
        s * s * s * marks[j] +
        3 * t * s * s * marks[j + 2] +
        3 * t * t * s * marks[j + 4] +
        t * t * t * marks[j + 6] -
        0.5;
      const X = at(i),
        Y = at(i + 1);
      const L = sample(light.fine, w, h, X - 1.6 * u, Y - 1.6 * v);
      const R = sample(light.fine, w, h, X + 1.6 * u, Y + 1.6 * v);
      white += clamp((0.93 - L) * 2.1);
      depth += clamp((R - 0.04) * 1.75);
    }
    if (white > 0.15) out.push(...a, width * 0.98, power * 0.92 * white * 0.25, 3);
    out.push(...b, width * 0.95, power * (0.42 + 0.13 * depth), 2);
  }
  return out;
}

export function connectedEdges(
  frame: Plane,
  light: Light,
  ink: { width: number; pressure: number; scale: number },
) {
  const { w, h } = frame,
    { nx, ny, signal, offset, amp } = maxima(frame, light);
  const forward = new Int32Array(w * h),
    backward = new Int32Array(w * h);
  // Link a point to the best matching tangent on each side. An optional
  // second-pixel step needs direct support at the intervening midpoint.
  for (let i = w * 2; i < w * (h - 2); i++) {
    if (!signal[i]) continue;
    const u = nx[i],
      v = ny[i],
      sx = offset[i] * u,
      sy = offset[i] * v;
    let ahead = 0,
      behind = 0;
    for (let y = -2; y <= 2; y++)
      for (let x = -2; x <= 2; x++) {
        const j = i + y * w + x;
        if (!signal[j] || j === i) continue;
        const a = nx[j],
          b = ny[j],
          agreement = u * a + v * b;
        if (agreement < 0.43) continue;
        const dx = x + offset[j] * a - sx,
          dy = y + offset[j] * b - sy;
        const d = dx * dx + dy * dy;
        if (d < 0.11 || d > 5.64) continue;
        const t = dy * u - dx * v,
          r = dy * a - dx * b;
        if (t * r < 0.48 * d) continue;
        if (
          d > 3.2 &&
          sample(amp, w, h, (i % w) + sx + dx / 2, Math.floor(i / w) + sy + dy / 2) <
            0.65 * Math.min(amp[i], amp[j])
        )
          continue;
        const value = (t * r) / d + 0.28 * agreement - 0.103 * d;
        if (t > 0 && value > ahead) {
          forward[i] = j;
          ahead = value;
        }
        if (t < 0 && value > behind) {
          backward[i] = j;
          behind = value;
        }
      }
  }
  const marks: number[] = [];
  const min = Math.max(10, ink.scale * 18);
  function follow(start: number) {
    const run: EdgeSample[] = [];
    let maximum = 0,
      sum = 0,
      distance = 0,
      i = start;
    do {
      const x = (i % w) + offset[i] * nx[i] + 0.5,
        y = Math.floor(i / w) + offset[i] * ny[i] + 0.5;
      const last = run.at(-1);
      if (last) distance += Math.hypot(x - last.x, y - last.y);
      run.push({ x, y, distance, signal: signal[i] });
      maximum = Math.max(maximum, signal[i]);
      sum += signal[i];
      signal[i] = 0;
      const next = forward[i];
      if (backward[next] !== i) {
        i = 0;
        break;
      }
      i = next;
    } while (signal[i]);
    if (distance < min || maximum < 0.069 || sum / run.length < 0.041) return;
    if (distance < min * 1.6 && maximum < 0.14) return;
    // Only a measured cycle may overlap its start. An open path
    // never closes just because the ends happen to be nearby.
    if (i === start) {
      const extra = Math.min(16, Math.floor(run.length * 0.25));
      for (let j = 0; j < extra; j++) {
        const a = run.at(-1)!,
          b = run[j];
        run.push({ ...b, distance: a.distance + Math.hypot(a.x - b.x, a.y - b.y) });
      }
    }
    const coherence = 0.32 + 0.68 * smooth((distance / min - 1.15) / 3.4);
    edgeCurves(run, { ...ink, pressure: ink.pressure * coherence }, marks);
  }
  // Reciprocal links avoid crossing a junction into a competing edge.
  // Open runs first, then the remaining loops with deterministic start points.
  for (let i = 0; i < signal.length; i++) if (signal[i] && forward[backward[i]] !== i) follow(i);
  for (let i = 0; i < signal.length; i++) if (signal[i]) follow(i);
  const paired = flanks(marks, frame, light);
  for (const mark of filaments(frame, ink)) paired.push(mark);
  return Float32Array.from(paired);
}

export function reinforce(art: Sketch, frame: Plane, light: Light, opts: ReturnType<typeof resolve>) {
  const scale = opts.side / 1376;
  const [width, pressure] = instruments[opts.instrument];
  const marks = connectedEdges(frame, light, {
    scale,
    width: width * scale,
    pressure: pressure * opts.ink,
  });
  let length = 0;
  for (let i = 0; i < marks.length; i += 11) {
    const weight = art.protectedFace ? penWeight(marks, i, art.protectedFace) : 1;
    if (weight < 0.04) continue;
    if (length !== i) marks.copyWithin(length, i, i + 11);
    marks[length + 9] *= weight;
    length += 11;
  }
  if (!length) return;
  const points = new Float32Array(art.points.length + length);
  points.set(art.points);
  points.set(marks.subarray(0, length), art.points.length);
  art.points = points;
  art.count = points.length / 11;
  art.layers.push({ name: 'Edges', end: art.count });
}
