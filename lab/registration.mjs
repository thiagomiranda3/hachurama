// Register to the same source rectangles at a small reading scale
// and close up. A region is a measurement window, never an engine input.
import { createCanvas } from '@napi-rs/canvas';
import assert from 'node:assert/strict';

const { min, max, abs, hypot, round, sqrt } = Math;
export const average = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
export const rounded = (n) => (typeof n === 'number' ? round(n * 1e6) / 1e6 : n);
export const compact = (o) => JSON.parse(JSON.stringify(o, (_, n) => rounded(n)));
export function reduce(image, rect, side) {
  const [x, y, w, h] = rect;
  const scale = side / max(w, h);
  const a = max(1, round(w * scale)),
    b = max(1, round(h * scale));
  const ctx = createCanvas(a, b).getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, x, y, w, h, 0, 0, a, b);
  const data = ctx.getImageData(0, 0, a, b).data;
  const dark = new Float32Array(a * b);
  let mass = 0,
    X = 0,
    Y = 0,
    sharp = 0,
    reserve = 0,
    black = 0,
    power = 0;
  for (let j = 0, i = 0; j < b; j++)
    for (let k = 0; k < a; k++, i++) {
      const v = 1 - (0.31 * data[i * 4] + 0.58 * data[i * 4 + 1] + 0.11 * data[i * 4 + 2]) / 255;
      dark[i] = v;
      X += v * (k + 0.5);
      Y += v * (j + 0.5);
      mass += v;
      power += v * v;
      if (k > 0) sharp += abs(v - dark[i - 1]);
      if (j > 0) sharp += abs(v - dark[i - a]);
      reserve += Number(v < 0.085);
      black += Number(v > 0.8);
    }
  const n = dark.length;
  return {
    dark,
    center: mass > 0.012 * n ? [X / (mass * a), Y / (mass * b)] : null,
    level: mass / n,
    edges: sharp / max(1, 2 * n - a - b),
    reserve: reserve / n,
    black: black / n,
    spread: sqrt(max(0, power / n - (mass / n) ** 2)),
  };
}

export function measurements(study, art, page) {
  const [left, top, w, h] = study.crop;
  const [l, t, r, b] = art.box;
  assert.deepEqual(art.box, [0, 0, 1, 1], 'Use the full photograph, or register the frame separately.');
  const X = page.width / art.w,
    Y = page.height / art.h;
  function region([u, v, a, bh], size) {
    const sx = (art.w - 2 * art.margin) / (w * (r - l)),
      sy = (art.h - 2 * art.margin) / (h * (b - t));
    return reduce(
      page,
      [
        X * (art.margin + (u - left - l * w) * sx),
        Y * (art.margin + (v - top - t * h) * sy),
        X * a * sx,
        Y * bh * sy,
      ],
      size,
    );
  }
  return {
    thumbnail: region(study.crop, 128),
    ...Object.fromEntries(
      Object.entries(study.windows).map(([name, rect]) => [name, region(rect, 120)]),
    ),
  };
}
export function differences(study, goal, observed) {
  const regions = {};
  for (const [key, a] of Object.entries(goal)) {
    const b = observed[key],
      rect = key === 'thumbnail' ? study.crop : study.windows[key];
    assert.equal(a.dark.length, b.dark.length);
    let mae = 0,
      increase = 0;
    for (let i = 0; i < a.dark.length; i++) {
      const d = b.dark[i] - a.dark[i];
      mae += abs(d);
      increase += max(0, d);
    }
    regions[key] = {
      mae: mae / a.dark.length,
      extra: increase / a.dark.length,
      shift:
        a.center && b.center
          ? hypot((a.center[0] - b.center[0]) * rect[2], (a.center[1] - b.center[1]) * rect[3])
          : null,
      value: b.level,
      contrast: b.edges,
      spread: b.spread,
      white: b.reserve,
      black: b.black,
      loss: a.edges - b.edges,
    };
  }
  return regions;
}

// Count exact joins separately from nearby pen travel. Width times length
// times opacity is a pre-compositing load estimate, not measured luminance.
export function route(art) {
  const p = art.points;
  let travel = 0,
    contacts = 0,
    near = 0,
    load = 0,
    pen = 0;
  const scale = max(art.w, art.h) / 1480;
  const breaks = new Set(art.layers.map((l) => l.end));
  for (let j = 0; j < p.length; j += 11) {
    const size = hypot(p[j] - p[j + 6], p[j + 1] - p[j + 7]);
    if (p[j + 10] !== 3) load += p[j + 8] * size * p[j + 9];
    if (!j) continue;
    const gap = hypot(p[j - 5] - p[j], p[j - 4] - p[j + 1]);
    travel += gap;
    pen += Number(p[j - 1] !== p[j + 10]);
    if (p[j - 1] !== p[j + 10] || p[j + 10] === 3 || breaks.has(j / 11)) continue;
    near += Number(gap < 1.9 * scale);
    contacts += Number(gap < 1e-5);
  }
  return { travel, contacts, lifts: max(0, art.count - 1 - contacts), near, load, changes: pen };
}
// Count changes larger than 35 degrees between adjacent cells of a
// quiet patch. Count both the field and the resulting mark population.
export function turns(w, h, light, direction) {
  const { edge, fine } = light;
  const stride = max(2, round(max(w, h) / 175));
  let flips = 0,
    pairs = 0,
    turn = 0;
  for (let v = stride; v < h - stride; v += stride)
    for (let u = stride; u < w - stride; u += stride) {
      const p = u + w * v;
      if (edge[p] > 0.027) continue;
      const a = direction(u, v, p);
      if (a === null) continue;
      for (const [x, y] of [
        [u + stride, v],
        [u, v + stride],
      ]) {
        const z = x + w * y;
        if (edge[z] > 0.027 || abs(fine[z] - fine[p]) > 0.04) continue;
        const b = direction(x, y, z);
        if (b === null) continue;
        const d = 0.5 * abs(Math.atan2(Math.sin(2 * (a - b)), Math.cos(2 * (a - b))));
        flips += Number(d > (35 * Math.PI) / 180);
        pairs++;
        turn += d;
      }
    }
  return {
    flips,
    pairs,
    rate: pairs ? flips / pairs : null,
    degrees: pairs ? (turn * 180) / (Math.PI * pairs) : null,
  };
}
export function observedTurns(art, frame, light) {
  const { w, h } = frame,
    p = art.points;
  const stride = max(2, round(max(w, h) / 175));
  const W = Math.ceil(w / stride),
    H = Math.ceil(h / stride),
    n = W * H;
  const X = new Float64Array(n),
    Y = X.slice(),
    mass = X.slice();
  for (let i = 0; i < p.length; i += 11) {
    const x = round((p[i] + p[i + 6]) / (2 * stride)),
      y = round((p[i + 1] + p[i + 7]) / (2 * stride));
    if (x < 0 || x >= W || y < 0 || y >= H || p[i + 10] === 3) continue;
    const j = x + y * W;
    const a = 2 * Math.atan2(p[i + 7] - p[i + 1], p[i + 6] - p[i]);
    const amount = p[i + 9] * p[i + 8];
    X[j] += amount * Math.cos(a);
    Y[j] += amount * Math.sin(a);
    mass[j] += amount;
  }
  return turns(w, h, light, (x, y) => {
    const j = x / stride + W * (y / stride);
    if (mass[j] < 0.045 || hypot(X[j], Y[j]) < mass[j] * 0.21) return null;
    return 0.5 * Math.atan2(Y[j], X[j]);
  });
}
