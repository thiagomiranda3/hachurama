import type { Matte } from './background.ts';
import { blur, clamp, sample, smooth } from './focus.ts';
import type { resolve } from './profiles.ts';
import type { Source } from './strand-field.ts';

const { hypot, cos, sin, atan2, min, max, abs, round } = Math;

// Work only at fuzzy silhouettes with a bright interior. The mask supplies
// an approximate outward normal. Locate the actual transition on the photograph
// and use structure just inside it for a few short, discontinuous clusters.
export function fringe(
  frame: { w: number; h: number },
  source: Source,
  matte: Matte,
  settings: ReturnType<typeof resolve>,
) {
  const { mask, w: W, h: H } = matte;
  const { w, h } = frame;
  const { fine, edge, angle } = source;
  const scale = settings.side / 1376,
    sx = w / W,
    sy = h / H;
  // Require a substantial area of bright or light warm fur before
  // attempting to recover anything. A few glints do not qualify.
  let on = 0,
    light = 0;
  for (let i = 0; i < mask.length; i++)
    if (mask[i] > 0.9) {
      on++;
      const y = matte.luma[i];
      if (y > 165 || (y > 125 && matte.redGreen[i] > 25 && matte.greenBlue[i] > 12)) light++;
    }
  if (light < max(16, on * 0.09)) return [];
  const soft = blur(mask, W, H, 2);
  const coarse = blur(blur(mask, W, H, 7), W, H, 4);
  const at = (x: number, y: number) => min(w - 1, max(0, round(x))) + min(h - 1, max(0, round(y))) * w;
  const cover = (x: number, y: number) => sample(mask, W, H, x / sx - 0.5, y / sy - 0.5);
  // Guard dark details using the absolute input values. A normalized
  // dark coat can otherwise look like white fur against a black wall.
  const dark = mask.map((v, i) => Number(v > 0.86 && matte.luma[i] < 109));
  const avoid = blur(dark, W, H, 5);
  const hazard = (x: number, y: number) => sample(avoid, W, H, x / sx - 0.5, y / sy - 0.5) > 0.001;
  const marks: number[] = [];
  const occupied = new Uint8Array(W * H);
  let state = (settings.seed ?? 928371) ^ 0x9140ea6;
  const r = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
  const g = () => r() + r() + r() - 1.5;

  function cluster(x: number, y: number, i: number, stride: number) {
    if (mask[i] < 0.5 === mask[i + stride] < 0.5) return;
    const t = (0.5 - mask[i]) / (mask[i + stride] - mask[i]);
    const grad = (step: number) =>
      (soft[i - step] - soft[i + step]) * (1 - t) +
      (soft[i + stride - step] - soft[i + stride + step]) * t;
    const u = grad(1),
      v = grad(W),
      m = hypot(u, v);
    if (m < 0.14) return;
    const nx = u / m,
      ny = v / m;
    const X = (x + 0.5 + (stride === 1 ? t : 0)) * sx,
      Y = (y + 0.5 + (stride === W ? t : 0)) * sy;
    const idx = (offset: number, side = 0) =>
      at(X + (nx * offset - ny * side) * scale, Y + (ny * offset + nx * side) * scale);
    let inside = 0,
      outside = 0,
      activity = 0,
      an = 0,
      bn = 0,
      weight = 0,
      red = 0,
      green = 0,
      luma = 0;
    const chroma = (data: Float32Array, d: number, s: number) =>
      sample(data, W, H, X / sx - 0.5 + nx * d - ny * s, Y / sy - 0.5 + ny * d + nx * s);
    for (const s of [-7, 0, 7]) {
      inside += fine[idx(-20, s)] / 3;
      luma += chroma(matte.luma, -3, s / 6) / 3;
      red += chroma(matte.redGreen, -3, s / 6) - chroma(matte.redGreen, 3, s / 6);
      green += chroma(matte.greenBlue, -3, s / 6) - chroma(matte.greenBlue, 3, s / 6);
      outside += fine[idx(17, s)] / 3;
      for (const depth of [13, 20, 27, 35, 44]) {
        const j = idx(-depth, s);
        const a = angle[j],
          q = min(0.075, edge[j]);
        activity += q / 15;
        an += q * cos(2 * a);
        bn += q * sin(2 * a);
        weight += q;
      }
    }
    const color = smooth((hypot(red, green) / 3 - 8) / 21);
    if (inside > 0.49 || luma < 124 || hazard(X, Y)) return;
    const support =
      max(smooth((outside - inside - 0.06) / 0.21), color) *
      smooth((0.49 - inside) / 0.32) *
      max(smooth(activity / 0.009), 0.69 * smooth((luma - 189) / 36));
    if (support < 0.025) return;
    // Follow a short segment of an observed brightness step. Break the
    // line often, moving a little inward to leave paper between clusters.
    // There is no closed contour and no dependence on the subject's pose.
    if (r() < (0.28 * support) / (abs(nx) + abs(ny)) && outside - inside > 0.23 && inside < 0.29) {
      const span = 7 + 14 * r();
      const points: number[] = [];
      let lastShift = 0;
      for (let j = 0; j < 4; j++) {
        const s = (j / 1.5 - 1) * span;
        let shift = 0,
          peak = 0.093;
        for (let d = -12; d <= 12; d++) {
          const contrast = (fine[idx(d + 3, s)] - fine[idx(d - 3, s)]) / (1 + 0.0025 * d * d);
          if (contrast > peak) {
            peak = contrast;
            shift = d;
          }
        }
        if (peak <= 0.093 || (j && abs(lastShift - shift) > 7)) break;
        lastShift = shift;
        let back = shift - 3.6 + g() * 1.5;
        while (
          back > shift - 11 &&
          cover(X + (nx * back - ny * s) * scale, Y + (ny * back + nx * s) * scale) < 0.81
        )
          back--;
        const px = X + (nx * back - ny * s) * scale,
          py = Y + (ny * back + nx * s) * scale;
        if (
          hazard(px, py) ||
          cover(px, py) < 0.42 ||
          fine[at(px, py)] > 0.43 ||
          px < 2 ||
          py < 2 ||
          px > w - 2 ||
          py > h - 2
        )
          break;
        points.push(px, py);
      }
      const amount = clamp((0.34 + 0.31 * r()) * settings.ink * smooth(settings.quiet ?? 0) * support);
      if (points.length === 8 && amount > 0.02) {
        const width = 0.89 + 0.49 * r();
        if (!occupied[i]) {
          marks.push(...points, width, amount * 0.9, 1);
          // Neighboring candidates may belong to the same step. Suppress
          // overlapping arcs so the eye can still read an open boundary.
          const gap = Math.ceil(span / 6.6);
          for (let v = -gap; v <= gap; v++)
            for (let u = -gap; u <= gap; u++) {
              if (v * v + u * u <= gap * gap && x + u >= 0 && x + u < W && y + v >= 0 && y + v < H)
                occupied[i + u + W * v] = 1;
            }
        }
      }
    }
    // A small moving fan creates groups and gaps. Never trace the rim itself.
    const sweep =
      sin((0.014 * X) / scale + (0.023 * Y) / scale) +
      0.47 * sin((0.034 * X) / scale - (0.021 * Y) / scale);
    const frequency = (0.36 + 0.24 * support + 0.145 * sweep) / (abs(nx) + abs(ny));
    if (r() > frequency) return;
    const gx = coarse[i - 1] - coarse[i + 1],
      gy = coarse[i - W] - coarse[i + W];
    const gm = hypot(gx, gy) + 0.002;
    const normal = atan2(0.24 * ny + (0.76 * gy) / gm, 0.24 * nx + (0.76 * gx) / gm);
    const axis = 0.5 * atan2(bn, an);
    const bend = 0.69 * sin(2 * (axis - normal));
    const trust = hypot(an, bn) / (weight + 0.014);
    const direction =
      normal + min(0.92, max(-0.92, bend * (0.12 + 0.61 * trust) + 0.27 * sweep + 0.146 * g()));
    // If the color transition is offset from the cut, relocate the tip.
    let best = 0.04,
      offset = 0;
    for (let d = -10; d <= 11; d += 2) {
      const level = (fine[idx(d + 4)] - fine[idx(d - 4)]) / (1 + 0.003 * d * d);
      if (level > best) {
        best = level;
        offset = d;
      }
    }
    if (best <= 0.04 && outside - inside < 0.22 && color < 0.12) return;
    const count = 2 + Math.floor(r() * 6);
    const length = (33 + 90 * r()) * max(0.65, min(1.27, settings.length)) * scale;
    for (let k = 0; k < count; k++) {
      const across = ((k + 0.35 * r()) / count - 0.5) * scale * 15;
      const a = direction + 0.09 * g() + (across * 0.014) / scale;
      const l = length * (0.42 + 0.71 * r());
      const tip = (offset * 0.72 - 3 + g() * 10) * scale;
      const x1 = X + nx * tip - ny * across,
        y1 = Y + ny * tip + nx * across;
      const x0 = x1 - l * cos(a),
        y0 = y1 - l * sin(a);
      const curve = l * (0.086 * g() - 0.073 * sweep);
      const pos = (t: number) => [
        x0 + t * (x1 - x0) - 4 * t * (1 - t) * curve * sin(a),
        y0 + t * (y1 - y0) + 4 * t * (1 - t) * curve * cos(a),
      ];
      if (cover(x0, y0) < 0.84 || cover(x1, y1) < 0.04) continue;
      // The root and inner section must stay on light fur. Short marks
      // cannot pass across an eye, nose or a second edge on the way out.
      let ok = true;
      for (let j = 0; j <= 10; j++) {
        const [px, py] = pos(j / 10);
        if (px < 2 || py < 2 || px >= w - 2 || py >= h - 2 || hazard(px, py)) {
          ok = false;
          break;
        }
        if (j <= 6) {
          const p = at(px, py);
          if (fine[p] > 0.5 || fine[p] > inside + 0.22 || edge[p] > 0.186 || cover(px, py) < 0.66) {
            ok = false;
            break;
          }
        }
      }
      if (!ok) continue;
      const drift = curve * 1.333;
      const opacity = clamp(
        (0.137 + 0.248 * r()) *
          support ** 0.62 *
          settings.ink *
          min(1, settings.detail) *
          smooth(settings.quiet ?? 0),
      );
      if (opacity < 0.012) continue;
      marks.push(
        x0,
        y0,
        x0 + (x1 - x0) / 3 - drift * sin(a),
        y0 + (y1 - y0) / 3 + drift * cos(a),
        x1 - (x1 - x0) / 3 - drift * sin(a),
        y1 - (y1 - y0) / 3 + drift * cos(a),
        x1,
        y1,
        0.54 + 0.47 * r(),
        opacity,
        r() > 0.42 ? 0 : 1,
      );
    }
  }
  for (let y = 2; y < H - 3; y++)
    for (let x = 2; x < W - 3; x++) {
      const i = y * W + x;
      cluster(x, y, i, 1);
      cluster(x, y, i, W);
    }
  return marks;
}
