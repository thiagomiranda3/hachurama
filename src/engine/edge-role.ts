import { clamp, sample, smooth } from './focus.ts';
import { connectedEdges } from './contours.ts';
import type { CoatLight, CoatFrame } from './fur-direction.ts';
const { min, max, abs, hypot } = Math;

type Tone = Pick<CoatLight, 'fine' | 'mid' | 'low' | 'fade'>;
type Frame = Pick<CoatFrame, 'w' | 'h' | 'mask' | 'raw'>;
export type Role = 'silhouette' | 'form' | 'contact' | 'texture';

// Evidence for an edge has to survive a second, wider reading. Abrupt
// changes in texture alone are poor reasons to enclose a shape.
export function rankEdge(
  f: Frame,
  fields: Tone,
  x: number,
  y: number,
  nx: number,
  ny: number,
  s: number,
) {
  const { w, h, mask } = f;
  const { fine, mid, low, fade } = fields;
  const at = (a: Float32Array, d: number) => sample(a, w, h, x + d * nx * s, y + d * ny * s);
  const near = at(fine, 3) - at(fine, -3),
    far = at(mid, 10) - at(mid, -10);
  const width = abs(far),
    peak = abs(near);
  const inside = min(at(mask, 5), at(mask, -5));
  const seam = abs(at(mask, 8) - at(mask, -8));
  const same = near * far > 0;
  const dark = max(at(mid, 6), at(mid, -6));
  const neighborhood = at(low, 0);
  const narrow = smooth((peak - 0.022) / 0.17);
  const broad = smooth((width - 0.04) / 0.28);
  const contact = smooth((dark - 0.48) / 0.31) * smooth((peak - 0.052) / 0.21);
  const boundary = smooth((seam - 0.15) / 0.55);
  const role: Role =
    boundary > 0.45
      ? 'silhouette'
      : contact > 0.48
        ? 'contact'
        : same && width > 0.073
          ? 'form'
          : 'texture';
  const alignment = same ? 1 : 0.28;
  const detail = 0.14 + 0.86 * smooth((neighborhood - 0.25) / 0.34);
  const reliable = clamp(
    0.18 * narrow + (0.36 + 0.19 * detail) * broad * alignment + 0.39 * contact + 0.48 * boundary,
  );
  const distance = at(fade, 0);
  const pressure = clamp(
    (0.1 + 0.91 * reliable) * (0.45 + 0.55 * inside) * smooth((distance - 0.38) / 0.36),
  );
  return { role, pressure, dark, peak, width, neighborhood };
}

// Alternating light and dark flanks follow the same observed stroke.
// Skip the quiet stretches instead of closing a line through them.
export function accents(
  f: Frame,
  fields: CoatLight,
  scale: number,
  ink: number,
  colored: boolean,
  border: (x: number, y: number) => number,
) {
  const p = connectedEdges(f, fields, { width: 1.06 * scale, pressure: 1.07 * ink, scale });
  const out: number[] = [];
  for (let j = 0; j < p.length; j += 11) {
    const x = (p[j] + 3 * p[j + 2] + 3 * p[j + 4] + p[j + 6]) / 8;
    const y = (p[j + 1] + 3 * p[j + 3] + 3 * p[j + 5] + p[j + 7]) / 8;
    const dx = p[j + 6] + p[j + 4] - p[j + 2] - p[j],
      dy = p[j + 7] + p[j + 5] - p[j + 3] - p[j + 1];
    const size = hypot(dx, dy) || 1;
    const { role, pressure, dark, neighborhood, peak } = rankEdge(
      f,
      fields,
      x,
      y,
      dy / size,
      -dx / size,
      scale,
    );
    const lift = p[j + 10] === 3;
    const form = role === 'contact' || role === 'form';
    const bottom = 1 - 0.997 * smooth((y / f.h - 0.61) / 0.255);
    const gain =
      bottom *
      border(x, y) *
      pressure *
      (form ? 1.15 : 0.48) *
      (0.5 + 0.5 * smooth((neighborhood - 0.15) / 0.36));
    const alpha = clamp(p[j + 9] * gain * (lift ? 0.71 : 1.45));
    if (alpha < 0.075 || peak < 0.02) continue;
    const index = lift ? 3 : dark > 0.66 ? 2 : colored ? 0 : 1;
    out.push(...p.subarray(j, j + 8), p[j + 8] * (lift ? 0.74 : 1), alpha, index);
  }
  return Float32Array.from(out);
}
