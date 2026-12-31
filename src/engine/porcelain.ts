import { blur, clamp, smooth } from './focus.ts';
import { crossSections } from './round-form.ts';
import { loadMap } from './load-map.ts';
import type { Exposure } from './illumination.ts';
import type { Sketch } from './types.ts';

const { hypot, round, abs, floor, min, max, sqrt } = Math;

// Look for a supported interior transition with a sustained pale area
// below it. A weak measurement leaves this column unavailable for tone.
function opening(s: NonNullable<ReturnType<typeof crossSections>>) {
  const { w, h, lum, pale, mass, left, right } = s;
  const global = new Float32Array(h);
  const rows = new Float32Array(w * h);
  const delta = max(2, round(max(w, h) * 0.014));
  for (let y = max(2 * delta, round(0.09 * h)); y < min(h - 4 * delta, round(0.62 * h)); y++) {
    for (
      let x = round(left[y] + 0.12 * (right[y] - left[y]));
      x <= round(right[y] - 0.12 * (right[y] - left[y]));
      x++
    ) {
      const i = y * w + x;
      const lift = lum[i + delta * w] - lum[i - delta * w];
      const body = pale[i + 3 * delta * w] * mass[i + 3 * delta * w];
      const value =
        smooth((lift - 0.04) / 0.225) * (0.4 + 0.6 * body) * smooth((lum[i + delta * w] - 0.45) / 0.18);
      rows[i] = value;
      global[y] += value;
    }
  }
  const envelope = blur(global, 1, h, round(h * 0.045));
  let anchor = 0;
  for (let i = 1; i < h; i++) if (envelope[i] > envelope[anchor]) anchor = i;
  if (envelope[anchor] < 0.009 * w) return null;
  // Choose the nearer lip if the back rim is stronger.
  const first = anchor;
  for (let y = first + round(0.08 * h); y < min(h, first + round(0.24 * h)); y++) {
    if (
      envelope[y] > 0.182 * envelope[first] &&
      envelope[y] > 0.009 * w &&
      (anchor === first || envelope[y] > envelope[anchor])
    )
      anchor = y;
  }
  // Look up the lower border of the opening in matching neighboring columns.
  const lip = new Float32Array(w);
  const width = right[anchor] - left[anchor];
  if (width < 0.16 * w) return null;
  let nearLeft = 0,
    nearRight = 0;
  for (let x = 0; x < w; x++) {
    let peak = 0;
    lip[x] = anchor;
    for (let y = max(delta, anchor - round(h * 0.19)); y < min(h, anchor + round(h * 0.11)); y++) {
      const vote = rows[y * w + x] * (1 - 0.74 * min(1, abs(y - anchor) / (0.18 * h)));
      if (vote > peak) {
        peak = vote;
        lip[x] = y;
      }
    }
    // A second vessel can supply a flank without sharing this lip.
    // Require a substantial rise on both sides of the same opening,
    // excluding narrow glints and allowing a low-contrast interruption.
    const u = (x - left[anchor]) / width;
    if (u < 0.1 || u > 0.9 || abs(lip[x] - anchor) > 0.13 * h) continue;
    const rise = smooth((peak - 0.045) / 0.34);
    if (u < 0.5) nearLeft += rise;
    else nearRight += rise;
  }
  const balance = min(nearLeft, nearRight) / width;
  return {
    balance,
    line: blur(blur(lip, w, 1, round(w * 0.024)), w, 1, round(w * 0.026)),
    anchor,
    height: envelope[anchor] / w,
  };
}

