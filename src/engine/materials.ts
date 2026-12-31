import { clamp, sample, smooth } from './focus.ts';
import type { Subject } from './profiles.ts';

const stride = 16;
const offsets = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
];
// Pair even and odd Gabor responses. Subtract the weighted mean to reject a flat patch.
const kernels = Array.from({ length: 4 }, (_, k) => {
  const a = (k * Math.PI) / 4;
  const window = Float64Array.from({ length: 81 }, (_, i) =>
    Math.exp(-((((i % 9) - 4) ** 2 + (Math.floor(i / 9) - 4) ** 2) / 9)),
  );
  function component(phi: number) {
    const wave = window.map((_, i) =>
      Math.cos(
        Math.PI * 0.59 * (((i % 9) - 4) * Math.cos(a) + (Math.floor(i / 9) - 4) * Math.sin(a)) + phi,
      ),
    );
    const dc = wave.reduce((s, x, i) => s + x * window[i], 0) / window.reduce((s, v) => s + v);
    return wave.map((x, i) => (x - dc) * window[i]);
  }
  return [component(0), component(Math.PI / 2)];
});

export function texture(patch: Float32Array) {
  let transitions = 0,
    roughness = 0,
    spread = 0,
    mean = 0;
  const bins = new Uint8Array(8),
    pairs = new Uint8Array(64);
  for (let j = 0; j < 81; j++) {
    const v = patch[j],
      level = Math.min(7, Math.floor(v * 8));
    bins[level]++;
    mean += v;
    if (j % 9) {
      const other = Math.min(7, Math.floor(patch[j - 1] * 8));
      pairs[level * 8 + other]++;
      roughness += Math.abs(v - patch[j - 1]);
    }
    if (j >= 9) roughness += Math.abs(v - patch[j - 9]);
    if (j < 9 || j >= 72 || j % 9 === 0 || j % 9 === 8) continue;
    let code = 0;
    for (const [dx, dy] of offsets) code = (code << 1) | Number(patch[j + dx + 9 * dy] > v + 0.012);
    let diff = code ^ (((code << 1) | (code >> 7)) & 255);
    while (diff) {
      transitions++;
      diff &= diff - 1;
    }
  }
  mean /= 81;
  for (const v of patch) spread += (v - mean) ** 2;
  let entropy = 0,
    homogeneity = 0;
  for (const count of bins) if (count) entropy -= (count / 81) * Math.log2(count / 81);
  for (let j = 0; j < 64; j++)
    homogeneity += pairs[j] / (72 * (1 + ((j % 8) - Math.floor(j / 8)) ** 2));
  let energy = 0,
    strongest = 0;
  for (const [even, odd] of kernels) {
    let a = 0,
      b = 0;
    for (let j = 0; j < 81; j++) {
      a += even[j] * patch[j];
      b += odd[j] * patch[j];
    }
    const power = a * a + b * b;
    strongest = Math.max(strongest, power);
    energy += power;
  }
  return {
    mean,
    deviation: Math.sqrt(spread / 81),
    roughness: roughness / 144,
    entropy: entropy / 3,
    homogeneity,
    lbp: transitions / 392,
    energy: Math.sqrt(energy) / 18,
    anisotropy: energy > 1e-8 ? strongest / energy : 0,
  };
}

// Overlapping measurements on a sparse grid avoid tile boundaries in the stroke response.
export function surfaces(
  fine: Float32Array,
  warm: Float32Array,
  w: number,
  h: number,
  subject: Subject,
) {
  const cols = Math.ceil(w / stride) + 1,
    rows = Math.ceil(h / stride) + 1;
  const patch = new Float32Array(81),
    pressure = new Float32Array(cols * rows),
    certainty = new Float32Array(cols * rows);
  let confidence = 0;
  for (let y = 0, k = 0; y < rows; y++)
    for (let x = 0; x < cols; x++, k++) {
      let warmth = 0;
      for (let j = 0; j < 81; j++) {
        const u = Math.max(0, Math.min(w - 1, x * stride + 3 * ((j % 9) - 4)));
        const v = Math.max(0, Math.min(h - 1, y * stride + 3 * (Math.floor(j / 9) - 4)));
        patch[j] = fine[u + v * w];
        warmth += warm[u + v * w] / 81;
      }
      const f = texture(patch);
      const quiet = (1 - smooth(f.deviation * 14)) * (1 - smooth(f.roughness * 22));
      const directional = smooth((f.anisotropy - 0.38) * 2.2) * smooth(f.energy * 20);
      const grain = smooth(f.lbp * 3) * smooth(f.entropy * 2) * smooth(f.roughness * 15);
      const reflective = smooth((f.deviation - 0.12) * 6) * (1 - f.homogeneity);
      // Favor neutral ink at conflicting boundaries. The strength is continuous across patches.
      let delta = 0;
      if (subject === 'food' || subject === 'objects')
        delta = -0.3 * directional * warmth - 0.09 * grain + 0.06 * reflective;
      if (subject === 'landscape' || subject === 'vehicle' || subject === 'architecture')
        delta = -0.46 * quiet + 0.04 * reflective;
      if (subject === 'animal') delta = 0.045 * directional - 0.2 * quiet;
      if (subject === 'person') delta = -0.11 * warmth * quiet;
      if (subject === 'botanical') delta = 0.09 * grain - 0.2 * quiet;
      if (subject === 'universal') delta = -0.12 * quiet - 0.08 * grain + 0.04 * reflective;
      certainty[k] = clamp(Math.max(quiet, grain, directional, reflective));
      pressure[k] = delta * certainty[k];
      confidence += certainty[k];
    }
  return {
    confidence: confidence / pressure.length,
    adjust(x: number, y: number, edge: number) {
      return 1 + sample(pressure, cols, rows, x / stride, y / stride) * (1 - smooth(edge * 5));
    },
  };
}
