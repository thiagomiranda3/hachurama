import { clamp, smooth } from './focus.ts';
import { fibers, paperFit, remaining, bearing } from './fibers.ts';
import type { Sketch } from './types.ts';

export type PencilSurface = 'open' | 'polished';
export interface Impression {
  mode: PencilSurface;
  mm: number;
  margin: number;
  seed: number;
  adjusted: number;
  compressed: number;
  fraction: number;
}
const { max, min, round, sqrt, hypot, ceil } = Math;

type Photograph = { data: Uint8ClampedArray; w: number; h: number };
// Strongly colored shadows are particularly sensitive to excess lift.
// Sample the actual crop. No inference about the subject is needed.
function preserveDepth(art: Sketch, source?: Photograph) {
  if (!source || art.nib !== 'colored pencil') return null;
  const { w, h, data } = source;
  const [l, t, r, b] = art.box;
  const ax = ((r - l) * w) / (art.w - 2 * art.margin);
  const ay = ((b - t) * h) / (art.h - 2 * art.margin);
  return (x: number, y: number) => {
    const k = min(w - 1, max(0, Math.floor(x * ax + l * w)));
    const j = min(h - 1, max(0, Math.floor(y * ay + t * h)));
    const i = (k + j * w) * 4;
    const R = data[i] / 255,
      G = data[i + 1] / 255,
      B = data[i + 2] / 255;
    const level = 0.28 * R + 0.58 * G + 0.14 * B;
    const span = max(R, G, B) - min(R, G, B);
    return max(
      smooth((0.31 - level) / 0.24) * 0.76,
      smooth((span - 0.11) / 0.39) * smooth((0.78 - level) / 0.37),
    );
  };
}
// Integrate pressure and contact area on a bounded grid. Baking changes
// into the original vector marks makes partial replay and layer export
// independent of which layers have been selected for display.
export function impressSketch(
  art: Sketch,
  mode: PencilSurface,
  seed: number,
  scaleMM = 245,
  source?: Photograph,
) {
  if ((art.nib !== 'colored pencil' && art.nib !== 'graphite') || art.continuous) return;
  const highest = max(art.w, art.h),
    mm = scaleMM / highest;
  const pitch = max(1.33, highest / 804),
    density = 1 / pitch;
  const w = ceil(art.w * density) + 1,
    h = ceil(art.h * density) + 1;
  const load = new Float32Array(w * h);
  const grain = fibers(seed ^ 0xd927, 0.04);
  const fit = paperFit(mode === 'open' ? 'kraft' : 'printing');
  const p = art.points;
  const polished = mode === 'polished';
  const color = art.nib === 'colored pencil';
  const protect = preserveDepth(art, source);
  let adjusted = 0,
    compressed = 0,
    visits = 0,
    consumed = 0,
    uptake = 0,
    ideal = 0;
  // Read contact before writing the footprint. A stroke cannot polish
  // away its own starting pressure, even if two samples fall on one cell.
  const spots = new Int32Array(18);
  const margin = art.margin;
  let first = 0;
  for (const layer of art.layers) {
    const base = layer.name === 'Base' || layer.name === 'Color' || layer.name === 'Glaze';
    const detail = layer.name === 'Finish' || layer.name === 'Structure' || layer.name === 'Edges';
    for (let index = first; index < layer.end; index++) {
      const i = index * 11;
      const alpha = p[i + 9];
      if (!(alpha > 0) || p[i + 10] === 3) continue;
      const x = p[i],
        y = p[i + 1],
        u = p[i + 6],
        v = p[i + 7];
      const length = hypot(u - x, v - y);
      const width = p[i + 8];
      const force = clamp(sqrt(alpha * (base ? 1.75 : 2.03)) + 0.09);
      const heavy = smooth((force - 0.46) / 0.46);
      const n = min(spots.length, max(2, ceil(length * density * 0.68)));
      const dx = p[i + 2],
        dy = p[i + 3],
        ex = p[i + 4],
        ey = p[i + 5];
      let work = 0;
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n,
          s = 1 - t;
        const j = min(
          w - 1,
          max(
            0,
            round(
              (x * s ** 3 + 3 * dx * t * s * s + 3 * ex * s * t * t + u * t ** 3 + margin) * density,
            ),
          ),
        );
        const l = min(
          h - 1,
          max(
            0,
            round(
              (y * s ** 3 + 3 * dy * t * s * s + 3 * ey * s * t * t + v * t ** 3 + margin) * density,
            ),
          ),
        );
        const a = j + l * w;
        work += load[a];
        spots[k] = a;
      }
      const dose = work / n;
      const free = remaining(fit, dose);
      const full = 1 - free;
      // The projected area, rather than the number of samples, controls
      // local compression. A broad side pass works the surface faster.
      const area = min(2.2, ((length + 0.3 * width) * width * 0.76) / (pitch * pitch * n));
      const pressure = (force / 0.83) ** 1.61;
      const amount = area * pressure * (polished ? 1.1 + heavy * 1.94 : 0.57);
      for (let k = 0; k < n; k++) load[spots[k]] += amount;
      const X = (x + u + 3 * (dx + ex)) * 0.125,
        Y = (y + v + 3 * (dy + ey)) * 0.125;
      const z = grain((X + margin) * mm, (Y + margin) * mm);
      const seat = bearing(z, force, full, 0);
      const hold = detail ? 0.39 : 1;
      const loss = full * hold;
      const compaction = polished ? heavy * (0.21 + 0.79 * full) * hold : 0;
      const tooth = (seat - smooth((force - 0.23) / 0.62)) * (1 - 0.82 * full);
      // Expose discontinuities where the contact is light. On a worked
      // patch the remaining reservoir still accepts some later pigment.
      const spread = polished ? 0.056 * compaction : -0.087 * (1 - heavy) * hold;
      const flow = polished
        ? 0.036 * tooth -
          (color ? 0.605 : 0.84) * loss * (1 - 0.21 * heavy) -
          0.064 * (1 - heavy) * hold
        : 0.235 * tooth * hold - 0.103 * loss - 0.04 * (1 - heavy) * hold;
      const keep = protect?.(X, Y) ?? 0;
      const ratio = 1 + flow * (1 - 0.82 * keep) + (polished ? -0.016 : 0.113) * keep;
      p[i + 8] = width * (1 + spread);
      p[i + 9] = clamp(alpha * ratio);
      if (p[i + 8] !== width || p[i + 9] !== alpha) adjusted++;
      if (full > 0.32) compressed++;
      consumed += full;
      visits++;
      ideal += alpha * width * length;
      uptake += p[i + 9] * p[i + 8] * length;
    }
    first = layer.end;
  }
  art.impression = {
    mode,
    mm,
    margin,
    seed,
    adjusted,
    compressed,
    fraction: consumed / max(1, visits),
  };
  return {
    ...art.impression,
    visits,
    areaRatio: uptake / max(1e-9, ideal),
    bytes: load.byteLength + spots.byteLength,
  };
}
