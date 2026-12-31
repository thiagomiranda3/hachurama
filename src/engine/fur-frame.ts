import { study } from './framing.ts';
import { separate } from './background.ts';
import { blur, sample, smooth } from './focus.ts';
import type { Region } from './types.ts';
import type { resolve } from './profiles.ts';

type Settings = ReturnType<typeof resolve>;
const { max, min, hypot, round } = Math;

export function animalPortrait(s: Settings) {
  return (
    !s.scene &&
    s.subject === 'animal' &&
    (s.instrument === 'colored pencil' || s.instrument === 'ballpoint') &&
    (s.style === 'realistic' || s.style === 'fine hatching')
  );
}

// Preserve the chosen focus. A central cut can enter the subject at a dark
// eye or the edge of a saturated toy. Check it against the independent
// foreground estimate, whose two reading directions must agree.
export function furFrame(
  data: Uint8ClampedArray,
  W: number,
  H: number,
  s: Settings,
  focus: Region | null,
  initial: Region | null,
): Region | null {
  // The separate human bust heuristic can cut across an eye or ear.
  if (focus?.bust) focus = null;
  if (
    !initial ||
    min(W, H) < 80 ||
    (s.cx ?? 0.5) !== 0.5 ||
    (s.cy ?? 0.5) !== 0.5 ||
    (s.reach ?? 1) !== 1
  )
    return focus;
  const preferred = s.autoFrame && focus;
  if (preferred && !disputedSides(data, W, H, preferred)) return preferred;
  const fallback = s.autoFrame
    ? null
    : initial.box[2] - initial.box[0] < 0.58
      ? broadCenter(initial)
      : focus;
  const matte = separate(data, W, H);
  if (!matte || matte.contrast < 0.53 || matte.coverage < 0.12 || matte.coverage > 0.76)
    return fallback;
  const { mask, w, h } = matte;
  const interior = blur(mask, w, h, round(0.033 * min(w, h)));
  // A very narrow branch of saturated color can belong to the ground.
  // Check chroma against the nearby interior, ignoring hue on grey fur.
  const chroma = mask.map((_, i) => hypot(matte.redGreen[i], matte.greenBlue[i]));
  const weight = interior.map((t, i) => mask[i] * t * t);
  const radius = round(0.067 * min(w, h));
  const mass = blur(weight, w, h, radius);
  const average = blur(
    weight.map((v, i) => v * chroma[i]),
    w,
    h,
    radius,
  );
  const anchor = initial.box;
  const cx = 0.5 * w,
    cy = 0.5 * h,
    rx = max(0.3 * w, 0.65 * w * (anchor[2] - anchor[0])),
    ry = max(0.36 * h, 0.61 * h * (anchor[3] - anchor[1]));
  const m = new Float32Array(mask.length);
  let x0 = w,
    y0 = h,
    x1 = 0,
    y1 = 0,
    kept = 0,
    all = 0;
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i++) {
      const inside = sample(
        initial.mask,
        initial.w,
        initial.h,
        ((x + 0.5) * initial.w) / w - 0.5,
        ((y + 0.5) * initial.h) / h - 0.5,
      );
      all += inside;
      kept += inside * mask[i];
      const d = hypot((x - cx) / rx, (y - cy) / ry);
      const lower = smooth((y / h - anchor[3] + 0.085) / 0.16);
      const apron = 1 - smooth((y / h - 0.54) / 0.27) * smooth((Math.abs(x / w - 0.5) - 0.156) / 0.176);
      const trim = smooth((1.49 - d) / 0.41) * apron;
      // Both estimates may agree on a projecting muzzle near the side.
      // An ellipse or a second centered taper must never remove that core.
      // Below the original subject, ease out before reaching the ground.
      const core = inside * smooth((interior[i] - 0.13) / 0.33);
      const cut = max(mask[i], core * smooth((mask[i] - 0.02) / 0.46));
      const leak =
        smooth((chroma[i] - average[i] / max(0.012, mass[i]) - 19) / 44) *
        (1 - smooth((interior[i] - 0.43) / 0.31)) *
        (1 - inside);
      m[i] = cut * (1 - leak) * smooth((interior[i] - 0.11) / 0.36) * max(core, trim * (1 - lower));
      if (m[i] < 0.36) continue;
      x0 = min(x0, x);
      x1 = max(x1, x);
      y0 = min(y0, y);
      y1 = max(y1, y);
    }
  if (kept < 0.77 * all || x1 - x0 < 0.25 * w || y1 - y0 < 0.28 * h) return fallback;
  return {
    w,
    h,
    mask: m,
    shaped: true,
    box: [max(0, x0 - 2) / w, max(0, y0 - 2) / h, min(w, x1 + 3) / w, min(h, y1 + 3) / h],
  };
}

// A central mask can pass the contrast check while missing both sides
// of a head. Look for persistent dark lobes beyond the cut. Each must
// have a lighter outside flank. A dark wall alone gives no such evidence.
export function disputedSides(data: Uint8ClampedArray, W: number, H: number, frame: Region) {
  const { Y, w, h } = study(data, W, H);
  const [a, b, c, d] = frame.box;
  const l = round(w * a),
    r = round(w * c),
    span = r - l;
  if (span < 19) return true;
  const step = max(2, round(0.047 * span));
  const values = blur(Y, w, h, max(1, round(0.021 * span)));
  const first = round((b + 0.21 * (d - b)) * h),
    end = round((b + 0.81 * (d - b)) * h);
  const band = (side: number) => {
    const start = side === 1 ? r : l;
    let total = 0;
    for (let y = first; y < end; y++) {
      const row = y * w;
      for (let offset = step; offset < 0.38 * span; offset++) {
        const j = start + offset * side;
        const outer = j + side * 3 * step,
          inner = j - side * 2 * step;
        if (outer < 0 || outer >= w) break;
        const dark = values[row + j];
        if (dark >= 110 || values[row + outer] < dark + 29 || values[row + inner] < dark + 19) continue;
        total++;
        break;
      }
    }
    return total / max(1, end - first);
  };
  return min(band(-1), band(1)) > 0.5;
}

// A forced portrait with little support should still be a portrait.
// Leave a broad center and a soft fade instead of cutting out holes.
export function broadCenter(initial: Region): Region {
  const { w, h } = initial;
  const mask = new Float32Array(w * h);
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i++) {
      const radius = hypot((x / w - 0.5) / 0.512, (y / h - 0.467) / 0.547);
      mask[i] = max(initial.mask[i], smooth((1.04 - radius) / 0.35));
    }
  return { mask, w, h, shaped: true, broad: true, box: [0, 0, 1, 1] };
}