// Locate a short contact shadow by looking for a valley between two
// lighter surfaces. Keep side walls and highlights outside this estimate.
function supportLine(s: NonNullable<ReturnType<typeof crossSections>>, top: number) {
  const { w, h, lum, left, right, mass } = s;
  const d = max(2, round(max(w, h) * 0.019));
  const values = new Float32Array(w * h),
    rows = new Float32Array(h);
  for (let y = max(3 * d, round(top + 0.18 * h)); y < min(h - 3 * d, round(0.91 * h)); y++) {
    const L = round(0.77 * left[y] + 0.23 * right[y]),
      R = round(0.23 * left[y] + 0.77 * right[y]);
    for (let x = L; x <= R; x++) {
      const i = y * w + x;
      const valley = min(lum[i - d * w], lum[i + 2 * d * w]) - lum[i];
      values[i] = smooth((valley - 0.031) / 0.163) * mass[i - 2 * d * w];
      rows[y] += values[i];
    }
  }
  const broad = blur(rows, 1, h, round(0.035 * h));
  let trough = 0;
  for (let i = 1; i < h; i++) if (broad[i] > broad[trough]) trough = i;
  if (broad[trough] < 0.007 * w) return null;
  const line = new Float32Array(w);
  for (let x = 0; x < w; x++) {
    line[x] = trough;
    let peak = 0.15;
    for (let y = max(0, trough - 5 * d); y < min(h, trough + 3 * d); y++) {
      const v = values[x + y * w];
      if (v > peak) {
        peak = v;
        line[x] = y;
      }
    }
  }
  return blur(blur(line, w, 1, d), w, 1, d);
}
// A second silhouette can lie inside the two outer flanks even if both
// objects have a bright rim. Look for a coherent internal boundary all the
// way through the wall. A row of decoration alone cannot sustain a path.
function division(s: NonNullable<ReturnType<typeof crossSections>>, top: number, bottom: number) {
  const { w, h, left, right, lum, pale } = s,
    d = max(2, round(0.014 * max(w, h)));
  const start = max(d, round(top + 0.021 * h)),
    end = min(h - d, round(bottom - 0.028 * h));
  if (end - start < 0.072 * h) return 1;
  let peak = 0;
  const a = blur(lum, w, h, 1),
    inside = blur(pale, w, h, 1);
  let prev = new Float32Array(w),
    next = new Float32Array(w);
  for (let y = start; y < end; y++) {
    const lo = max(d, round(0.79 * left[y] + 0.21 * right[y])),
      hi = min(w - d - 1, round(0.21 * left[y] + 0.79 * right[y]));
    next.fill(0);
    for (let x = lo; x <= hi; x++) {
      const i = y * w + x,
        dx = abs(a[i + d] - a[i - d]),
        dy = abs(a[i + d * w] - a[i - d * w]);
      const dp = abs(inside[i + d] - inside[i - d]);
      const edge = max(
        smooth((dx - 0.046) / 0.093) * smooth((dx - dy * 0.67) / 0.057),
        smooth((dp - 0.23) / 0.5),
      );
      let base = prev[x];
      for (let r = 1; r <= 2; r++) base = max(base, max(prev[x - r], prev[x + r]) - 0.086 * r);
      next[x] = max(0, base + edge - 0.24);
      peak = max(peak, next[x]);
    }
    const swap = prev;
    prev = next;
    next = swap;
  }
  return peak / (0.76 * (end - start));
}
type Grant = { index: number; cost: number };

