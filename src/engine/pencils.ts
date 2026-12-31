import { recolor } from './recolor.ts';
import { planCoat, finishCoat } from './fur-finish.ts';
import { type CoatFlow } from './fur-direction.ts';
import { accents } from './pencil-accents.ts';
import { tensor, type frameData, type analyze } from './analysis.ts';
import type { resolve } from './profiles.ts';
import type { Sketch } from './types.ts';
import { clamp, smooth } from './focus.ts';
import { pencilMixer } from './pencil-mix.ts';

const { floor, abs, min, max, sin, cos, round, ceil, exp } = Math;
type Frame = ReturnType<typeof frameData>;
type Fields = ReturnType<typeof analyze>;
type Settings = ReturnType<typeof resolve> & { seed: number };

// Let broad passes borrow hue from nearby similar tones, as when
// shading a cheek or a petal with one pencil. Keep the sharp samples
// for deciding where the tip has to stop.
function spread(samples: Uint8ClampedArray, w: number, h: number) {
  const flat = new Uint8ClampedArray(samples.length);
  const step = max(1, round(max(w, h) / 151));
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i += 3) {
      const r = samples[i],
        g = samples[i + 1],
        b = samples[i + 2];
      let U = 0,
        V = 0,
        T = 0,
        A = 0;
      for (let v = -2; v <= 2; v++)
        for (let u = -2; u <= 2; u++) {
          const xx = x + step * u,
            yy = y + step * v;
          if (xx < 0 || xx >= w || yy < 0 || yy >= h) continue;
          const j = 3 * (xx + w * yy),
            R = samples[j] - r,
            G = samples[j + 1] - g,
            B = samples[j + 2] - b;
          const l = 0.31 * R + 0.58 * G + 0.11 * B;
          const m = max(0, 1 - (l * l + 0.25 * (R - G) ** 2 + 0.25 * (B - G) ** 2) / 6050);
          const weight = (m * m) / (1 + 0.21 * (u * u + v * v));
          U += weight * (R - G);
          V += weight * (B - G);
          T += weight * G;
          A += weight;
        }
      const rel = (0.28 * T) / A;
      flat[i] = r + rel + (0.71 * U) / A;
      flat[i + 1] = g + rel;
      flat[i + 2] = b + rel + (0.71 * V) / A;
    }
  return flat;
}

// Sample at the same crop and pixel centers as the value drawing. Retain
// a small working grid for many edge queries. It never leaves this pass.
function swatches(data: Uint8ClampedArray, W: number, H: number, { w, h, box }: Frame) {
  const [x0, y0, x1, y1] = box;
  const nx = ceil(w / 2),
    ny = ceil(h / 2),
    samples = new Uint8ClampedArray(nx * ny * 3);
  for (let y = 0, k = 0; y < ny; y++) {
    const sy = min(H - 1.001, max(0, H * (y0 + ((y + 0.5) * (y1 - y0)) / ny) - 0.5)),
      j = floor(sy),
      b = sy - j;
    for (let x = 0; x < nx; x++) {
      const sx = min(W - 1.001, max(0, W * (x0 + ((x + 0.5) * (x1 - x0)) / nx) - 0.5)),
        i = floor(sx),
        a = sx - i;
      const u = 4 * (j * W + i),
        v = u + W * 4;
      for (let c = 0; c < 3; c++)
        samples[k++] =
          (data[u + c] * (1 - a) + data[u + c + 4] * a) * (1 - b) +
          (data[v + c] * (1 - a) + data[v + c + 4] * a) * b;
    }
  }
  const at = (x: number, y: number) =>
    3 *
    (min(ny - 1, max(0, floor(((y + 0.5) * ny) / h))) * nx +
      min(nx - 1, max(0, floor(((x + 0.5) * nx) / w))));
  const mix = pencilMixer();
  const flat = spread(samples, nx, ny);
  return {
    at,
    samples,
    light: (k: number) => (0.31 * samples[k] + 0.58 * samples[k + 1] + 0.11 * samples[k + 2]) / 255,
    pigment: (k: number) => mix(flat[k], flat[k + 1], flat[k + 2]),
    change: (a: number, b: number) =>
      max(
        abs(samples[a] - samples[b]),
        abs(samples[a + 1] - samples[b + 1]),
        abs(samples[a + 2] - samples[b + 2]),
      ),
  };
}

