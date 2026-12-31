import type { CoatFrame, CoatLight } from './fur-direction.ts';
import { blur, clamp, sample, smooth } from './focus.ts';

const { max, min, abs, round, hypot, sqrt } = Math;

// A dark fold can lie entirely below the black point of the tonal pass.
// Look again at the measured brightness before clipping. Follow an actual
// change of value on its lighter side. Stop where that change disappears.
export function shadowRelief(
  frame: Pick<CoatFrame, 'w' | 'h' | 'mask' | 'shadow'>,
  fields: Pick<CoatLight, 'low' | 'fade'>,
  scale: number,
  seed: number,
  pencil: boolean,
) {
  const { w, h, mask, shadow } = frame;
  if (!shadow) return new Float32Array();
  const s = max(0.54, scale),
    step = max(1, round(s * 2.1));
  const a = blur(
    Float32Array.from(shadow, (v) => min(114, v)),
    w,
    h,
    max(1, round(s * 1.55)),
  );
  const low = blur(a, w, h, round(s * 11)),
    out: number[] = [];
  const tap = (x: number, y: number) => sample(a, w, h, x, y);
  const read = (x: number, y: number) =>
    max(0, min(w - 1, round(x))) + max(0, min(h - 1, round(y))) * w;
  let state = seed ^ 0x23cba4;
  const r = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  const direction = (x: number, y: number) => {
    const dx = tap(x + step, y) - tap(x - step, y),
      dy = tap(x, y + step) - tap(x, y - step);
    const len = hypot(dx, dy);
    return [dx / (len || 1), dy / (len || 1), len] as const;
  };
  const pitch = 2.55 * sqrt(s);
  for (let v = step * 2; v < h - step * 2; v += pitch)
    for (let u = step * 2; u < w - step * 2; u += pitch) {
      const x = u + r() * pitch,
        y = v + r() * pitch;
      const i = read(x, y);
      if (mask[i] < 0.86 || fields.fade[i] < 0.72 || fields.low[i] < 0.59 || a[i] > 95 || low[i] > 91)
        continue;
      const shade = smooth((95 - low[i]) / 38) * smooth((fields.low[i] - 0.59) / 0.26);
      const [nx, ny, g] = direction(x, y);
      const reach = 6.4 * s;
      const dark = tap(x - nx * reach, y - ny * reach),
        light = tap(x + nx * reach, y + ny * reach);
      const support = shade * smooth((63 - dark) / 31) * smooth((96 - light) / 34);
      const contrast = smooth((light - dark - 3) / 15) * smooth((g - 1.05) / 4.2);
      // Keep only the central ridge of the transition. Otherwise the same
      // dark line collects a series of parallel bright rings.
      const offset = 2.1 * s;
      const ridge =
        g >
        1.023 *
          max(
            direction(x + offset * nx, y + offset * ny)[2],
            direction(x - offset * nx, y - offset * ny)[2],
          );
      if (ridge && support * contrast > 0.065) {
        const tip = (sign: number) => {
          let tx = x,
            ty = y,
            dx = nx,
            dy = ny,
            dist = 0;
          const stop = (3.7 + 6.4 * r()) * s;
          for (let k = 0; k < stop; k += 1.76 * s) {
            const nextX = tx - dy * sign * 1.76 * s,
              nextY = ty + dx * sign * 1.76 * s;
            const [ex, ey, strength] = direction(nextX, nextY);
            if (
              ex * dx + ey * dy < 0.83 ||
              ex * nx + ey * ny < 0.32 ||
              strength < 1.12 ||
              abs(tap(nextX, nextY) - a[i]) > 10 ||
              mask[read(nextX, nextY)] < 0.72
            )
              break;
            tx = nextX;
            ty = nextY;
            dx = ex;
            dy = ey;
            dist += 1.76 * s;
          }
          const lift = s * 2.45;
          const depth = dist * 0.57 * sign;
          return [
            tx + lift * dx,
            ty + lift * dy,
            tx + lift * dx + dy * depth,
            ty + lift * dy - dx * depth,
            dist,
          ];
        };
        const z = tip(-1),
          q = tip(1);
        if (z[4] + q[4] >= 7.5 * s)
          out.push(
            z[0],
            z[1],
            z[2],
            z[3],
            q[2],
            q[3],
            q[0],
            q[1],
            (0.57 + 0.65 * r()) * sqrt(s),
            clamp(support * contrast * (pencil ? 0.162 : 0.204) * (0.61 + 0.78 * r())),
            3,
          );
      }
      // Broken light hatching gives the rounded plane just above a crease
      // room to turn. Keep the measured dark trough untouched.
      const raised = smooth((a[i] - low[i]) / 7.2) * smooth((a[i] - 6) / 18) * smooth((71 - a[i]) / 32);
      if (raised * shade > 0.09 && r() < 0.75) {
        const ang = -0.96 + 0.128 * (r() + r() - 1) + (r() < 0.22 ? 1.14 : 0);
        const l = (3.65 + 6.11 * r()) * s;
        const dx = l * Math.cos(ang),
          dy = l * Math.sin(ang);
        if (
          min(tap(x - dx, y - dy), tap(x + dx, y + dy)) < a[i] - 6 ||
          max(tap(x - dx, y - dy), tap(x + dx, y + dy)) > a[i] + 14
        )
          continue;
        out.push(
          x - dx,
          y - dy,
          x - 0.37 * dx - (0.23 * dy * s) / l,
          y - 0.37 * dy,
          x + 0.35 * dx,
          y + 0.35 * dy,
          x + dx,
          y + dy,
          (0.86 + 0.93 * r()) * sqrt(s),
          clamp(raised * shade * (pencil ? 0.046 : 0.061) * (0.72 + 0.49 * r())),
          3,
        );
      }
    }
  return new Float32Array(out);
}
