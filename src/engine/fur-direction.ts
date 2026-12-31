import { valueGroups } from './value-groups.ts';
import { ridges } from './fur-peaks.ts';
import type { analyze, frameData } from './analysis.ts';
import { blur, clamp, smooth } from './focus.ts';

const { min, max, round, hypot, abs, atan2, cos, sin } = Math;
export type CoatFrame = ReturnType<typeof frameData>;
export type CoatLight = ReturnType<typeof analyze>;

// Measure an axis on a small grid. A dark, detailed region carries more
// weight than a broad shadow. Avoid the contour itself and the lower crop.
export function coatFlow(frame: CoatFrame, light: CoatLight) {
  const { w, h, mask } = frame;
  const peaks = ridges(frame);
  const groups = valueGroups(light.low, mask);
  const { fine, mid, low, edge, fade, angle } = light;
  const side = max(w, h),
    s = side / 1376,
    step = max(3, round(5 * s));
  const W = Math.ceil(w / step),
    H = Math.ceil(h / step);
  const empty = () => new Float32Array(W * H);
  const dx = empty(),
    dy = empty(),
    count = empty();
  let mx = 0,
    my = 0,
    weight = 0;
  const index = (x: number, y: number) =>
    max(0, min(W - 1, round(x / step))) + W * max(0, min(H - 1, round(y / step)));
  for (let y = 1; y < h - 1; y += 2)
    for (let x = 1; x < w - 1; x += 2) {
      const i = x + y * w,
        j = index(x, y);
      const a = angle[i] * 2;
      const e = mask[i] * smooth((fade[i] - 0.51) / 0.32) * min(0.081, edge[i]);
      const v = e * (1 - 0.81 * smooth((edge[i] - 0.074) / 0.14));
      dx[j] += v * cos(a);
      dy[j] += v * sin(a);
      count[j] += v;
      const center = smooth(1.32 - hypot((x / w - 0.5) * 2.5, (y / h - 0.355) * 3.23));
      const z =
        e *
        center *
        center *
        (0.035 + smooth((fine[i] - 0.36) / 0.38) * (0.27 + min(1, max(0, fine[i] - low[i]) * 6)));
      mx += x * z;
      my += y * z;
      weight += z;
    }
  const cx = weight > 1 ? mx / weight : w * 0.5,
    cy = weight > 1 ? my / weight : h * 0.35;
  const A = blur(blur(dx, W, H, 5), W, H, 4),
    B = blur(blur(dy, W, H, 5), W, H, 4),
    mass = blur(blur(count, W, H, 5), W, H, 4);
  const U = empty(),
    V = empty(),
    depth = empty(),
    crest = empty(),
    radius = empty(),
    length = empty();
  for (let y = 0, k = 0; y < H; y++)
    for (let x = 0; x < W; x++, k++) {
      const X = min(w - 1, x * step),
        Y = min(h - 1, y * step),
        i = X + Y * w;
      const u = (X - cx) / w,
        v = (Y - cy) / h;
      const d = hypot(2.05 * u, 2.7 * v);
      const chest = smooth((v - 0.095) / 0.29);
      const under = 1 - smooth((abs(u) - 0.1) / 0.22);
      const across = u * (1 - 0.6 * chest);
      const down = v * (1.04 + 0.25 * under) + 0.035 * (1 - under);
      const radial = atan2(down, across);
      const confidence = hypot(A[k], B[k]) / (0.014 + mass[k]);
      const evidence = smooth((confidence - 0.13) / 0.64) * smooth((fade[i] - 0.44) / 0.33);
      const steer = 0.17 + 0.77 * smooth((d - 0.15) / 0.42) + 0.15 * chest;
      const amount = evidence * (1.27 - 0.55 * chest);
      const local = atan2(B[k], A[k]);
      const swing =
        0.069 * sin(0.017 * X + 0.009 * Y) +
        0.057 * cos(0.016 * Y - 0.021 * X) +
        0.035 * sin(0.061 * X - 0.02 * Y);
      const a =
        0.5 *
          atan2(
            steer * sin(radial * 2) + amount * sin(local),
            steer * cos(radial * 2) + amount * cos(local),
          ) +
        swing;
      U[k] = cos(a * 2);
      V[k] = sin(a * 2);
      crest[k] = peaks.strength(X, Y);
      radius[k] = d;
      // Coherent strands can continue into a low-contrast patch.
      // Short, noisy texture and flat deep shadows need less reach.
      const noise =
        smooth((mass[k] / (s * s) - 0.14) / 0.21) * (1 - smooth((confidence - 0.13) / 0.49));
      const flat = smooth((mid[i] - 0.55) / 0.29) * (1 - smooth((confidence - 0.27) / 0.48));
      length[k] = 1 - 0.57 * noise - 0.27 * flat;
      depth[k] = clamp(mid[i] + 0.86 * (mid[i] - low[i]));
    }
  const at = (x: number, y: number) => {
    const k = index(x, y),
      a = 0.5 * atan2(V[k], U[k]);
    return (x - cx) * cos(a) + (y - cy) * sin(a) < 0 ? a + Math.PI : a;
  };
  // At a clipped border the mask alone can be solid. Taper the
  // ground there, keeping individual flyaways and observed peaks.
  const border = (x: number, y: number) => {
    const gap = min(x / w, 1 - x / w),
      outer = abs(x - cx) / w;
    const tail = smooth((outer - 0.341) / 0.13);
    return (
      (0.008 + 0.992 * smooth((gap - 0.016) / 0.126)) *
      (1 - 0.986 * tail) *
      (0.041 + 0.959 * smooth((y / h - 0.012) / 0.095))
    );
  };
  const finish = (x: number, y: number, v: number) => finishAt(y, h, v) * border(x, y);
  return { cx, cy, s, index, at, radius, depth, length, peaks, crest, groups, finish, border };
}
export type CoatFlow = ReturnType<typeof coatFlow>;

// Broad pigment stops before the crop. Long individual hairs can still
// cross it, so the rim is formed by tips of varying lengths.
export function finishAt(y: number, h: number, fade: number) {
  return (0.025 + 0.975 * smooth((fade - 0.45) / 0.39)) * (1 - 0.982 * smooth((y / h - 0.693) / 0.342));
}
