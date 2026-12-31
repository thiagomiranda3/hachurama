import { glintAt } from './glints.ts';
import type { analyze, frameData } from './analysis.ts';
import type { resolve } from './profiles.ts';
import type { pen } from './strokes.ts';
import { clamp, smooth, blur } from './focus.ts';

type Fields = ReturnType<typeof analyze>;
type Frame = ReturnType<typeof frameData>;
type Brush = ReturnType<typeof pen>;
type Settings = ReturnType<typeof resolve>;
const { hypot, min, max, sin, cos, abs, atan2, ceil } = Math;

// Keep the crossing hatch families distinct instead of following each
// local fluctuation in a smooth plane. Angle blending is modulo half a turn.
export function hatchAngle(a: number, b: number, amount: number) {
  return a + 0.5 * atan2(sin(2 * (b - a)) * amount, 1 - amount + cos(2 * (b - a)) * amount);
}

function planes(f: Frame, fields: Fields, opts: Settings) {
  const { w, h, mask, raw, warm } = f;
  const { fine, mid, low, edge, flow, tone, angle } = fields;
  const activity = blur(edge, w, h, 11);
  const portrait = opts.subject === 'person';
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i++) {
      const v = fine[i] * 0.76 + raw[i] * 0.24;
      const quiet = 1 - smooth((activity[i] - 0.008) * 15);
      const ridge = clamp((v - mid[i]) * 9 + (v - low[i]) * 0.93);
      const dark = clamp(
        (v - 0.025) * 1.05 + opts.detail * ((v - low[i]) * 0.54 + (v - mid[i]) * 0.72),
      );
      const base = clamp(
        0.82 * dark ** 1.62 + 0.077 * smooth((dark - 0.68) * 3) + 0.044 * ridge * opts.detail,
      );
      const reserved = (portrait ? 0.166 : 0.1) * quiet * (1 - smooth((v - 0.57) / 0.33));
      const skin = portrait ? warm[i] * (1 - smooth(edge[i] * 7)) : 0;
      const attenuation = 1 - reserved - 0.178 * skin;
      let line = 0;
      if (x >= 6 && y >= 6 && x < w - 6 && y < h - 6 && v - mid[i] > 0.002) {
        const dx = sin(angle[i]),
          dy = -cos(angle[i]);
        const a = Math.round(3 * dx) + Math.round(3 * dy) * w;
        const b = Math.round(6 * dx) + Math.round(6 * dy) * w;
        line = crest(v, fine[i - a], fine[i + a], fine[i - b], fine[i + b]);
      }
      const relief = smooth((v - low[i]) * 5) * (0.35 + 0.65 * smooth(edge[i] * 8));
      const etching = opts.detail * (relief * 0.053 + 0.13 * smooth(line * 8));
      const boundary = smooth(min(x, w - 1 - x, y, h - 1 - y) / (0.08 * min(w, h)));
      const border = f.bust || f.isolated ? 1 : 0.28 + 0.72 * boundary;
      tone[i] = clamp(opts.ink * (base * attenuation + etching)) * mask[i] * border;
      const incline = -0.96 + 0.26 * sin((x + 0.46 * y) * 0.008) + 0.17 * cos(y * 0.012 - x * 0.004);
      const strength = smooth((activity[i] - 0.018) * 11);
      const mix = clamp(0.11 + 0.65 * strength + 0.21 * smooth(edge[i] * 5) - 0.13 * skin);
      flow[i] = hatchAngle(incline, flow[i], mix);
    }
}

// Estimate optical ink depth along a tapered cubic, weighting the central
// part of the stroke more heavily. Measure deposited ink before adding accents.
function regulate(brush: Brush, w: number, h: number, tone: Float32Array, scale: number) {
  const p = brush.points,
    gain = new Float32Array(w * h);
  const { pos } = brush;
  function along(j: number, plot: boolean) {
    const length = hypot(p[j + 6] - p[j], p[j + 7] - p[j + 1]);
    const samples = max(3, ceil(length * (plot ? 0.8 : 0.34)));
    let sum = 0,
      norm = 0;
    for (let k = 0; k < samples; k++) {
      const t = (k + 0.5) / samples,
        u = 1 - t,
        a = u * u * u,
        b = 3 * t * u * u,
        c = 3 * t * t * u,
        d = t * t * t;
      const i = pos(
        a * p[j] + b * p[j + 2] + c * p[j + 4] + d * p[j + 6],
        a * p[j + 1] + b * p[j + 3] + c * p[j + 5] + d * p[j + 7],
      );
      const force = 6 * u * t;
      if (plot) gain[i] += (length * p[j + 8] * scale * p[j + 9] * force * 0.8) / samples;
      else {
        sum += gain[i] * force;
        norm += force;
      }
    }
    return sum / (norm || 1);
  }
  for (let j = 0; j < brush.size; j += 11) along(j, true);
  const used = blur(blur(gain, w, h, 1), w, h, 1);
  for (let i = 0; i < gain.length; i++) {
    const target = -Math.log(max(0.04, 1 - tone[i]));
    gain[i] = min(2.35, max(0.022, target / (0.039 + used[i])));
  }
  for (let j = 0; j < brush.size; j += 11) p[j + 9] = min(0.95, p[j + 9] * along(j, false) ** 0.91);
}