// A broad gesture anchors the first pass. Only tighten a turn if the
// gradients around the stroke agree. This avoids tracing every pore.
function movement(f: Frame, fields: Fields) {
  const step = 5,
    w = ceil(f.w / step),
    h = ceil(f.h / step),
    values = new Float32Array(w * h);
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++) values[i++] = fields.mid[step * (x + f.w * y)];
  const { X, Y } = tensor(values, w, h, 1, 5);
  return (x: number, y: number, i: number, level: number) => {
    const k = floor(x / step) + w * floor(y / step);
    const a = -0.79 + 0.21 * sin(0.007 * x + 0.004 * y) + 0.141 * cos(0.018 * y);
    const strength = smooth((fields.edge[i] - 0.014) * 4.8);
    const local = 0.057 + (level === 0 ? 0.32 : level === 1 ? 0.82 : 0.52) * strength;
    const rest = (level === 0 ? 1.23 : level === 1 ? 0.31 : 0.78) * (1 - 0.77 * strength);
    return (
      0.5 *
      Math.atan2(
        Y[k] + sin(2 * a) * rest + local * sin(2 * fields.flow[i]),
        X[k] + cos(2 * a) * rest + local * cos(2 * fields.flow[i]),
      )
    );
  };
}

// Explicit passes, from an oblique light ground to a sharper glaze.
// Last two numbers are the start and share of optical depth in each pass.
const passes = [
  ['Base', 5.1, 68, 2.13, 0.32, 0, 0.39],
  ['Color', 4.35, 55, 1.76, 0, 0.39, 0.37],
  ['Glaze', 4.5, 41, 1.32, -0.36, 0.76, 0.24],
] as const;
function layers(
  f: Frame,
  fields: Fields,
  opts: Settings,
  colors: ReturnType<typeof swatches>,
  flowMap?: CoatFlow,
) {
  const { w, h, mask } = f,
    { edge, flow } = fields;
  const { at, change, pigment } = colors;
  const gesture = movement(f, fields);
  const sketch = opts.style === 'sketch';
  const scale = opts.side / 1376,
    pitch = Math.sqrt(scale);
  let seed = (opts.seed ^ 0x84cb1eb7) >>> 0;
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const size = passes.reduce(
    (n, [, step]) => n + ceil(w / (step * pitch)) * ceil(h / (step * pitch)),
    0,
  );
  const points = new Float32Array(size * 11);
  const result: Sketch['layers'] = [];
  let pos = 0;
  for (const [name, step, reach, width, tilt, start, share] of passes) {
    const spacing = step * pitch;
    const pressure = opts.ink * (sketch ? 0.37 : 1);
    const nominal = reach * pitch * min(1.45, max(0.5, opts.length));
    for (let row = 0; row < ceil(h / spacing); row++)
      for (let col = 0; col < ceil(w / spacing); col++) {
        const x = (col + random()) * spacing,
          y = (row + random()) * spacing;
        if (x >= w - 1 || y >= h - 1) continue;
        const i = round(x) + w * round(y);
        if (mask[i] < 0.025) continue;
        const k = at(x, y),
          blend = pigment(k);
        const amount = blend.base + blend.coat;
        if (amount < 0.029) continue;
        const border =
          f.isolated || f.bust ? 1 : 0.03 + 0.97 * smooth(min(x, w - x, y, h - y) / (0.07 * min(w, h)));
        const key = flowMap?.index(x, y) ?? 0;
        const rim = flowMap
          ? Math.max(flowMap.finish(x, y, fields.fade[i]), flowMap.crest[key] * 0.75)
          : 1;
        const major = flowMap ? smooth((flowMap.radius[key] - 0.15) / 0.37) : 0;
        const factor = flowMap
          ? rim * (1.01 - 0.159 * major - 0.15 * smooth((fields.mid[i] - 0.56) / 0.32))
          : 1;
        const aimTone = flowMap?.groups?.guide(fields.low[i], fields.mid[i]) ?? fields.mid[i];
        const group = 1 + 1.3 * (aimTone - fields.mid[i]);
        const coverage = amount * share * pressure * border * mask[i] * 1.035 * factor * group;
        const pencil = amount * (start + share * random()) < blend.base ? blend.first : blend.second;
        const turn =
          tilt *
          (1 - 0.81 * smooth(edge[i] * 5)) *
          (1 + 0.32 * sin(0.018 * x + 0.01 * y) + 0.12 * cos(0.009 * x - 0.018 * y));
        const aim =
          flowMap && fields.mid[i] < 0.7 && edge[i] < 0.117
            ? flowMap.at(x, y)
            : gesture(x, y, i, result.length);
        const a = aim + turn + 0.16 * (random() + random() - 1);
        const u = cos(a),
          v = sin(a);
        const length = nominal * (0.48 + 1.02 * random());
        const distance = (side: number) => {
          const steps = ceil(length / 5);
          for (let q = 1; q <= steps; q++) {
            const d = (side * length * q) / (2 * steps),
              xx = x + u * d,
              yy = y + v * d;
            if (xx < 0 || xx > w - 1 || yy < 0 || yy > h - 1) return (q - 1) / (steps * 2);
            if (change(k, at(xx, yy)) > 49 || mask[round(xx) + w * round(yy)] < 0.11)
              return (q - 0.67) / (steps * 2);
          }
          return 0.5;
        };
        const from = length * distance(-1),
          to = length * distance(1),
          len = from + to;
        if (len < 1.1) continue;
        const bend = (random() - 0.5) * len * 0.064;
        const widthHere = width * pitch;
        const area = widthHere * (0.64 * len + 0.36 * nominal) * 0.78;
        const alpha = clamp(
          (1 - exp((-coverage * spacing * spacing) / area)) * (0.74 + 0.52 * random()),
        );
        if (alpha < 0.009) continue;
        const X = x - from * u,
          Y = y - from * v;
        points[pos++] = X;
        points[pos++] = Y;
        points[pos++] = X + u * len * 0.32 - v * bend;
        points[pos++] = Y + v * len * 0.32 + u * bend;
        points[pos++] = X + u * len * 0.67 - v * bend * 0.48;
        points[pos++] = Y + v * len * 0.67 + u * bend * 0.48;
        points[pos++] = x + to * u;
        points[pos++] = y + to * v;
        points[pos++] = widthHere * (0.78 + 0.44 * random());
        points[pos++] = alpha;
        points[pos++] = pencil;
      }
    result.push({ name, end: pos / 11 });
  }
  if (!sketch) {
    const folds = accents(
      w,
      h,
      mask,
      fields.angle,
      colors.samples,
      at,
      (k) => pigment(k).line,
      opts.ink * opts.detail,
      pitch,
      random,
    );
    if (flowMap)
      for (let j = 0; j < folds.length; j += 11) {
        const x = folds[j],
          y = folds[j + 1];
        const i = max(0, min(w - 1, round(x))) + w * max(0, min(h - 1, round(y)));
        folds[j + 9] *= flowMap.finish(x, y, fields.fade[i]);
      }
    if (folds.length) {
      const all = new Float32Array(pos + folds.length);
      all.set(points.subarray(0, pos));
      all.set(folds, pos);
      result[result.length - 1].end = all.length / 11;
      return { layers: result, points: all, count: all.length / 11 };
    }
  }
  return { layers: result, points: points.subarray(0, pos), count: pos / 11 };
}

