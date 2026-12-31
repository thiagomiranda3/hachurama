import { sample, smooth } from './focus.ts';
import { importance, type Face } from './expression.ts';
import type { analyze, frameData } from './analysis.ts';
import type { Sketch } from './types.ts';
import type { Intrinsic } from './illumination.ts';
import { trace, type Surface, type PathKind } from './surface.ts';

type Frame = ReturnType<typeof frameData>;
type Light = ReturnType<typeof analyze>;
const { abs, max, min, round, hypot, sin, cos, atan2 } = Math;
export type FieldPlan = { input: Intrinsic; field: Surface; face: Face | null };
const cap = (a: number, s: number) => max(-s, min(s, a));

// Paint and light both carry structure. Only a neutral, reliably exposed
// step in similar local material can be treated as a possible cast edge.
// Never manufacture a contour for the separated reflectance image.
export function castEdge(input: Intrinsic, x: number, y: number, tx: number, ty: number) {
  const { w, h, light, reflectance, reliable, boundary, step } = input;
  const read = (a: Float32Array, d: number) => sample(a, w, h, x + tx * d, y + ty * d);
  const changed = max(read(step, 0), read(step, -0.75), read(step, 0.75));
  if (changed < 0.05) return 0;
  const pigment = max(read(boundary, 0), read(boundary, -0.8), read(boundary, 0.8));
  const pair = min(read(reliable, -1.6), read(reliable, 1.6));
  const a = read(light, -1.6),
    b = read(light, 1.6);
  const d = abs(a - b);
  const jump = abs(Math.log(max(1e-8, read(reflectance, -1.6)) / max(1e-8, read(reflectance, 1.6))));
  return (
    pair *
    changed *
    (1 - pigment) *
    (1 - smooth((jump - 0.012) / 0.12)) *
    smooth((d - 0.21) / 0.31) *
    (1 - smooth((d - 1.6) / 0.87))
  );
}

export function bendPasses(
  source: Sketch,
  f: Frame,
  light: Light,
  plan: FieldPlan,
  kind: PathKind,
  split = false,
) {
  const { field, input, face } = plan;
  const { w, h } = f;
  const rx = field.w / w,
    ry = field.h / h,
    ratio = (rx + ry) * 0.5;
  const p = source.points.slice(),
    art = { ...source, points: p };
  let first = 0,
    changed = 0,
    guarded = 0,
    lost = 0,
    turn = 0;
  for (const layer of source.layers) {
    const body = layer.name === 'Texture' || layer.name === 'Shadows';
    const line = layer.name === 'Structure' || layer.name === 'Finish';
    if (body || (split && line))
      for (let i = first * 11; i < layer.end * 11; i += 11) {
        if (p[i + 10] === 3 || p[i + 9] < 0.003) continue;
        const x = (p[i] + 3 * (p[i + 2] + p[i + 4]) + p[i + 6]) / 8;
        const y = (p[i + 1] + 3 * (p[i + 3] + p[i + 5]) + p[i + 7]) / 8;
        const u = (x + 0.5) * rx - 0.5,
          v = (y + 0.5) * ry - 0.5;
        if (u < 1 || v < 1 || u > field.w - 2 || v > field.h - 2) continue;
        if (face && importance(face, x, y) > 0.3) {
          guarded++;
          continue;
        }
        const dx = p[i + 6] - p[i],
          dy = p[i + 7] - p[i + 1],
          len = hypot(dx, dy);
        const z = round(x) + round(y) * w;
        if (len * ratio < 0.62) continue;
        if (line) {
          const weight = castEdge(input, u, v, dy / len, -dx / len);
          if (weight > 0.02) {
            p[i + 9] *= 1 - 0.47 * weight;
            lost++;
          }
          continue;
        }
        const quiet =
          (1 - smooth((light.edge[z] - 0.013) / 0.062)) * smooth((0.85 - light.fine[z]) / 0.22);
        if (quiet < 0.12 || len * ratio > 19.5 || len * ratio < 1.1) continue;
        const curve = trace(field, kind, u, v, len * ratio);
        if (!curve) continue;
        const q = curve.points;
        const diff = 2 * (atan2(q[7] - q[1], q[6] - q[0]) - atan2(dy, dx));
        const angle = 0.5 * atan2(sin(diff), cos(diff));
        // An almost perpendicular choice is ambiguous. Keeping the crossing
        // avoids adjacent strokes turning in opposite directions at the tie.
        const gain =
          0.62 * quiet * smooth((curve.score - 0.17) / 0.69) * (1 - smooth((abs(angle) - 0.46) / 0.77));
        if (gain < 0.04) continue;
        // Rotate about the observed midpoint. A short residual from the
        // traced bend changes the handles but keeps the pen's natural bow.
        const swing = cap(angle, 1.19) * gain;
        const ca = cos(swing),
          sa = sin(swing),
          reverse = (q[6] - q[0]) * dx + (q[7] - q[1]) * dy < 0;
        let valid = true;
        for (let k = 0; k < 8; k += 2) {
          const r = reverse ? 6 - k : k;
          const a = p[i + k] - x,
            b = p[i + k + 1] - y;
          const bias = kind === 'normal' ? 0 : gain * smooth(1 - abs(angle) * 0.51);
          const s = cap((q[r] - u - (r / 6 - 0.5) * (q[6] - q[0])) / rx, len * 0.12);
          const t = cap((q[r + 1] - v - (r / 6 - 0.5) * (q[7] - q[1])) / ry, len * 0.12);
          const X = x + ca * a - sa * b + bias * s,
            Y = y + sa * a + ca * b + bias * t;
          p[i + k] = X;
          p[i + k + 1] = Y;
          if (
            X < 0 ||
            Y < 0 ||
            X > w - 1 ||
            Y > h - 1 ||
            abs(light.fine[z] - light.fine[round(X) + w * round(Y)]) > 0.09 ||
            (face && importance(face, X, Y) > 0.33)
          )
            valid = false;
        }
        if (!valid) {
          p.set(source.points.subarray(i, i + 8), i);
          continue;
        }
        // Budget and pressure are unchanged. Count every affected cubic.
        changed++;
        turn += abs(swing);
      }
    first = layer.end;
  }
  return { art, stats: { changed, guarded, lost, turn: turn / max(1, changed) } };
}