export function hatch(
  f: Frame,
  fields: Fields,
  opts: Settings,
  brush: Brush,
  random: () => number,
  noise: () => number,
  progress: (s: string) => void,
) {
  const { w, h, mask, raw } = f;
  const { fine, mid, low, tone, edge, angle, flow } = fields;
  const { pos, curve } = brush;
  const scale = opts.side / 1376;
  const layers = [];
  planes(f, fields, opts);
  progress('Building fine hatch layers');
  const gaps = [2.95, 3.52, 4.14, 2.16];
  for (let family = 0; family < 4; family++) {
    const gap = gaps[family];
    const structure = family === 3;
    for (let row = 0; row < h; row += gap)
      for (let col = 0; col < w; col += gap) {
        const x = col + gap * random(),
          y = row + gap * random();
        if (x >= w || y >= h) continue;
        const i = pos(x, y),
          d = tone[i],
          e = edge[i];
        if (mask[i] < 0.08 || d < 0.006) continue;
        const rate =
          family === 0
            ? 0.13 + 1.79 * d
            : family === 1
              ? 2.21 * d - 0.21
              : family === 2
                ? 2.51 * d - 0.91
                : e * 2.97;
        if (random() > rate) continue;
        const a =
          (structure ? angle[i] : flow[i] + (family === 0 ? 0 : family === 1 ? 1.21 : -0.88)) +
          noise() * (structure ? 0.142 : 0.086);
        const length = structure
          ? 4 + random() * 15
          : ((19 + 48 * random()) * opts.length * (family === 0 ? 1 : 0.77)) / (1 + 5 * e);
        const width = (0.53 + 0.86 * random()) * (structure ? 0.8 : 1);
        const alpha = structure ? 0.16 + 0.56 * e : (0.14 + d * 0.81) * (0.65 + 0.53 * random());
        const color = d > 0.62 && random() < 0.5 ? 2 : random() < 0.66 ? 0 : 1;
        curve(
          x,
          y,
          i,
          a,
          length,
          width,
          alpha,
          color,
          structure ? 0.04 : 0.028,
          structure ? 0.14 : 0.078 + 0.044 * d,
        );
      }
    if (family !== 1)
      layers.push({
        name: family === 0 ? 'Texture' : family === 2 ? 'Shadows' : 'Structure',
        end: brush.size / 11,
      });
  }
  progress('Balancing ink on each curve');
  regulate(brush, w, h, tone, scale);
  // The final touches require observed local contrast on both sides. Never
  // draw missing sections between two separate features.
  progress('Tracing narrow details');
  for (let y = 3; y < h - 3; y++)
    for (let x = 3; x < w - 3; x++) {
      const i = x + y * w;
      if (mask[i] < 0.6 || (edge[i] < 0.014 && abs(raw[i] - mid[i]) < 0.034)) continue;
      const a = angle[i],
        u = sin(a) * 2.8,
        v = cos(a) * 2.8;
      const center = 0.58 * fine[i] + 0.42 * raw[i];
      const left = center - fine[pos(x - u, y + v)],
        right = center - fine[pos(x + u, y - v)];
      const peak = min(left, right),
        flash = min(-left, -right);
      const contrast = max(peak, flash);
      if (contrast < 0.016 || random() > clamp(0.04 + contrast * 3.12)) continue;
      const white = flash > peak;
      if (white && low[i] < 0.32) continue;
      const pressure = clamp((0.09 + 2.85 * contrast) * opts.detail * (white ? 1 : opts.ink));
      curve(
        x,
        y,
        i,
        a + noise() * 0.09,
        2 + random() * 9,
        0.61 + random() * 0.78,
        pressure,
        white ? 3 : 2,
        0.027,
        0.09,
      );
    }
  for (let y = 9; y < h - 9; y++)
    for (let x = 9; x < w - 9; x++) {
      const i = x + y * w;
      if (mask[i] < 0.88 || low[i] < 0.51 || mid[i] < 0.6 || mid[i] - fine[i] < 0.015) continue;
      const point = glintAt(fine, w, x, y);
      if (!point) continue;
      const power = 0.43 + 0.42 * smooth((point.contrast - 0.042) * 9);
      const span = point.radius;
      brush.stroke(x, y, angle[i], span * 1.12, min(2.18, span * 0.4), power, 3, 0.13, 0);
      brush.stroke(
        x,
        y,
        angle[i] + 1.31,
        span * 0.78,
        min(1.63, span * 0.32),
        power * 0.81,
        3,
        0,
        0.04,
      );
    }
  layers.push({ name: 'Finish', end: brush.size / 11 });
  return layers;
}

// Adjust pressure only on two-sided maxima that persist at two scales. A monotone
// transition such as a broad cast shadow has no local crest and gets no line.
export function crest(
  center: number,
  left: number,
  right: number,
  wideLeft: number,
  wideRight: number,
) {
  const close = min(center - left, center - right);
  const far = min(center - wideLeft, center - wideRight);
  return close > 0.001 && far > 0.009 ? Math.sqrt(close * far) : 0;
}
