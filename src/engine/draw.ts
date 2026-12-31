import { estimate, preserve } from './expression.ts';
import { dryPen, continuous } from './pen.ts';
import { resolve, finishStrokes } from './profiles.ts';
import { refine } from './refine.ts';
import type { Region, Options, Sketch } from './types.ts';
import { blur, clamp, smooth, isolate, sample } from './focus.ts';
import { choose, topStrip } from './framing.ts';
const { atan2, sin, cos, hypot, abs, min, max, sqrt, round, PI } = Math;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const arr = (n: number) => new Float32Array(n);
function percentile(hist: Uint32Array, q: number) {
  let sum = hist.reduce((a, b) => a + b, 0) * q;
  for (let i = 0; i < 255; i++) if ((sum -= hist[i]) <= 0) return i;
  return 255;
}
// Frame the silhouette and estimate the brightness of paper and saturated ink.
function frameData(data: Uint8ClampedArray, W: number, H: number, opts: ReturnType<typeof resolve>) {
  let focus: Region | null = opts.scene ? null : isolate(data, W, H, opts);
  if (opts.autoFrame && !opts.scene) focus = choose(data, W, H, focus);
  let [x0, y0, x1, y1] = focus?.box ?? [0, 0, 1, 1];
  if (x1 <= x0 || y1 <= y0 || (x1 - x0) * (y1 - y0) < 0.025) {
    focus = null;
    [x0, y0, x1, y1] = [0, 0, 1, 1];
  }
  if (!focus && opts.autoFrame && !opts.scene) y0 = topStrip(data, W, H);
  const width = W * (x1 - x0),
    height = H * (y1 - y0);
  const z = opts.side / max(width, height);
  const w = max(8, round(z * width)),
    h = max(8, round(z * height)),
    n = w * h;
  const warm = arr(n),
    raw = arr(n),
    mask = arr(n),
    hist = new Uint32Array(256),
    gray = arr(W * H);
  for (let i = 0; i < W * H; i++)
    gray[i] = 0.34 * data[i * 4] + 0.57 * data[i * 4 + 1] + 0.09 * data[i * 4 + 2];
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i++) {
      const a = x0 + ((x + 0.5) / w) * (x1 - x0),
        b = y0 + ((y + 0.5) / h) * (y1 - y0);
      mask[i] = focus ? sample(focus.mask, focus.w, focus.h, a * focus.w - 0.5, b * focus.h - 0.5) : 1;
      if (focus?.bust) {
        mask[i] *=
          (1 - smooth((y / h - 0.73) / 0.25 + ((x / w - 0.5) * 2) ** 2 * 0.77)) *
          smooth(Math.min(x, w - 1 - x) / (0.07 * w));
      } else if (focus) {
        const tail = smooth((y / h - 0.52) / 0.43);
        const dx = (x / w - 0.5) * 2;
        mask[i] *= 1 - tail * smooth((abs(dx) - 0.33) / 0.5);
        mask[i] *= 1 - smooth((y / h - 0.54) / 0.21) * smooth((abs(dx) - 0.43) / 0.32);
      }
      const q = 4 * (Math.floor(a * W) + Math.floor(b * H) * W);
      const rg = data[q] - data[q + 1],
        gb = data[q + 1] - data[q + 2];
      // Estimate the warmth of smooth surfaces without identifying subjects.
      warm[i] = smooth((rg - 3) / 28) * smooth((gb + 10) / 20) * smooth((data[q + 1] - 15) / 42);
      raw[i] = sample(gray, W, H, W * a - 0.5, H * b - 0.5);
      // Separate reds from ochres of similar luminance.
      if (!focus || focus.bust) raw[i] -= warm[i] * clamp((rg - 1.73 * gb - 8) / 32) * 13;
      if (mask[i] > 0.5) hist[round(raw[i])]++;
    }
  const paper = percentile(hist, 0.982),
    black = percentile(hist, 0.012);
  const range = max(90, paper - black);
  for (let i = 0; i < n; i++) raw[i] = clamp((paper - raw[i]) / range);
  return {
    w,
    h,
    n,
    mask,
    raw,
    warm: blur(warm, w, h, 7),
    bust: !!focus?.bust,
    isolated: !!focus && !focus.bust,
    box: [x0, y0, x1, y1],
  };
}
// Double-angle structure tensor. Parallel and antiparallel directions agree.
function tensor(a: Float32Array, w: number, h: number, step: number, radius: number) {
  const n = w * h,
    xx = arr(n),
    xy = arr(n),
    amp = arr(n);
  for (let y = step; y < h - step; y++)
    for (let x = step; x < w - step; x++) {
      const i = y * w + x,
        gx = a[i + step] - a[i - step],
        gy = a[i + w * step] - a[i - w * step];
      xx[i] = gy * gy - gx * gx;
      xy[i] = -2 * gx * gy;
      amp[i] = gx * gx + gy * gy;
    }
  const soft = (s: Float32Array) => blur(blur(s, w, h, radius), w, h, radius * 0.69);
  const X = soft(xx),
    Y = soft(xy),
    A = soft(amp);
  for (let i = 0; i < n; i++) {
    const k = 1 / (A[i] + 0.00018);
    X[i] *= k;
    Y[i] *= k;
    amp[i] = sqrt(amp[i]);
  }
  return { X, Y, amp };
}
function analyze(frame: ReturnType<typeof frameData>, opts: Partial<Options>) {
  const { raw, w, h, n, mask, isolated } = frame;
  const fine = blur(raw, w, h, 1),
    mid = blur(fine, w, h, 4),
    low = blur(blur(mid, w, h, 19), w, h, 16);
  const small = tensor(fine, w, h, 2, 4),
    big = tensor(fine, w, h, 3, 16);
  const edge = small.amp,
    flow = arr(n),
    angle = arr(n),
    tone = arr(n),
    fade = isolated ? blur(mask, w, h, 62) : mask;
  const detail = opts.detail ?? 1,
    ink = opts.ink ?? 1;
  const activity = isolated ? null : blur(blur(small.amp, w, h, 16), w, h, 12);
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i++) {
      const weight = clamp(0.075 + edge[i] * 2.8);
      let dx = lerp(big.X[i], small.X[i], weight),
        dy = lerp(big.Y[i], small.Y[i], weight);
      const hatch = -1.08 + 0.17 * sin(x * 0.008 + y * 0.005) + 0.12 * cos(y * 0.016);
      const trust = hypot(dx, dy);
      const rest = max(0.03, 0.185 - trust * 0.48);
      flow[i] = 0.5 * atan2(dy + sin(2 * hatch) * rest, dx + cos(2 * hatch) * rest);
      angle[i] = 0.5 * atan2(small.Y[i], small.X[i]);
      const v = fine[i],
        contrast = (v - low[i]) * 0.89 + (v - mid[i]) * 1.22;
      const local = clamp(v + contrast * detail);
      const shape = clamp((v - 0.025) * 1.025);
      let density =
        0.012 + 0.63 * shape ** 1.38 + 0.19 * local ** 1.36 + 0.3 * clamp(3 * (v - mid[i])) * detail;
      if (v > 0.63) density += 0.132 * smooth((local - 0.68) * 3);
      density *= 1 - 0.136 * smooth((low[i] - 0.53) / 0.3) * smooth((1 - v) / 0.21);
      if (activity) {
        const weightWarm = frame.warm[i] * (1 - smooth(activity[i] * 13));
        const strength = clamp(2.3 * edge[i] + 0.35 * trust * smooth(activity[i] * 19));
        const baseAngle =
          -0.97 +
          0.16 * sin(x * 0.006 + y * 0.008) +
          0.11 * cos(x * 0.01) +
          weightWarm * 0.21 * sin(y * 0.019 + x * 0.012);
        // Only follow reliable local edges.
        const keep = clamp(0.08 + strength * 1.31 + weightWarm * 0.28 * trust);
        const phi = 2 * flow[i];
        flow[i] =
          0.5 *
          atan2(
            keep * sin(phi) + (1 - keep) * sin(2 * baseAngle),
            keep * cos(phi) + (1 - keep) * cos(2 * baseAngle),
          );
        density =
          0.49 * shape ** 1.8 +
          0.25 * local ** 1.84 +
          0.19 * clamp((v - mid[i]) * 3) * detail +
          0.11 * smooth((v - 0.72) / 0.28);
        edge[i] = clamp(edge[i] + 0.3 * clamp(contrast * 3) * smooth(edge[i] * 20));
        density *= 1 - 0.18 * weightWarm;
        if (frame.bust) density *= 1.04;
        else {
          const border = smooth(min(x, w - 1 - x, y, h - 1 - y) / (min(w, h) * 0.108));
          const quiet = 1 - smooth((activity[i] + abs(v - low[i]) * 0.22) * 21);
          density *= (0.12 + 0.88 * border) * (1 - 0.46 * quiet);
          edge[i] *= 0.51 + border * 0.49;
        }
      }
      if (isolated) {
        const margin = smooth((fade[i] - 0.49) / 0.47);
        density *= 0.09 + 0.91 * margin;
        density += (0.113 + clamp(contrast * 3.8) * 0.235) * (1 - margin);
        const tail = smooth((y / h - 0.65) / 0.36);
        density *= 1 - 0.85 * tail;
        edge[i] *= (0.49 + 0.51 * margin) * (1 - 0.92 * tail);
      }
      edge[i] = clamp(edge[i] * detail);
      tone[i] = clamp(density * ink) * mask[i] * (isolated ? 1 : smooth((v + edge[i]) / 0.063));
    }
  return { tone, flow, angle, edge, fine, mid, low, fade };
}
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
): Sketch {
  if (W < 12 || H < 12 || data.length !== W * H * 4) throw Error('Invalid image size or pixel count.');
  const opts = { seed: 928371, ...resolve(data, W, H, options) };
  let seed = opts.seed >>> 0;
  const r = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const rnd = (a: number, b: number) => a + (b - a) * r(),
    g = () => r() + r() + r() - 1.5;
  progress('Choosing a frame');
  const f = frameData(data, W, H, opts);
  const { w, h, n, mask, isolated } = f;
  progress('Measuring light and stroke direction');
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
    return {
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
  }
  const pos = (x: number, y: number) => max(0, min(h - 1, round(y))) * w + max(0, min(w - 1, round(x)));
  let points = new Float32Array(11 * 96000),
    size = 0;
  function stroke(
    x: number,
    y: number,
    a: number,
    l: number,
    width: number,
    opacity: number,
    color: number,
    bend: number,
    twist: number,
  ) {
    if (l < 1.4 || opacity < 0.02 || width < 0.12) return;
    if (!isolated) {
      const roomX = min(x, w - x) / max(0.0001, abs(cos(a))),
        roomY = min(y, h - y) / max(0.0001, abs(sin(a)));
      const shorten = clamp((2 * min(roomX, roomY)) / l);
      l *= shorten;
      bend *= shorten;
      twist *= shorten;
      if (l < 1.4) return;
    }
    bend *= opts.profile.curve;
    twist *= opts.profile.curve;
    const u = cos(a),
      v = sin(a),
      dx = u * l,
      dy = v * l;
    if (size + 11 > points.length) {
      const next = new Float32Array(points.length * 2);
      next.set(points);
      points = next;
    }
    points[size++] = x - dx * 0.5;
    points[size++] = y - dy * 0.5;
    points[size++] = x - dx * 0.16 - v * (bend + twist);
    points[size++] = y - dy * 0.16 + u * (bend + twist);
    points[size++] = x + dx * 0.16 - v * (bend - twist);
    points[size++] = y + dy * 0.16 + u * (bend - twist);
    points[size++] = x + dx * 0.5;
    points[size++] = y + dy * 0.5;
    points[size++] = width;
    points[size++] = clamp(opacity);
    points[size++] = color;
  }
  function curve(
    x: number,
    y: number,
    i: number,
    a: number,
    len: number,
    width: number,
    opacity: number,
    color: number,
    flex: number,
    limit: number,
  ) {
    const u = cos(a),
      v = sin(a);
    const first = flow[pos(x - u * len * 0.36, y - v * len * 0.36)],
      last = flow[pos(x + u * len * 0.36, y + v * len * 0.36)];
    let bend = (isolated ? 0.061 : 0.017) * sin(2 * (first - last)) + g() * flex;
    let left = 0.5,
      right = 0.5;
    if (limit) {
      for (const sign of [-1, 1]) {
        const samples = isolated ? 4 : 8;
        for (let j = 1; j <= samples; j++) {
          const d = sign * len * j * (0.5 / samples);
          const xx = x + u * d,
            yy = y + v * d,
            idx = pos(xx, yy);
          if (
            (!isolated && (mask[idx] < 0.1 || xx < 0 || yy < 0 || xx >= w || yy >= h)) ||
            abs(fine[idx] - fine[i]) > limit
          ) {
            if (sign === 1) right = (j - 0.5) * (0.5 / samples);
            else left = (j - 0.5) * (0.5 / samples);
            break;
          }
        }
      }
    }
    const shift = (right - left) * len * 0.5;
    len *= left + right;
    stroke(
      x + shift * u,
      y + shift * v,
      a,
      len,
      width,
      opacity,
      color,
      bend * len,
      g() * flex * len * 0.54,
    );
  }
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
  const layers = [{ name: 'Texture', end: size / 11 }];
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
  }
  layers.push({ name: 'Shadows', end: size / 11 });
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
    const p = points;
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
  for (let j = 0; j < size; j += 11) along(j, true);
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
  for (let j = 0; j < size; j += 11) {
    points[j + 9] = min(0.97, points[j + 9] * along(j, false) ** 0.85);
  }
  layers.push({ name: 'Structure', end: size / 11 });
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
  inspect?.({ w, h, tone, edge, flow, mask });
  const margin = round(((isolated ? 106 : f.bust ? 72 : 52) * opts.side) / 1376);
  layers.push({ name: 'Finish', end: size / 11 });
  const result = points.slice(0, size);
  const face =
    opts.expression && options.subject === 'person' ? estimate(data, W, H, f.box, w, h) : null;
  const original = face
    ? Float32Array.from({ length: result.length / 11 }, (_, j) => result[11 * j + 9])
    : null;
  const materialConfidence = finishStrokes(result, w, h, fields, f.warm, opts);
  const iterations = opts.iterations ? refine(result, w, h, tone, edge, opts.iterations, progress) : [];
  if (face && original) preserve(result, original, face, w, h, edge, fine, mid);
  const sketch: Sketch = {
    expressionConfidence: face?.confidence,
    subject: opts.subject,
    iterations,
    materialConfidence,
    layers,
    w: w + 2 * margin,
    h: h + 2 * margin,
    margin,
    box: f.box,
    isolated: isolated || f.bust,
    count: size / 11,
    points: result,
  };
  return opts.instrument === 'dry ballpoint' ? dryPen(sketch, opts.seed) : sketch;
}
