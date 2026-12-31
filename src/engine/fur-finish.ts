import { shadowRelief } from './fur-relief.ts';
import { animalPortrait } from './fur-frame.ts';
import { coatFlow, type CoatFlow, type CoatLight, type CoatFrame } from './fur-direction.ts';
import { catchlights, paleThreads } from './fur-features.ts';
import { accents } from './edge-role.ts';
import { crests } from './fur-peaks.ts';
import { shadows } from './fur-shadow.ts';
import { locks, type FurPencils } from './fur-locks.ts';
import { clamp, smooth } from './focus.ts';
import type { Sketch } from './types.ts';
import type { resolve } from './profiles.ts';

type Settings = ReturnType<typeof resolve> & { seed: number };
export function planCoat(f: CoatFrame, fields: CoatLight, opts: Settings) {
  if (!animalPortrait(opts) || !f.isolated) return;
  const model = coatFlow(f, fields);
  return model.groups ? model : undefined;
}

export function finishCoat(
  art: Sketch,
  f: CoatFrame,
  fields: CoatLight,
  opts: Settings,
  model: CoatFlow,
  colors?: FurPencils,
) {
  const { s } = model;
  if (!colors) {
    const p = art.points;
    for (let i = 0; i < p.length; i += 11) {
      if (p[i + 10] === 3) continue;
      const x = (p[i] + p[i + 6]) * 0.5,
        y = (p[i + 1] + p[i + 7]) * 0.5;
      const j =
        Math.min(f.w - 1, Math.max(0, Math.round(x))) +
        f.w * Math.min(f.h - 1, Math.max(0, Math.round(y)));
      const fade = model.finish(x, y, fields.fade[j]);
      const mass = model.groups?.guide(fields.low[j], fields.mid[j]) ?? fields.mid[j];
      const shift = mass - fields.mid[j];
      // The isolated pass already adds crossing strokes. Leave a lighter side
      // to a deep crease. Repeated ink there can otherwise fill a nostril.
      const relief = fields.fine[j] - fields.low[j] + (fields.fine[j] - fields.mid[j]) * 1.24;
      const darkSide = smooth((relief + 0.12) / 0.28);
      const broad = smooth((fields.mid[j] - 0.42) / 0.34);
      const pressure = f.stencil ? 0.995 : 0.695 + 0.19 * darkSide - 0.22 * broad * (1 - darkSide);
      p[i + 9] = clamp(p[i + 9] * (0.081 + 0.919 * fade) * (pressure + shift));
    }
  }
  // A wide fallback mask can include background. Add measured local strokes
  // only. Sweeping fur along its geometric boundary would draw a false halo.
  const bundles = f.broad ? new Float32Array() : locks(f, fields, model, opts, colors);
  const peaks = f.broad
    ? new Float32Array()
    : crests(f, fields, model.peaks, opts.ink, opts.seed, colors);
  const shape = shadows(f, fields, model, opts.ink, opts.seed, colors);
  if (!colors) {
    for (let i = 9; i < shape.length; i += 11) shape[i] *= 0.39;
  }
  const edge = opts.contours
    ? new Float32Array()
    : accents(f, fields, s, opts.ink, !!colors, model.border);
  const relief = shadowRelief(f, fields, s, opts.seed, !!colors);
  const threads = paleThreads(f, s);
  const glints = catchlights(f, fields, s);
  const points = new Float32Array(
    art.points.length +
      bundles.length +
      peaks.length +
      shape.length +
      edge.length +
      relief.length +
      threads.length +
      glints.length,
  );
  points.set(art.points);
  let end = art.points.length;
  const extra = points.length / 11;
  if (art.toneMix) {
    const weights = new Float32Array(extra);
    weights.set(art.toneMix);
    weights.fill(1, art.count, art.count + (bundles.length + peaks.length) / 11);
    art.toneMix = weights;
  }
  for (const [name, strokes] of [
    ['Coat', [bundles, peaks]],
    ['Accents', [shape, edge, relief, threads, glints]],
  ] as const) {
    const start = end;
    for (const p of strokes) {
      points.set(p, end);
      end += p.length;
    }
    if (end > start) art.layers.push({ name, end: end / 11 });
  }
  art.points = points;
  art.count = extra;
}
