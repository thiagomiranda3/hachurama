import { clearance } from './clearance.ts';
import { blur, smooth } from './focus.ts';
import { penWeight } from './gesture.ts';
import type { analyze, frameData } from './analysis.ts';
import type { Sketch } from './types.ts';

export const crossingAngles = [0, 30, 45, 60, 75, 90];
const { PI, atan2, sin, cos, abs, min, max, round } = Math;
const radians = PI / 180;
const axis = (turn: number) => 0.5 * atan2(sin(2 * turn), cos(2 * turn));

// A request is a preferred angle relative to the first hatch family,
// not an absolute compass heading. Do not touch the primary strokes.
// Negative tone fractions identify the return passes in both engines.
export function crosshatch(
  art: Sketch,
  frame: Pick<ReturnType<typeof frameData>, 'w' | 'h' | 'raw' | 'mask'>,
  fields: Pick<ReturnType<typeof analyze>, 'edge' | 'flow' | 'fine' | 'mid'>,
  degrees: number,
  fineStyle: boolean,
) {
  const { points: p, toneMix, protectedFace: face } = art;
  if (!toneMix || !degrees || !crossingAngles.includes(degrees) || face === null) return;
  const { w, h, raw, mask } = frame;
  const { edge, flow, fine, mid } = fields;
  const start = (art.seascape?.bottom ?? 0) * h;
  const stride = w + 1;
  const blocked = new Uint32Array(stride * (h + 1));
  const strength = blur(edge, w, h, max(4, round(max(w, h) / 174)));
  for (let y = 0, i = 0; y < h; y++) {
    let sum = 0;
    for (let x = 0; x < w; x++, i++) {
      // Keep dark accents, pin lights, edges and reliable neighboring
      // texture in place, even when a long curve starts on an even plane.
      if (
        y < start ||
        mask[i] < 0.83 ||
        strength[i] > 0.105 ||
        edge[i] > 0.175 ||
        mid[i] - fine[i] > 0.061 ||
        fine[i] - mid[i] > 0.087 ||
        abs(raw[i] - mid[i]) > 0.168
      )
        sum++;
      blocked[(y + 1) * stride + x + 1] = blocked[y * stride + x + 1] + sum;
    }
  }
  const open = clearance(blocked, w, h);
  const next = new Float32Array(8);
  const request = degrees * radians;
  let total = 0,
    changed = 0,
    before = 0,
    after = 0,
    turn = 0;
  for (let n = 0, i = 0; n < toneMix.length; n++, i += 11) {
    if (toneMix[n] >= 0 || p[i + 10] === 3) continue;
    total++;
    if (toneMix[n] > -0.985 || !open(p, i) || (face && penWeight(p, i, face) < 1)) continue;
    const x = (p[i] + p[i + 6]) * 0.5,
      y = (p[i + 1] + p[i + 7]) * 0.5;
    const dx = p[i + 6] - p[i],
      dy = p[i + 7] - p[i + 1];
    if (dx * dx + dy * dy < 25) continue;
    const j = min(h - 1, round(y)) * w + min(w - 1, round(x));
    const a = atan2(dy, dx);
    const relative = axis(a - flow[j]);
    const error = abs(abs(relative) - request);
    if (error < 0.043) continue;
    // Keep both return families. A nearest-sign rule alone would break
    // the nearly parallel return into two alternating directions.
    const side = fineStyle ? (relative < 0 ? -1 : 1) : cos(2 * (a + 0.95)) > 0 ? -1 : 1;
    const weight = 0.925 * (1 - smooth((strength[j] - 0.019) / 0.081));
    const delta = axis(side * request - relative) * weight;
    if (abs(delta) < 0.021) continue;
    const residual = abs(abs(axis(relative + delta)) - request);
    if (residual >= error) continue;
    // Rigidly rotate all four points about the chord center. Never
    // lengthen, add, delete or darken strokes to force a crossing.
    const ca = cos(delta),
      sa = sin(delta);
    for (let k = 0; k < 8; k += 2) {
      const u = p[i + k] - x,
        v = p[i + k + 1] - y;
      next[k] = x + u * ca - v * sa;
      next[k + 1] = y + u * sa + v * ca;
    }
    if (!open(next, 0) || (face && penWeight(next, 0, face) < 1)) continue;
    p.set(next, i);
    before += error;
    after += residual;
    turn += abs(delta);
    changed++;
  }
  const norm = (changed || 1) * radians;
  return { total, changed, before: before / norm, after: after / norm, turn: turn / norm };
}
