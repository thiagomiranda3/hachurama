import { clamp, smooth } from './focus.ts';
import type { analyze, frameData } from './analysis.ts';
import { media, surfaceField, type ResponseWeights } from './surface-field.ts';
import { importance, type Face } from './expression.ts';
import type { Subject } from './profiles.ts';

const { min, max, abs, hypot, round, cos, sin } = Math;

// Apply each response to an existing mark once. Never add a second outline.
export function adaptStroke(
  p: Float32Array,
  j: number,
  field: ResponseWeights,
  tangent: number,
  gap: number,
  strength: number,
) {
  const x = (p[j] + p[j + 6]) / 2,
    y = (p[j + 1] + p[j + 7]) / 2;
  const { skin, fur, metal, glass, wood, fabric, water, stone, leaves } = field;
  const alpha = p[j + 9],
    white = p[j + 10] === 3;
  const flash = smooth((gap - 0.008) * 14);
  if (white) {
    p[j + 9] = clamp(alpha * (1 + strength * flash * (0.47 * metal + 0.17 * glass)));
    return;
  }
  const wave = sin(0.079 * x + 0.021 * y + 0.34 * sin(0.033 * y));
  const gapWeight = flash * (0.15 + 0.84 * wave ** 4);
  const fold = sin(0.073 * x + 0.021 * y + 0.5 * sin(0.045 * y));
  p[j + 9] = clamp(
    alpha *
      (1 +
        strength *
          (-0.39 * skin * (1 - alpha) -
            0.86 * glass * gapWeight +
            0.29 * metal * (alpha - 0.35) -
            0.24 * fabric * fold ** 2 +
            0.07 * wood * wave +
            0.12 * stone +
            0.1 * leaves)),
  );
  const soft = strength * (1 - smooth((alpha - 0.33) / 0.45));
  const shorten = soft * (0.77 * stone + 0.56 * leaves + 0.24 * water);
  const bend = soft * (0.47 * wood + 0.59 * fur + 0.48 * leaves + 0.35 * fabric + 0.71 * water);
  if (bend + shorten <= 0.0001) return;
  // Low-pressure interior strokes can change shape. Wet stone becomes short
  // grain. A group of leaves shares a slight bow. Shallow arcs follow ripples.
  const dx = p[j + 6] - p[j],
    dy = p[j + 7] - p[j + 1],
    length = hypot(dx, dy);
  const ripples = (water * 0.71) / (bend / max(0.00001, soft) + 0.0001);
  const a = tangent + (Math.atan2(sin(-2 * tangent), cos(-2 * tangent)) * 0.5 + 0.065 * wave) * ripples;
  const u = cos(a),
    v = sin(a),
    sign = dx * u + dy * v < 0 ? -1 : 1;
  const bow = fold * min(4, length * 0.09) * (1 + fabric + leaves);
  const taper = fur * min(length * 0.067, 2.5) * sin(x * 0.12 - y * 0.057);
  const mix = min(1, bend + shorten);
  for (let k = 0; k < 4; k++) {
    const t = k / 3;
    const along = (t - 0.5) * length * sign * (1 + 0.22 * wood + 0.23 * fur);
    const across = (k === 1 || k === 2 ? bow : 0) + taper * (1 - t);
    const q = j + 2 * k;
    const X = x + along * u - across * v,
      Y = y + along * v + across * u;
    p[q] += mix * ((1 - shorten) * (p[q] + bend * (X - p[q]) - x) + x - p[q]);
    p[q + 1] += mix * ((1 - shorten) * (p[q + 1] + bend * (Y - p[q + 1]) - y) + y - p[q + 1]);
  }
  p[j + 8] *= 1 + shorten * 0.42 - soft * (0.26 * fur + 0.13 * wood);
}

export function surfaceStrokes(
  p: Float32Array,
  frame: ReturnType<typeof frameData>,
  source: ReturnType<typeof analyze>,
  photo: Parameters<typeof surfaceField>[2],
  subject: Subject,
  face: Face | null,
) {
  const { w, h, mask } = frame;
  const { edge, fine, flow, mid, low } = source;
  const lookup = surfaceField(frame, fine, photo, subject);
  const work = lookup(0, 0);
  const at = (x: number, y: number) => max(0, min(w - 1, round(x))) + w * max(0, min(h - 1, round(y)));
  const totals: ResponseWeights = {
    skin: 0,
    fur: 0,
    metal: 0,
    glass: 0,
    wood: 0,
    fabric: 0,
    water: 0,
    stone: 0,
    leaves: 0,
  };
  const prior = new Float32Array(11);
  for (let j = 0; j < p.length; j += 11) {
    const x = (p[j] + p[j + 6]) / 2,
      y = (p[j + 1] + p[j + 7]) / 2;
    if (x < 0 || x >= w || y < 0 || y >= h) continue;
    const i = at(x, y);
    const white = p[j + 10] === 3;
    if (face) {
      const d = face.right.x - face.left.x;
      const across = x - (face.right.x + face.left.x) / 2;
      const along = y - (face.right.y + face.left.y) / 2;
      if (
        (abs(across) < 0.97 * d && along > -0.52 * d && along < 0.9 * d) ||
        (abs(x - face.mouth.x) < 0.8 * d && abs(y - face.mouth.y) < 0.48 * d)
      )
        continue;
    }
    const protection = face ? smooth((importance(face, x, y) - 0.32) / 0.38) : 0;
    const strength = mask[i] * (1 - protection) * (white ? 1 : 1 - smooth((edge[i] - 0.021) / 0.129));
    if (strength < 0.012 || p[j + 9] < 0.015) continue;
    const weights = lookup(x, y, work);
    if (!media.some((k) => weights[k] > 0.022)) continue;
    for (let k = 0; k < 11; k++) prior[k] = p[j + k];
    adaptStroke(p, j, weights, flow[i], max(low[i] - fine[i], mid[i] - fine[i]), strength);
    // Compare the original and proposed paths. A bent stroke must stay on the
    // same side of a local shadow, silhouette or highlight as the original.
    if (!white && (p[j] !== prior[0] || p[j + 1] !== prior[1])) {
      const steps = max(4, Math.ceil(hypot(p[j + 6] - p[j], p[j + 7] - p[j + 1]) / 4));
      let blocked = false;
      for (let k = 0; k <= steps; k++) {
        const t = k / steps,
          s = 1 - t;
        const a = s ** 3,
          b = 3 * s * s * t,
          c = 3 * t * t * s,
          d = t ** 3;
        const X = a * p[j] + b * p[j + 2] + c * p[j + 4] + d * p[j + 6];
        const Y = a * p[j + 1] + b * p[j + 3] + c * p[j + 5] + d * p[j + 7];
        const next = at(X, Y);
        const before = at(
          a * prior[0] + b * prior[2] + c * prior[4] + d * prior[6],
          a * prior[1] + b * prior[3] + c * prior[5] + d * prior[7],
        );
        if (
          X < 0 ||
          X >= w ||
          Y < 0 ||
          Y >= h ||
          abs(mask[next] - mask[before]) > 0.06 ||
          abs(fine[next] - fine[before]) > 0.058 ||
          (edge[next] > 0.14 && next !== before)
        ) {
          blocked = true;
          break;
        }
      }
      if (blocked) {
        p.set(prior, j);
        continue;
      }
    }
    for (const k of media) totals[k] += strength * weights[k];
  }
  return totals;
}