// Explicit pale objects only. Keep an unmodified fallback for open sky,
// irregular edges, narrow handles and single-sided shadows.
export function porcelain(
  art: Sketch,
  input: Exposure,
  seed: number,
  strength = 1,
  load = 1,
  reach = 1,
) {
  const sections = crossSections(input);
  const stats = {
    area: sections?.area ?? 0,
    flank: sections?.score ?? 0,
    strokes: 0,
    edges: 0,
    reduced: 0,
    adjusted: 0,
  };
  const amount = clamp(strength);
  if (!sections || sections.area < 0.105 || sections.score < 0.12 || !amount) return stats;
  const { left, right, support, mass, lum, pale, w, h } = sections;
  const diameter = sections.diameter;
  const rimGuide = opening(sections);
  if (!rimGuide) return stats;
  Object.assign(stats, {
    opening: rimGuide.anchor / h,
    signal: rimGuide.height,
    balance: rimGuide.balance,
  });
  if (rimGuide.balance < 0.106) return stats;
  const foot = supportLine(sections, rimGuide.anchor);
  Object.assign(stats, { foot: foot?.[w >> 1] });
  const split = division(
    sections,
    rimGuide.anchor,
    foot?.[w >> 1] ?? min(h - 1, rimGuide.anchor + 0.45 * h),
  );
  Object.assign(stats, { split });
  if (split > 0.35) return stats;
  const { margin } = art;
  const W = art.w - 2 * margin,
    H = art.h - 2 * margin;
  const rx = w / W,
    ry = h / H,
    scale = max(W, H) / 1376;
  const cover = loadMap(art, w, h);
  const p = art.points,
    donors: Grant[] = [];
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const approx = blur(lum, w, h, 1);
  const quiet = new Float32Array(w * h),
    deficit = new Float32Array(w * h);
  for (let y = 2; y < h - 2; y++)
    for (let i = w * y + 2; i < w * y + w - 2; i++) {
      const slope = hypot(approx[i + 2] - approx[i - 2], approx[i + 2 * w] - approx[i - 2 * w]);
      quiet[i] = 1 - smooth((slope - 0.034) / 0.11);
      const x = i % w;
      const side = min(x - left[y], right[y] - x) / diameter;
      const trim = 1 - smooth((side - 0.013) / 0.17);
      const proximity = foot ? (foot[x] - y) / diameter : 0.5;
      const depth = smooth((0.21 - proximity) / 0.2) * smooth((proximity + 0.028) / 0.05);
      const residual =
        (0.036 +
          0.39 * max(0, 0.91 - lum[i]) ** 1.06 +
          0.084 * trim +
          0.136 * depth -
          cover[i] * 0.91) *
        smooth((proximity + 0.017) / 0.054);
      deficit[i] =
        max(0, residual) *
        mass[i] *
        quiet[i] *
        smooth((lum[i] - 0.34) / 0.17) *
        smooth((y - rimGuide.line[x] - 2) / (0.03 * h));
    }
  let potential = 0;
  for (const v of deficit) potential += v;
  const room = potential / (sections.area * w * h);
  Object.assign(stats, { room });
  if (room < 0.024) return stats;
  let start = 0;
  for (const layer of art.layers) {
    const shade = layer.name === 'Texture' || layer.name === 'Shadows';
    const line = layer.name === 'Structure' || layer.name === 'Finish';
    if (shade || line)
      for (let j = start; j < layer.end; j++) {
        const i = 11 * j;
        if (p[i + 10] === 3 || p[i + 9] <= 0.001) continue;
        const u = (p[i] + 3 * (p[i + 2] + p[i + 4]) + p[i + 6]) / 8,
          v = (p[i + 1] + 3 * (p[i + 3] + p[i + 5]) + p[i + 7]) / 8;
        const x = round(u * rx),
          y = round(v * ry),
          z = x + w * y;
        if (x <= 1 || y <= 1 || x >= w - 2 || y >= h - 2) continue;
        const initial = p[i + 9];
        const side = max(left[y] - x, x - right[y]);
        const rim = smooth((side - 3) / (0.14 * diameter));
        const peripheral = smooth((hypot((x / w - 0.5) * 1.22, y / h - 0.47) - 0.31) / 0.27);
        const around = 1 - smooth((side - 0.075 * diameter) / (0.27 * diameter));
        const attached =
          max(
            around * smooth((lum[z] - 0.25) / 0.19),
            smooth((y / h - 0.091) / 0.09) *
              smooth((0.54 - y / h) / 0.078) *
              smooth((0.35 * diameter - side) / (0.09 * diameter)),
          ) *
          (1 - smooth((y / h - 0.64) / 0.13));
        const external = max(rim * 0.75, peripheral) * (1 - mass[z]) * (1 - 0.94 * attached);
        if (shade && mass[z] > 0.075 && y > rimGuide.line[x]) {
          p[i + 9] *=
            1 - 0.53 * mass[z] * quiet[z] * smooth((y - rimGuide.line[x]) / (0.04 * h)) * amount;
        }
        if (external > 0.1 && cover[z] > 0.021) {
          const before = p[i + 9];
          const weight = external * (0.42 + 0.58 * quiet[z]) * (line ? 0.46 : 0.72);
          p[i + 9] *= 1 - weight * amount;
          stats.reduced++;
          if (shade && external > 0.62 && attached < 0.1 && quiet[z] > 0.51 && cover[z] > 0.09) {
            const size = hypot(p[i] - p[i + 6], p[i + 1] - p[i + 7]) * p[i + 8];
            donors.push({ index: i, cost: (before * size * (1.16 - weight)) / (cover[z] + 0.25) });
          }
        }
        if (initial !== p[i + 9]) stats.adjusted++;
      }
    start = layer.end;
  }
  donors.sort((a, b) => a.cost - b.cost || a.index - b.index);
  const budget = min(donors.length, floor(art.count * 0.064 * amount));
  const index = (x: number, y: number) =>
    min(w - 1, max(0, round(x))) + w * min(h - 1, max(0, round(y)));
  const spend = (points: number[], width: number, alpha: number, hatching = false) => {
    const j = donors[stats.strokes + stats.edges].index;
    for (let i = 0; i < 8; i += 2) {
      p[j + i] = (points[i] + 0.5) / rx - 0.5;
      p[j + i + 1] = (points[i + 1] + 0.5) / ry - 0.5;
    }
    p[j + 8] = width * scale;
    p[j + 9] = clamp(alpha * load);
    p[j + 10] = rand() < 0.76 ? 0 : 1;
    if (art.tipPressure) art.tipPressure[j / 11] = p[j + 9];
    if (art.toneMix) art.toneMix[j / 11] = hatching ? 1 : 0;
  };
  // Only follow actual local transitions. A flank on the bright side of a
  // reflection is not sufficient evidence to draw a line across the light.
  for (let side = 0; side < 2; side++)
    for (let Y = 5; Y < h - 5 && stats.edges < budget * 0.105; Y++) {
      if (
        (foot && Y > foot[round((side === 0 ? left : right)[Y])] + 1) ||
        support[Y] < 0.105 ||
        Y < rimGuide.anchor - 0.035 * h
      )
        continue;
      const seam = side === 0 ? left : right;
      let x = round(seam[Y]),
        best = 0;
      for (let t = -4; t <= 4; t++) {
        const k = index(seam[Y] + t, Y);
        if (k % w < 3 || k % w >= w - 3) continue;
        const z = abs(approx[k + 2] - approx[k - 2]) * (1 - 0.09 * abs(t));
        if (z > best) {
          best = z;
          x = k % w;
        }
      }
      const i = index(x, Y),
        inside = i + (side === 0 ? 5 : -5);
      // In the lower transition, stop where an unrelated bright streak
      // would turn away from the converging sides and into the support.
      const inward = side === 0 ? 1 : -1;
      if (foot && Y > foot[w >> 1] - 0.21 * diameter) {
        const advance = (seam[Y + 4] - seam[Y - 4]) * inward;
        if (advance < 0.22 || Y > foot[w >> 1] - 0.043 * diameter) continue;
      }
      if (best < 0.021 || cover[i] > 0.25 || pale[inside] < 0.54 || lum[i] > 0.905) continue;
      const tangent = (seam[Y + 4] - seam[Y - 4]) * 0.125;
      const slope = (approx[i - 2 * w] - approx[i + 2 * w]) / (approx[i + 2] - approx[i - 2]);
      if (!Number.isFinite(slope) || abs(slope - tangent) > 0.42) continue;
      const above = index(x - 3 * tangent, Y - 3),
        below = index(x + 3 * tangent, Y + 3);
      const a = approx[above + 2] - approx[above - 2],
        b = approx[below + 2] - approx[below - 2];
      if (a * b <= 0 || min(abs(a), abs(b)) < 0.014) continue;
      const len = 2.82 + rand() * 2.71;
      const points = [];
      for (const r of [-1, -0.33, 0.33, 1]) {
        const dy = r * len;
        points.push(x + dy * (0.56 * slope + 0.44 * tangent) + rand() * 0.36 - 0.18, Y + dy);
      }
      if (points[0] < 1 || points[6] > w - 2 || points[0] > w - 2 || points[6] < 1) continue;
      spend(points, 0.92 + 0.48 * rand(), (0.25 + 0.34 * rand()) * smooth(best / 0.054));
      stats.edges++;
    }
  let need = 0;
  const cdf = new Float64Array(w * h);
  for (let i = 0; i < w * h; i++) cdf[i] = need += deficit[i];
  const goal = min(budget - stats.edges, floor((need / (rx * ry * 2.9)) * amount));
  // The tangent of a shallow family of cross sections turns upward near
  // each edge. Preserve irregular short entries. Vary curvature as well as
  // width to avoid a printed pattern on the glaze.
  for (let j = 0; j < goal * 4 && stats.strokes < goal; j++) {
    let a = 0,
      b = cdf.length - 1;
    const value = rand() * need;
    while (a < b) {
      const m = (a + b) >> 1;
      if (cdf[m] < value) a = m + 1;
      else b = m;
    }
    if (deficit[a] < 0.002) continue;
    const x = (a % w) + rand() - 0.5,
      y = floor(a / w) + rand() - 0.5;
    const k = round(y);
    const half = (right[k] - left[k]) * 0.5,
      center = 0.5 * (right[k] + left[k]);
    const t = (x - center) / max(1, half);
    if (abs(t) > 0.986) continue;
    const slope = (-0.34 * t) / sqrt(max(0.09, 1 - t * t)) + 0.059 * (rand() + rand() - 1);
    const bend = ((0.19 + rand() * 0.26) / max(1, half)) * (1 + 0.69 * t * t);
    const span = (rx * scale * reach * (21 + rand() * 36)) / hypot(1, slope);
    let valid = true;
    const points = [];
    for (const r of [-1, -1 / 3, 1 / 3, 1]) {
      const X = x + span * r,
        Y =
          y +
          slope * span * r -
          bend * span * span * (abs(r) > 0.9 ? 0.5 : -1 / 6) +
          rand() * 0.22 -
          0.11;
      const i = index(X, Y);
      if (
        (foot && Y > foot[round(X)] + 1) ||
        Y < rimGuide.line[round(X)] + 1 ||
        mass[i] < 0.094 ||
        quiet[i] < 0.43 ||
        abs(lum[i] - lum[a]) > 0.086 ||
        cover[i] > 0.19
      )
        valid = false;
      points.push(X, Y);
    }
    if (!valid) continue;
    spend(
      points,
      0.84 + 0.39 * rand(),
      (0.042 + 0.065 * rand()) * (0.64 + 0.36 * smooth(deficit[a] / 0.059)),
      true,
    );
    stats.strokes++;
  }
  return stats;
}