export function coloredPencil(
  art: Sketch,
  data: Uint8ClampedArray,
  W: number,
  H: number,
  f: Frame,
  fields: Fields,
  opts: Settings,
) {
  const colors = swatches(data, W, H, f);
  const model = planCoat(f, fields, opts);
  if (model) {
    const native = colors.pigment,
      mix = pencilMixer(),
      v = colors.samples;
    colors.pigment = (k: number) => {
      const base = colors.light(k) * 255;
      const c = max(v[k], v[k + 1], v[k + 2]) - min(v[k], v[k + 1], v[k + 2]);
      const strength = 0.275 * smooth((base - 67) / 63) * (1 - smooth((c - 48) / 70));
      if (strength < 0.04) return native(k);
      return mix(
        base * strength + v[k] * (1 - strength),
        base * strength + v[k + 1] * (1 - strength),
        base * strength + v[k + 2] * (1 - strength),
      );
    };
  }
  const detail = art.points;
  const lines =
    art.continuous ||
    opts.style === 'stipple' ||
    opts.style === 'technical' ||
    opts.style === 'minimal';
  art.nib = 'colored pencil';
  for (let i = 0; i < detail.length; i += 11) {
    const x = (detail[i] + detail[i + 6]) * 0.5,
      y = (detail[i + 1] + detail[i + 7]) * 0.5;
    const j = min(f.w - 1, max(0, round(x))) + f.w * min(f.h - 1, max(0, round(y)));
    if (detail[i + 10] === 3) {
      const brightness = colors.light(colors.at(x, y));
      const glint = smooth((brightness - 0.703) * 4.1);
      detail[i + 9] *= model
        ? 0.22 + 0.29 * glint
        : 0.044 + 0.094 * (1 - fields.fine[j]) + 0.31 * glint;
      continue;
    }
    const color = colors.pigment(colors.at(x, y));
    const ridge = smooth(fields.edge[j] * 4 + max(0, fields.fine[j] - fields.mid[j]) * 8);
    const dark = smooth((fields.fine[j] - 0.59) * 3.3);
    const colorPass =
      abs(sin(i * 6.127 + 124.94 * x + 14.93 * y)) < 0.55 * (1 - 0.66 * ridge) * (1 - 0.51 * dark);
    detail[i + 10] = lines
      ? dark < 0.56
        ? color.dominant
        : color.line
      : colorPass
        ? color.dominant
        : color.line;
    detail[i + 8] *= lines ? 1 : 0.95;
    if (!lines) detail[i + 9] = clamp(detail[i + 9] * (0.34 + 0.33 * ridge + 0.245 * dark));
    if (model) {
      const rim = model.finish(x, y, fields.fade[j]);
      const value = fields.mid[j];
      const focus = smooth((value - 0.43) / 0.34);
      detail[i + 9] *= (0.026 + 0.974 * rim) * (0.61 + 0.32 * ridge + 0.056 * focus);
    }
  }
  if (lines) {
    recolor(art, data, W, H, opts);
    return;
  }
  const ground = layers(f, fields, opts, colors, model);
  const points = new Float32Array(ground.points.length + detail.length);
  points.set(ground.points);
  points.set(detail, ground.points.length);
  art.points = points;
  art.count += ground.count;
  if (art.toneMix) {
    const toneMix = new Float32Array(art.count);
    toneMix.fill(1, 0, ground.count);
    toneMix.set(art.toneMix, ground.count);
    art.toneMix = toneMix;
  }
  art.layers = [
    ...ground.layers,
    ...art.layers.map(({ name, end }) => ({ name, end: end + ground.count })),
  ];
  if (model) finishCoat(art, f, fields, opts, model, colors);
  recolor(art, data, W, H, opts);
}
