import { clamp, smooth } from './focus.ts';

// Weighted one-dimensional least squares. Search both cuts in a bounded
// histogram, rejecting a nearly empty class. A flat patch stays continuous.
export function valueGroups(dark: Float32Array, mask?: Float32Array) {
  const bins = 80;
  const count = new Float64Array(bins + 1),
    sum = new Float64Array(bins + 1);
  for (let i = 0; i < dark.length; i++) {
    const weight = mask?.[i] ?? 1;
    if (weight < 0.04) continue;
    const j = 1 + Math.min(bins - 1, Math.floor(clamp(dark[i]) * bins));
    count[j] += weight;
    sum[j] += weight * dark[i];
  }
  for (let j = 1; j <= bins; j++) {
    count[j] += count[j - 1];
    sum[j] += sum[j - 1];
  }
  const area = count[bins];
  if (area < 5) return null;
  const merit = (a: number, b: number) => {
    const n = count[b] - count[a];
    if (n < area * 0.016) return -Infinity;
    return (sum[b] - sum[a]) ** 2 / n;
  };
  let u = 0,
    v = 0,
    best = -Infinity;
  for (let a = 1; a < bins - 1; a++)
    for (let b = a + 1; b < bins; b++) {
      const score = merit(0, a) + merit(a, b) + merit(b, bins);
      if (score > best) {
        best = score;
        u = a;
        v = b;
      }
    }
  if (!u) return null;
  const mean = (a: number, b: number) => (sum[b] - sum[a]) / (count[b] - count[a]);
  const light = mean(0, u),
    middle = mean(u, v),
    shadow = mean(v, bins);
  const span = shadow - light;
  if (span < 0.16) return null;
  const shaped = (x: number) => {
    const mix = (a: number, b: number) => a + (b - a) * smooth((x - a) / (b - a));
    return x <= middle ? mix(light, middle) : mix(middle, shadow);
  };
  const confidence = smooth((span - 0.16) / 0.28);
  const guide = (broad: number, fine: number) => {
    const detail = Math.abs(broad - fine);
    const guard =
      (1 - smooth((detail - 0.04) / 0.18)) * smooth(fine / 0.115) * smooth((1 - fine) / 0.085);
    const difference = shaped(broad) - broad;
    return clamp(fine + confidence * guard * Math.max(-0.067, Math.min(0.067, difference)));
  };
  return {
    centers: [light, middle, shadow],
    thresholds: [(light + middle) / 2, (middle + shadow) / 2],
    confidence,
    guide,
  };
}
