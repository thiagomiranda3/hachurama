import { blur, smooth } from './focus.ts';
import type { Exposure } from './illumination.ts';
const { min, max, abs, round, exp, sqrt, hypot } = Math;
const field = (n: number) => new Float32Array(n);

// Follow each visible flank independently. A free endpoint at every row
// allows interruptions near the lip and foot. This is a guide for rotating
// tone inside an observed region. It must never be inked as an outline.
function flank(edge: Float32Array, w: number, h: number, side: number) {
  const low = round((side < 0 ? 0.04 : 0.54) * w),
    high = round((side < 0 ? 0.46 : 0.96) * w);
  const band = max(1, round(0.012 * w)),
    parent = new Int16Array(w * h);
  const prior = field(w),
    next = field(w);
  for (let y = 0; y < h; y++) {
    for (let x = low; x <= high; x++) {
      let best = -Infinity,
        at = x;
      for (let k = max(low, x - band); k <= min(high, x + band); k++) {
        const diff = abs(k - x);
        const merit = prior[k] - 0.112 * diff - 0.049 * diff * diff;
        if (merit > best) {
          best = merit;
          at = k;
        }
      }
      const j = y * w + x;
      next[x] = best + edge[j];
      parent[j] = at;
    }
    prior.set(next);
  }
  let x = low;
  for (let k = low + 1; k <= high; k++) if (prior[k] > prior[x]) x = k;
  const path = field(h);
  for (let y = h - 1; y >= 0; y--) {
    path[y] = x;
    x = parent[y * w + x];
  }
  return blur(blur(path, 1, h, max(1, round(0.009 * h))), 1, h, max(1, round(0.008 * h)));
}

export function crossSections(input: Exposure) {
  const { w, h, light, red, blue } = input;
  if (min(w, h) < 58) return null;
  const n = w * h,
    lum = field(n),
    pale = field(n);
  for (let i = 0; i < n; i++) {
    const a = (lum[i] = exp(light[i] / 2.2));
    const neutral = hypot(red[i] - 0.334, blue[i] - 0.32);
    const warm =
      smooth((red[i] - 0.362) / 0.056) * smooth((red[i] - (1 - red[i] - blue[i]) - 0.008) / 0.087);
    pale[i] =
      (1 - smooth((neutral - 0.075) / 0.071)) *
      smooth((a - 0.31) / 0.175) *
      (1 - smooth((a - 0.87) / 0.118)) *
      (1 - 0.96 * warm) *
      (1 - smooth((blue[i] - 0.35) / 0.06));
  }
  const l = blur(lum, w, h, 1),
    fill = blur(pale, w, h, 2);
  const d = max(2, round(0.01 * max(w, h))),
    edges = [field(n), field(n)];
  for (let y = d; y < h - d; y++)
    for (let x = d, i = y * w + d; x < w - d; x++, i++) {
      const a = abs(l[i + d] - l[i - d]),
        b = abs(l[i + d * w] - l[i - d * w]);
      const strength = smooth((a - 0.018) / 0.115) * smooth((a / (a + b + 0.0001) - 0.36) / 0.43);
      for (let j = 0; j < 2; j++) {
        const k = i + (j === 0 ? d : -d);
        edges[j][i] = strength * (0.08 + 0.92 * fill[k]);
      }
    }
  const left = flank(edges[0], w, h, -1),
    right = flank(edges[1], w, h, 1);
  const confidence = field(h);
  let score = 0,
    width = 0;
  for (let y = d; y < h - d; y++) {
    const L = round(left[y]),
      R = round(right[y]);
    if (R - L < w * 0.16) continue;
    let a = 0,
      b = 0;
    for (let i = -d; i <= d; i++) {
      a = max(a, edges[0][y * w + L + i]);
      b = max(b, edges[1][y * w + R + i]);
    }
    let mid = 0;
    for (let x = L; x <= R; x++) mid += fill[y * w + x];
    mid /= R - L + 1;
    const balance = smooth((0.48 - abs((L + R - w) / w)) / 0.22);
    const q = balance * smooth((mid - 0.33) / 0.43) * (0.5 * sqrt(a * b) + 0.25 * (a + b));
    score += q;
    width += q * (R - L);
    confidence[y] = q;
  }
  if (score < 0.015 * h) return null;
  const support = blur(
    blur(confidence, 1, h, max(1, round(0.055 * h))),
    1,
    h,
    max(1, round(0.028 * h)),
  );
  const amount = smooth((score / h - 0.025) / 0.066);
  let area = 0;
  const mass = field(n);
  for (let y = 0; y < h; y++) {
    const L = left[y],
      R = right[y];
    for (let x = 0, j = y * w; x < w; x++, j++) {
      mass[j] =
        amount * smooth((support[y] - 0.023) / 0.175) * smooth((min(x - L, R - x) + 2) / 7) * fill[j];
      area += mass[j];
    }
  }
  return {
    w,
    h,
    left,
    right,
    lum,
    pale,
    fill,
    support,
    area: area / n,
    score: score / h,
    diameter: width / score,
    mass,
  };
}
