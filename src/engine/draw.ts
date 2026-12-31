import { sampleLight } from './illumination.ts';
import { softenHands } from './hand-light.ts';
import { porcelain } from './porcelain.ts';
import { emphasizePortrait } from './emphasis.ts';
import { stencilCoat } from './fur-stencil.ts';
import { planCoat, finishCoat } from './fur-finish.ts';
import { coloredPencil } from './pencils.ts';
import { impressSketch } from './pencil-paper.ts';
import { subdue } from './pattern.ts';
import { breakers } from './breakers.ts';
import { lightTones } from './light-tones.ts';
import { crosshatch } from './crossing.ts';
import { reinforce } from './contours.ts';
import { classifyInk } from './balance.ts';
import { seascape } from './coast.ts';
import { fringe } from './fringe.ts';
import { separate, quietStrokes, removeEmpty } from './background.ts';
import { inkResponse } from './nib.ts';
import { surfaceStrokes } from './surface-strokes.ts';
import { strands } from './coat.ts';
import { hatch } from './hatching.ts';
import { frameData, analyze } from './analysis.ts';
import { pen } from './strokes.ts';
import { estimate, preserve } from './expression.ts';
import { dryPen, continuous } from './pen.ts';
import { resolve, finishStrokes } from './profiles.ts';
import { refine } from './refine.ts';
import type { Options, Sketch } from './types.ts';
import { blur, clamp, smooth } from './focus.ts';
const { atan2, sin, cos, hypot, abs, min, max, round, PI } = Math;
const arr = (n: number) => new Float32Array(n);
// Packed list of cubic brush strokes. Canvas and SVG read the exact same records.
export function draw(
  data: Uint8ClampedArray,
  W: number,
  H: number,
  options: Partial<Options> = {},
  progress: (stage: string) => void = () => {},
  inspect?: (fields: {
    w: number;
    h: number;
    tone: Float32Array;
    edge: Float32Array;
    flow: Float32Array;
    mask: Float32Array;
  }) => void,
  experiment?: {
    prepare?: (raw: Float32Array) => void;
    finish?: (
      p: Float32Array,
      fields: ReturnType<typeof analyze>,
      w: number,
      h: number,
      seed: number,
    ) => Float32Array;
  },
  frame: typeof frameData = frameData,
): Sketch {
  if (W < 12 || H < 12 || data.length !== W * H * 4) throw Error('Invalid image size or pixel count.');
  const opts = { seed: 928371, ...resolve(data, W, H, options) };
  let seed = opts.seed >>> 0;
  const r = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const rnd = (a: number, b: number) => a + (b - a) * r(),
    g = () => r() + r() + r() - 1.5;
  progress('Choosing a frame');
  const f = (experiment || inspect ? frameData : frame)(data, W, H, opts);
  const { w, h, n, mask, isolated } = f;
  progress('Measuring light and stroke direction');
  experiment?.prepare?.(f.raw);
  const fields = analyze(f, opts);
  const { tone, flow, angle, edge, fine, mid, low, fade } = fields;
  for (let i = 0; i < n; i++) {
    edge[i] *= opts.profile.edge;
    if (opts.subject === 'landscape' && edge[i] < 0.035) flow[i] *= 0.24;
    if (opts.subject === 'architecture' && Math.abs(Math.sin(2 * flow[i])) < 0.19)
      flow[i] = (Math.round((flow[i] * 2) / PI) * PI) / 2;
  }
  if (opts.style === 'continuous') {
    const points = continuous(w, h, tone, edge, opts.seed);
    const margin = round((52 * opts.side) / 1376);
    const density = opts.instrument === 'graphite' ? 0.72 : opts.instrument === 'fineliner' ? 0.82 : 1;
    for (let i = 0; i < points.length; i += 11) points[i + 8] *= density;
    const art: Sketch = {
      continuous: true,
      points,
      margin,
      w: w + 2 * margin,
      h: h + 2 * margin,
      box: f.box,
      isolated: isolated || f.bust,
      subject: opts.subject,
      count: points.length / 11,
      iterations: [],
      layers: [{ name: 'Structure', end: points.length / 11 }],
    };
    if (opts.instrument === 'colored pencil') coloredPencil(art, data, W, H, f, fields, opts);
    return art;
  }
  // Use the same style and instrument as Universal on an uncertain portrait.
  const protect = opts.expression && options.subject === 'person';
  const face = protect ? estimate(data, W, H, f.box, w, h) : null;
  const pressureSettings =
    protect && !face
      ? { ...opts, subject: 'universal' as const, profile: { ...opts.profile, glint: 1 } }
      : opts;
  const brush = pen(f, fields, pressureSettings, g);
  let hatchEnd = 0,
    deepEnd = 0;
  if (opts.style === 'fine hatching')
    return complete(hatch(f, fields, pressureSettings, brush, r, g, progress));
  const { pos, stroke, curve } = brush;
  progress('Layering lines and hatching');
  // Long low-pressure bundles give the light areas a flowing structure.
  for (let j = 0; j < n / (isolated ? 208 : 3500); j++) {
    const x = r() * w,
      y = r() * h,
      i = pos(x, y),
      d = tone[i];
    if (d < 0.014 || r() > d * 2.6 + 0.23) continue;
    const a = flow[i] + g() * 0.13,
      len = (rnd(51, 171) * opts.length) / (1 + edge[i] * 12);
    const bend = g() * (isolated ? 0.12 : 0.038) * len,
      k = rnd(4, 10);
    for (let q = 0; q < k; q++) {
      const m = g() * len * 0.17,
        X = x - sin(a) * m + g() * 7,
        Y = y + cos(a) * m + g() * 7;
      const u = pos(X, Y),
        t = tone[u];
      if (!isolated && f.warm[u] > 0.3) continue;
      if (t < 0.014 || abs(fine[u] - fine[i]) > 0.19) continue;
      stroke(
        X,
        Y,
        a - (m / len) * (isolated ? 0.65 : 0.23) + g() * (isolated ? 0.11 : 0.071),
        len * rnd(0.55, 1.24),
        rnd(0.57, 2.38),
        (0.084 + 0.72 * t) * rnd(0.42, 1.2),
        r() < 0.6 ? 0 : 1,
        bend + g() * 4,
        g() * len * 0.06,
      );
    }
  }
  const layers = [{ name: 'Texture', end: brush.size / 11 }];
  // In dark regions, repeated passes rotate to build up real crossings.
  for (let layer = 0; layer < opts.profile.layers; layer++) {
    for (let j = 0; j < n / (isolated ? (layer ? 17 : 13) : layer ? 15 : 9); j++) {
      const x = r() * w,
        y = r() * h,
        i = pos(x, y),
        d = tone[i];
      if (!d || r() > (layer === 0 ? 0.1 + 1.24 * d : layer === 1 ? 1.15 * d - 0.2 : 1.55 * d - 0.64))
        continue;
      const a =
        layer === 0
          ? flow[i] + g() * 0.118
          : layer === 1
            ? -0.92 + 0.13 * sin(x * 0.008 + y * 0.017) + g() * 0.09
            : 0.61 + 0.12 * sin(y * 0.019) + g() * 0.118;
      const len =
        (rnd(25, 87) * opts.length * (layer === 0 ? 1 : 0.76) * (isolated ? 1 : 1 - 0.55 * f.warm[i])) /
        (1 + edge[i] * (isolated ? 6 : 10) + smooth((d - 0.45) * 2));
      const alpha = (0.095 + d * 0.79) * rnd(0.51, 1.2),
        width = rnd(0.68, 1.94) * (1 + d * 0.38) * (isolated ? 1 : 1 - 0.18 * f.warm[i]);
      curve(
        x,
        y,
        i,
        a,
        len,
        width,
        alpha,
        d > 0.67 && r() < 0.52 ? 2 : r() < 0.65 ? 0 : 1,
        isolated ? 0.063 : 0.024,
        isolated ? 0.094 + 0.15 * r() : 0.048 + 0.096 * r(),
      );
    }
    if (!layer) hatchEnd = brush.size / 11;
  }
  layers.push({ name: 'Shadows', end: brush.size / 11 });
  // Use the local tangent of the isolation mask for loose perimeter strokes.
  if (isolated) {
    const sm = blur(blur(mask, w, h, 14), w, h, 11);
    for (let k = 0; k < n / 7; k++) {
      const x = r() * w,
        y = r() * h,
        i = pos(x, y);
      const d = sm[i];
      if (
        d < 0.37 ||
        d > 0.87 ||
        r() < smooth((y / h - 0.2) / 0.49) * 0.62 + 0.38 * smooth((y / h - 0.47) / 0.24)
      )
        continue;
      const dx = sm[pos(x + 8, y)] - sm[pos(x - 8, y)],
        dy = sm[pos(x, y + 8)] - sm[pos(x, y - 8)];
      const a = atan2(dx, -dy) + g() * 0.35;
      const len = rnd(16, 74) * opts.length;
      stroke(
        x,
        y,
        a,
        len,
        rnd(0.56, 1.79),
        (0.041 + 0.26 * fine[i] + edge[i] * 0.31) * rnd(0.38, 1.18) * opts.ink,
        r() < 0.66 ? 0 : 1,
        len * g() * 0.12,
        len * g() * 0.065,
      );
    }
  }
  progress('Refining edges and highlights');
  // Follow the local tangent on contrast ridges, then pick out the paper highlights.
  for (let j = 0; j < n * 0.39; j++) {
    const x = r() * w,
      y = r() * h,
      i = pos(x, y),
      e = edge[i];
    if (mask[i] < 0.5 || e < 0.022 || r() > e * 2.4) continue;
    const a = angle[i] + g() * 0.12,
      l = rnd(7, 31);
    const dark = fine[i] - mid[i];
    const op = (0.13 + 1.36 * e + 0.5 * dark) * opts.ink;
    curve(x, y, i, a, l, rnd(0.6, 1.83), op * rnd(0.5, 1.1), r() < 0.6 ? 0 : 2, 0.061, 0.14);
  }
  // Estimate cumulative coverage along each Bezier. Dark ink absorbs light
  // exponentially. Regulate excess passes without making the pressure uniform.
  const load = arr(n);
  function along(j: number, plot: boolean) {
    const p = brush.points;
    const count = max(2, Math.ceil(hypot(p[j + 6] - p[j], p[j + 7] - p[j + 1]) / 2));
    let sum = 0,
      weight = 0;
    for (let k = 0; k < count; k++) {
      const t = (k + 0.5) / count,
        u = 1 - t;
      const A = u ** 3,
        B = 3 * u * u * t,
        C = 3 * t * t * u,
        D = t ** 3;
      const i = pos(
        p[j] * A + p[j + 2] * B + p[j + 4] * C + p[j + 6] * D,
        p[j + 1] * A + p[j + 3] * B + p[j + 5] * C + p[j + 7] * D,
      );
      const f = 6 * t * u;
      if (plot) load[i] += p[j + 8] * p[j + 9] * 1.63 * f;
      else {
        sum += gain[i] * f;
        weight += f;
      }
    }
    return sum / (weight || 1);
  }
  const gain = arr(n);
  for (let j = 0; j < brush.size; j += 11) along(j, true);
  const used = blur(blur(load, w, h, 2), w, h, 1);
  for (let i = 0; i < n; i++) {
    let v = fine[i],
      d = tone[i],
      contrast = (v - low[i]) * 0.42 + (v - mid[i]) * 1.25;
    const rim = isolated
      ? (1 - smooth((fade[i] - 0.52) / 0.38)) * (1 - smooth((i / n - 0.48) / 0.39))
      : 0;
    const areaInk = isolated ? 0 : f.warm[i] * smooth((v - 0.44) / 0.35) * 0.061;
    const desired = clamp(
      areaInk +
        ((isolated ? 0.053 : 0.015) +
          0.834 * d +
          (isolated ? 0.12 : 0.076) * v ** 3 +
          contrast * opts.detail * 0.67 +
          edge[i] * 0.89 +
          0.12 * rim) *
          (0.63 + 0.37 * mask[i]),
    );
    const target = -Math.log(max(0.022, 1 - desired));
    gain[i] = min(1.53, max(0.028, target / (0.073 + used[i])));
  }
  for (let j = 0; j < brush.size; j += 11) {
    brush.points[j + 9] = min(0.97, brush.points[j + 9] * along(j, false) ** 0.85);
  }
  layers.push({ name: 'Structure', end: brush.size / 11 });
  // Finer crosshatching reinforces deep values and coherent edges.
  for (let j = 0; j < n * 0.29; j++) {
    const x = r() * w,
      y = r() * h,
      i = pos(x, y),
      v = fine[i],
      t = tone[i];
    if (t < 0.24 || mask[i] < 0.8) continue;
    const deep = isolated ? smooth((t - 0.46) / 0.52) : smooth((t - 0.51) / 0.5);
    if (r() > deep * 1.12 + edge[i] * 0.52) continue;
    const a = r() < 0.6 ? -0.99 + 0.08 * sin(y * 0.012) : 0.52 + 0.16 * sin(x * 0.013);
    curve(
      x,
      y,
      i,
      a + g() * 0.08,
      rnd(11, 39),
      rnd(0.7, 1.96),
      (0.05 + deep * 0.43) * rnd(0.5, 1.14),
      r() < 0.68 ? 0 : 2,
      0.039,
      0.072,
    );
  }
  deepEnd = brush.size / 11;
  for (let j = 0; j < n / 21; j++) {
    const x = r() * w,
      y = r() * h,
      i = pos(x, y);
    if (mask[i] < 0.52) continue;
    const light = low[i] - fine[i],
      peak = mid[i] - fine[i];
    if (light < 0.027 && peak < 0.016) continue;
    curve(
      x,
      y,
      i,
      flow[i] + g() * 0.14,
      (rnd(11, 56) * opts.length) / (1 + edge[i] * 8),
      rnd(0.52, 1.63),
      clamp(0.065 + light * 1.8 + peak * 2.3) * rnd(0.32, 1.05),
      3,
      0.1,
      0.12,
    );
    if (peak > 0.084 && light > 0.15)
      stroke(x, y, r() * PI, rnd(1.6, 5), rnd(0.8, 2.2), clamp((peak + 0.04) * 4), 3, 0, 0);
  }
  // Long accents on coherent ridges carry more pressure than the underdrawing.
  for (let j = 0; j < n / 94; j++) {
    const x = r() * w,
      y = r() * h,
      i = pos(x, y),
      sh = tone[i];
    if (mask[i] < 0.66 || sh < 0.055 || sh > 0.71 || r() > edge[i] * 3.7 + 0.31) continue;
    const len =
      (rnd(36, 141) * opts.length * (isolated ? 1 : 1 - 0.65 * f.warm[i])) / (1 + edge[i] * 6);
    const emphasis = clamp((fine[i] - mid[i]) * 9 + 0.29);
    const opacity = clamp(0.06 + emphasis * 0.78) * rnd(0.46, 1.03) * opts.ink;
    curve(x, y, i, flow[i] + g() * 0.13, len, rnd(0.86, 2.6), opacity, 0, 0.071, 0.117);
  }
  // Preserve catchlights and narrow light streaks surrounded by dark ink.
  for (let y = 2; y < h - 2; y++)
    for (let x = 2; x < w - 2; x++) {
      const i = y * w + x;
      if (mask[i] < 0.86 || low[i] < 0.5 || mid[i] - fine[i] < 0.078) continue;
      const flash = smooth((mid[i] - fine[i] - 0.057) / 0.19);
      if (r() < 0.08 + flash * 0.23)
        stroke(x, y, angle[i], rnd(2, 7), rnd(0.88, 2.55), 0.36 + 0.62 * flash, 3, 0.18, 0);
    }
  // Find narrow ridges by sampling both sides of the normal.
  // Trace the observed line without adding facial landmarks.
  if (!isolated)
    for (let y = 4; y < h - 4; y += 2)
      for (let x = 4; x < w - 4; x += 2) {
        const i = x + y * w;
        if (mask[i] < 0.7 || edge[i] < 0.018) continue;
        const a = angle[i],
          dx = sin(a) * 3,
          dy = cos(a) * 3;
        const l = fine[pos(x - dx, y + dy)],
          b = fine[pos(x + dx, y - dy)];
        const ridge = min(fine[i] - l, fine[i] - b),
          flash = min(l - fine[i], b - fine[i]);
        const v = max(ridge, flash);
        if (v < 0.027 || r() > clamp(v * 4.8)) continue;
        const o = clamp((0.15 + v * 2.7) * opts.ink * opts.detail);
        curve(
          x,
          y,
          i,
          a + g() * 0.061,
          rnd(4, 16),
          rnd(0.78, 1.82),
          o,
          ridge > flash ? 2 : 3,
          0.02,
          0.08,
        );
      }
  layers.push({ name: 'Finish', end: brush.size / 11 });
  return complete(layers);
  function complete(layers: Sketch['layers']): Sketch {
    inspect?.({ w, h, tone, edge, flow, mask });
    const margin = round(((isolated ? 106 : f.bust ? 72 : 52) * opts.side) / 1376);
    let result: Float32Array = brush.points.slice(0, brush.size);
    let size = result.length;
    if (experiment?.finish) {
      result = experiment.finish(result, fields, w, h, opts.seed);
      size = result.length;
      layers[layers.length - 1].end = size / 11;
    }
    const textured = opts.style === 'realistic' || opts.style === 'fine hatching';
    const adapt = textured && opts.adaptive && opts.surfaceLines;
    const coat =
      textured && opts.coat && (options.subject === 'animal' || options.subject === 'person');
    const pattern =
      face ??
      (!protect && opts.subject === 'person' && (adapt || coat)
        ? estimate(data, W, H, f.box, w, h)
        : null);
    // Do not reshape a portrait if the facial features cannot be protected.
    const materialUse =
      adapt && (opts.subject !== 'person' || pattern)
        ? surfaceStrokes(result, f, fields, { data, width: W, height: H }, opts.subject, pattern)
        : undefined;
    let matte = null;
    if (opts.quiet && opts.scene && options.subject === 'animal') {
      progress('Separating the background');
      matte = separate(data, W, H, opts);
    }
    let paleEdges = false;
    const underlying = result;
    if ((coat || (matte && textured && opts.fringe)) && (!protect || face)) {
      progress('Following fur and hair');
      const { guards, strays } = coat
        ? strands(f, fields, opts, pattern)
        : { guards: [] as number[], strays: [] as number[] };
      if (matte && opts.fringe) {
        const tips = fringe(f, fields, matte, opts);
        paleEdges = tips.length > 0;
        for (const entry of tips) strays.push(entry);
      }
      if (guards.length || strays.length) {
        result = new Float32Array(size + guards.length + strays.length);
        result.set(underlying);
        for (const [name, marks] of [
          ['Strands', guards],
          ['Flyaways', strays],
        ] as const) {
          if (!marks.length) continue;
          result.set(marks, size);
          size += marks.length;
          layers.push({ name, end: size / 11 });
        }
      }
    }
    const original = face ? new Float32Array(result.length / 11) : undefined;
    const materialConfidence = finishStrokes(result, w, h, fields, f.warm, pressureSettings, original);
    const iterations = opts.iterations
      ? refine(result.subarray(0, underlying.length), w, h, tone, edge, opts.iterations, progress)
      : [];
    if (face && original) preserve(result, original, face, w, h, edge, fine, mid);
    let sketch: Sketch = {
      protectedFace: protect ? face : undefined,
      expressionConfidence: face?.confidence,
      subject: opts.subject,
      iterations,
      materialConfidence,
      materialUse,
      layers,
      w: w + 2 * margin,
      h: h + 2 * margin,
      margin,
      box: f.box,
      isolated: isolated || f.bust,
      count: size / 11,
      points: result,
    };
    if (textured && opts.coast && opts.scene && options.subject === 'landscape') {
      progress('Following the horizon');
      sketch.seascape = seascape(data, W, H, f, fields, sketch);
    }
    if (textured && opts.contours && (!protect || face)) {
      progress('Tracing connected edges');
      reinforce(sketch, f, fields, opts);
    }
    sketch.toneMix = classifyInk(
      sketch,
      fields,
      opts.style === 'fine hatching' ? undefined : { hatchEnd, deepEnd },
    );
    if (textured && opts.crossing && (!protect || face)) {
      progress('Turning crosshatching');
      sketch.crossings = crosshatch(sketch, f, fields, opts.crossing, opts.style === 'fine hatching');
    }
    if (
      textured &&
      opts.scene &&
      opts.pattern &&
      (options.subject === 'vehicle' ||
        options.subject === 'objects' ||
        options.subject === 'architecture')
    ) {
      progress('Checking repeating surfaces');
      subdue(data, W, H, sketch, opts);
    }
    if (textured && opts.breakers && opts.scene && options.subject === 'landscape') {
      progress('Following breaking waves');
      const changed = breakers(data, W, H, sketch);
      if (changed) sketch.breakers = changed;
    }
    // Append after all changes to the original passes. This also keeps the
    // random sequence of the dry pen identical through the last old stroke.
    if (textured && opts.lightTones && opts.subject === 'person' && !protect) {
      const marks = lightTones(data, W, H, f, fields, opts);
      if (marks.length) {
        const points = new Float32Array(sketch.points.length + marks.length);
        points.set(sketch.points);
        points.set(marks, sketch.points.length);
        finishStrokes(points.subarray(sketch.points.length), w, h, fields, f.warm, pressureSettings);
        const count = points.length / 11;
        const weights = new Float32Array(count);
        weights.set(sketch.toneMix);
        weights.fill(1, sketch.count);
        sketch = {
          ...sketch,
          points,
          count,
          toneMix: weights,
          layers: [...sketch.layers, { name: 'Midtones', end: count }],
        };
      }
    }
    if (f.stencil) stencilCoat(sketch, f, fields, pressureSettings);
    else if (opts.instrument === 'ballpoint') {
      const model = planCoat(f, fields, pressureSettings);
      if (model) finishCoat(sketch, f, fields, pressureSettings, model);
    }
    if (opts.instrument === 'colored pencil') {
      progress('Layering colored pencils');
      coloredPencil(sketch, data, W, H, f, fields, pressureSettings);
    } else if (opts.instrument === 'dry ballpoint') sketch = dryPen(sketch, opts.seed);
    else if (opts.natural && opts.style !== 'stipple') {
      sketch.nib = opts.instrument;
      inkResponse(sketch.points, opts.instrument);
    }
    if (matte && opts.quiet) {
      quietStrokes(sketch.points, w, h, matte, opts.quiet);
      if (paleEdges) sketch.paleEdges = true;
      sketch.foreground = matte.coverage;
      if (opts.quiet === 1) removeEmpty(sketch);
    }
    if (
      textured &&
      opts.scene &&
      options.subject === 'person' &&
      (opts.instrument === 'ballpoint' || opts.instrument === 'colored pencil') &&
      opts.emphasis &&
      (!protect || face)
    ) {
      progress('Balancing portrait edges');
      const focus =
        (opts.cx ?? 0.5) !== 0.5 || (opts.cy ?? 0.5) !== 0.5 || (opts.reach ?? 1) !== 1
          ? { x: (opts.cx ?? 0.5) * w, y: (opts.cy ?? 0.5) * h, reach: opts.reach }
          : undefined;
      const stats = emphasizePortrait(sketch, f, fields, {
        amount: opts.emphasis,
        face: pattern ?? estimate(data, W, H, f.box, w, h),
        matte: separate(data, W, H, { cx: opts.cx, cy: opts.cy, reach: opts.reach }),
        focus,
      });
      sketch.emphasized = stats.faded;
    }
    if (
      textured &&
      opts.scene &&
      !protect &&
      opts.instrument === 'ballpoint' &&
      (opts.form === 'hands' || opts.form === 'vessels')
    ) {
      progress('Reading light across the surface');
      const exposure = sampleLight(data, W, H, f.box);
      if (opts.form === 'hands') {
        const measure = softenHands(
          sketch,
          f,
          fields,
          exposure,
          pattern ?? estimate(data, W, H, f.box, w, h),
        );
        sketch.formPass = { kind: 'hands', adjusted: measure.adjusted, relocated: 0 };
      } else {
        const measure = porcelain(sketch, exposure, opts.seed, 1, opts.ink, opts.length);
        sketch.formPass = {
          kind: 'vessels',
          adjusted: measure.adjusted,
          relocated: measure.edges + measure.strokes,
        };
      }
    }
    if (
      textured &&
      !protect &&
      (opts.pencilSurface === 'open' || opts.pencilSurface === 'polished') &&
      (sketch.nib === 'colored pencil' || sketch.nib === 'graphite')
    ) {
      progress('Working the paper grain');
      impressSketch(sketch, opts.pencilSurface, opts.seed, 245, { data, w: W, h: H });
    }
    return sketch;
  }
}
