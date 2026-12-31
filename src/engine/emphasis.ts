import { clamp, smooth, sample } from './focus.ts';
import { rankEdge } from './edge-role.ts';
import { valueGroups } from './value-groups.ts';
import { importance, type Face } from './expression.ts';
import type { Matte } from './background.ts';
import type { Sketch } from './types.ts';
import type { frameData, analyze } from './analysis.ts';

const { max, min, hypot, abs, round } = Math;
type Frame = ReturnType<typeof frameData>;
type Light = ReturnType<typeof analyze>;
export type Emphasis = {
  breaks?: boolean;
  masses?: boolean;
  priority?: boolean;
  face?: Face | null;
  matte?: Matte | null;
  focus?: { x: number; y: number; reach?: number };
  amount?: number;
};

const clampTo = (t: number, d: number) => min(d, max(-d, t));
export function prepareEmphasis(source: Sketch, f: Frame, light: Light, options: Emphasis) {
  const { w, h } = f,
    scale = max(w, h) / 1376;
  const { face, matte } = options;
  const { edge, fine, low } = light;
  const cx = options.focus?.x ?? 0.5 * w,
    cy = options.focus?.y ?? 0.436 * h,
    reach = min(1.5, max(0.55, options.focus?.reach ?? 1));
  const groups = options.masses ? valueGroups(low, f.mask) : null;
  const pos = (x: number, y: number) => min(w - 1, max(0, round(x))) + w * min(h - 1, max(0, round(y)));
  const amount = clamp(options.amount ?? 1);
  // Read an independently estimated foreground in photo coordinates.
  const [l, t, r, b] = source.box;
  const cut = matte
    ? (x: number, y: number) =>
        sample(
          matte.mask,
          matte.w,
          matte.h,
          (l + ((r - l) * (x + 0.5)) / w) * matte.w - 0.5,
          (t + ((b - t) * (y + 0.5)) / h) * matte.h - 0.5,
        )
    : null;
  const stats = {
    roles: { silhouette: 0, contact: 0, form: 0, texture: 0 },
    faded: 0,
    accented: 0,
    adjusted: 0,
    values: groups?.centers,
  };
  function evaluate(
    p: Float32Array,
    i: number,
    x: number,
    y: number,
    dx: number,
    dy: number,
    size: number,
    name: string,
  ) {
    const z = pos(x, y),
      nx = dy / size,
      ny = -dx / size;
    const center = smooth((1.15 - hypot((x - cx) / (0.424 * w), (y - cy) / (0.56 * h)) / reach) / 0.51);
    const focus = cut ? max(center, 0.9 * cut(x, y)) : center;
    const strength = edge[z],
      shade = fine[z];
    const quiet = 1 - smooth((strength - 0.013) / 0.046);
    const structure = name === 'Structure' || name === 'Finish';
    // Carry the hierarchy into the underdrawing. If only the last
    // outline changes, the same dense texture still competes with the face.
    const recess = (1 - focus) * (0.76 + 0.24 * smooth(strength / 0.081));
    let gain = options.priority ? 1 - 0.76 * recess : 1,
      weight = 1;
    if (groups) {
      const shift = groups.guide(low[z], shade) - shade;
      const delta = clampTo((2.1 * shift) / (0.25 + shade), 0.19) * quiet;
      gain *= 1 + delta;
      stats.adjusted += Number(abs(delta) > 0.005);
    }
    if (structure && (options.breaks || options.priority) && strength > 0.012) {
      const e = rankEdge(f, light, x, y, nx, ny, scale);
      const silhouette =
        e.role === 'silhouette' ||
        (cut &&
          abs(
            cut(x + nx * 11 * scale, y + ny * 11 * scale) -
              cut(x - nx * 11 * scale, y - ny * 11 * scale),
          ) > 0.46);
      const role = silhouette ? 'silhouette' : e.role;
      stats.roles[role]++;
      if (options.breaks && !silhouette && role !== 'contact') {
        const fade =
          (1 - smooth((e.pressure - 0.058) / 0.42)) * (1 - smooth((e.width - 0.051) / 0.155));
        const reduction = fade * (0.82 - 0.5 * focus) * smooth((strength - 0.012) / 0.042);
        gain *= 1 - reduction;
        stats.faded += Number(reduction > 0.22);
      }
      if (options.priority) {
        const emphasis =
          role === 'silhouette' ? 0.081 : role === 'contact' ? 0.026 : role === 'form' ? 0.004 : -0.162;
        const ratio = clampTo(
          emphasis * (0.51 + 0.49 * focus) - 0.125 * (1 - focus) * smooth(strength / 0.082),
          0.38,
        );
        gain *= 1 + ratio;
        weight = 1 + 0.31 * ratio;
        stats.accented += Number(ratio > 0.02);
      }
    }
    p[i + 8] *= 1 + amount * (weight - 1);
    p[i + 9] = clamp(p[i + 9] * (1 + amount * (gain - 1)));
    return { z, strength, focus, shade, quiet };
  }
  function protectedAt(x: number, y: number) {
    return !!face && importance(face, x, y) > 0.34;
  }
  return { evaluate, protectedAt, stats };
}

// This is the pressure and width product path. Leave auxiliary layers,
// independent recoveries, pigment identities and input geometry intact.
export function emphasizePortrait(source: Sketch, frame: Frame, light: Light, options: Emphasis) {
  const plan = prepareEmphasis(source, frame, light, {
    ...options,
    // Broad pressure shaping from ink can overwhelm a pale pencil mixture.
    // Keep its independent pigment passes at their measured values.
    masses: source.nib !== 'colored pencil',
    breaks: true,
    priority: true,
  });
  const p = source.points,
    scale = max(frame.w, frame.h) / 1376;
  let begin = 0;
  for (const layer of source.layers) {
    if (['Structure', 'Finish', 'Shadows', 'Texture', 'Base', 'Color', 'Glaze'].includes(layer.name)) {
      for (let i = 11 * begin; i < layer.end * 11; i += 11) {
        if (p[i + 10] === 3) continue;
        const x = (p[i] + p[i + 6] + 3 * (p[i + 2] + p[i + 4])) / 8;
        const y = (p[i + 1] + p[i + 7] + 3 * (p[i + 3] + p[i + 5])) / 8;
        const dx = p[i + 6] - p[i],
          dy = p[i + 7] - p[i + 1],
          size = hypot(dx, dy);
        if (size < 0.59 * scale || plan.protectedAt(x, y)) continue;
        plan.evaluate(p, i, x, y, dx, dy, size, layer.name);
      }
    }
    begin = layer.end;
  }
  return plan.stats;
}
