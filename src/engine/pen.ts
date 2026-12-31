import { clamp } from './focus.ts';
import type { Sketch } from './types.ts';

// A smooth velocity envelope accelerates away from the initial contact and slows at the tip.
export function motion(t: number, length: number, weight: number, tilt: number, tooth: number) {
  const speed = (0.22 + Math.sin(Math.PI * t)) * Math.min(1, length / 50);
  const acceleration = Math.PI * Math.cos(Math.PI * t) * Math.min(1, length / 50);
  const pressure = clamp(weight * (1.12 - 0.18 * speed + 0.035 * acceleration + 0.08 * tooth));
  const width = (0.81 + 0.39 * pressure) * (1 + 0.18 * tilt - 0.065 * speed);
  const deposit = 1 - Math.exp(-pressure * (1.55 - 0.33 * speed + 0.27 * tooth));
  return { width, deposit };
}

// Extract a cubic subinterval using its endpoint derivatives.
function interval(
  p: Float32Array,
  j: number,
  start: number,
  end: number,
  out: Float32Array,
  offset: number,
) {
  for (let k = 0; k < 2; k++) {
    const x = p[j + k],
      b = p[j + k + 2],
      c = p[j + k + 4],
      d = p[j + k + 6];
    const at = (t: number) =>
      x * (1 - t) ** 3 + 3 * b * t * (1 - t) ** 2 + 3 * c * t * t * (1 - t) + d * t * t * t;
    const tangent = (t: number) => (b - x) * (1 - t) ** 2 + 2 * (c - b) * t * (1 - t) + (d - c) * t * t;
    const a = at(start),
      z = at(end);
    out[offset + k] = a;
    out[offset + k + 2] = a + (end - start) * tangent(start);
    out[offset + k + 4] = z - (end - start) * tangent(end);
    out[offset + k + 6] = z;
  }
}

export function dryPen(sketch: Sketch, seed: number) {
  let state = seed >>> 0,
    drift = 0;
  const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  const p = sketch.points;
  let result = new Float32Array(p.length + 1100),
    offset = 0,
    layerStart = 0;
  const roles = sketch.toneMix && new Float32Array(2 * sketch.count);
  const layers = [];
  for (const layer of sketch.layers) {
    for (let j = layerStart; j < layer.end * 11; j += 11) {
      if (offset + 22 > result.length) {
        const larger = new Float32Array(
          Math.min(2 * p.length, Math.max(result.length * 2, offset + 22)),
        );
        larger.set(result);
        result = larger;
      }
      if (roles && sketch.toneMix) roles[offset / 11] = sketch.toneMix[j / 11];
      if (p[j + 10] === 3) {
        result.set(p.subarray(j, j + 11), offset);
        offset += 11;
        continue;
      }
      const dx = p[j + 6] - p[j],
        dy = p[j + 7] - p[j + 1],
        length = Math.hypot(dx, dy) || 1;
      const tilt = Math.abs(dy) / length;
      const tooth = (t: number) =>
        Math.sin((p[j] + dx * t) * 1.241 + seed) * Math.sin((p[j + 1] + dy * t) * 0.97);
      drift = drift * 0.84 + (random() - 0.5) * 0.42;
      const skip = length > 24 && random() < 0.046 * (1 - p[j + 9]);
      if (skip && roles) roles[offset / 11 + 1] = roles[offset / 11];
      const cut = 0.25 + random() * 0.5,
        gap = (0.45 + 0.85 * random()) / length;
      for (let part = 0; part < (skip ? 2 : 1); part++) {
        const start = part ? cut + gap : 0,
          end = skip && !part ? cut : 1;
        const t = (start + end) / 2;
        const response = motion(t, length, p[j + 9], tilt, tooth(t));
        interval(p, j, start, end, result, offset);
        const tremor = drift * Math.min(1, length / 16);
        result[offset + 2] -= (dy / length) * tremor;
        result[offset + 3] += (dx / length) * tremor;
        result[offset + 4] -= (dy / length) * tremor * 0.66;
        result[offset + 5] += (dx / length) * tremor * 0.66;
        result[offset + 8] = p[j + 8] * response.width;
        result[offset + 9] = clamp(response.deposit * (skip ? 1.14 : 1.06));
        result[offset + 10] = p[j + 10];
        offset += 11;
      }
    }
    layerStart = layer.end * 11;
    layers.push({ ...layer, end: offset / 11 });
  }
  return {
    ...sketch,
    toneMix: roles?.slice(0, offset / 11),
    points: result.slice(0, offset),
    layers,
    count: offset / 11,
    dry: true,
  };
}

// A single unbroken boustrophedon path changes amplitude and weight with apparent darkness.
export function continuous(w: number, h: number, tone: Float32Array, edge: Float32Array, seed: number) {
  const rows = Math.max(2, Math.round(h / 5)),
    cols = Math.max(2, Math.round(w / 4));
  const points = new Float32Array(((cols + 1) * rows - 1) * 11);
  let x = 0,
    y = h / (2 * rows),
    j = 0,
    phase = seed % 37;
  for (let r = 0; r < rows; r++)
    for (let col = 0; col <= cols; col++) {
      if (r === 0 && col === 0) continue;
      const u = (w * (r % 2 ? cols - col : col)) / cols;
      const center = (h * (r + 0.5)) / rows;
      const i = Math.min(h - 1, Math.floor(center)) * w + Math.min(w - 1, Math.floor(u));
      const d = clamp(tone[i] * 1.04 + edge[i] * 0.7);
      phase += 1.17 + d * 1.82;
      const v = center + Math.sin(phase) * 1.72 * d;
      const wobble = d * 2.23 * Math.cos(phase);
      points.set(
        [
          x,
          y,
          x + (u - x) * 0.32,
          y + wobble,
          u - (u - x) * 0.32,
          v - wobble,
          u,
          v,
          0.42 + 3.2 * d,
          0.035 + 0.95 * Math.sqrt(d),
          0,
        ],
        j,
      );
      x = u;
      y = v;
      j += 11;
    }
  return points;
}
