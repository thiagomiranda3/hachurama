import { animalPortrait, furFrame } from './fur-frame.ts';
import type { resolve } from './profiles.ts';
import type { Region, Options } from './types.ts';
import { blur, clamp, smooth, isolate, sample } from './focus.ts';
import { choose, topStrip } from './framing.ts';
const { atan2, sin, cos, hypot, abs, min, max, sqrt, round } = Math;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const arr = (n: number) => new Float32Array(n);
function percentile(hist: Uint32Array, q: number) {
  let sum = hist.reduce((a, b) => a + b, 0) * q;
  for (let i = 0; i < 255; i++) if ((sum -= hist[i]) <= 0) return i;
  return 255;
}
// Frame the silhouette and estimate the brightness of paper and saturated ink.
export function frameData(
  data: Uint8ClampedArray,
  W: number,
  H: number,
  opts: ReturnType<typeof resolve>,
) {
  const initial: Region | null = opts.scene ? null : isolate(data, W, H, opts);
  let focus: Region | null = opts.autoFrame && !opts.scene ? choose(data, W, H, initial) : initial;
  const prior = focus;
  if (animalPortrait(opts)) focus = furFrame(data, W, H, opts, focus, initial);
  // A newly accepted cut in ink uses the full scene for exposure and
  // drawing. Apply the stencil once, at the end, in the same coordinates.
  const stencil =
    focus && focus !== prior && opts.instrument === 'ballpoint' && animalPortrait(opts) ? focus : null;
  if (stencil) focus = null;
  let [x0, y0, x1, y1] = focus?.box ?? [0, 0, 1, 1];
  if (x1 <= x0 || y1 <= y0 || (x1 - x0) * (y1 - y0) < 0.025) {
    focus = null;
    [x0, y0, x1, y1] = [0, 0, 1, 1];
  }
  if (!focus && !stencil && opts.autoFrame && !opts.scene) y0 = topStrip(data, W, H);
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
      } else if (focus && !focus.shaped) {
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
  const shadow = (focus || stencil) && animalPortrait(opts) ? Uint8ClampedArray.from(raw) : undefined;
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
    shadow,
    stencil,
    broad: !!(focus?.broad || stencil?.broad),
    warm: blur(warm, w, h, 7),
    bust: !!focus?.bust,
    isolated: !!focus && !focus.bust,
    box: [x0, y0, x1, y1],
  };
}
// Double-angle structure tensor. Parallel and antiparallel directions agree.
export function tensor(a: Float32Array, w: number, h: number, step: number, radius: number) {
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
export function analyze(frame: ReturnType<typeof frameData>, opts: Partial<Options>) {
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
