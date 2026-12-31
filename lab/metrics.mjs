import { multiscale } from './scales.mjs';
// All maps share a coordinate system and use 0 for paper and 1 for solid ink.
function gradients(p, w, h) {
  const x = new Float32Array(p.length),
    y = new Float32Array(p.length),
    a = new Float32Array(p.length);
  for (let j = 1; j < h - 1; j++)
    for (let i = j * w + 1; i < j * w + w - 1; i++) {
      x[i] = p[i + 1] - p[i - 1];
      y[i] = p[i + w] - p[i - w];
      a[i] = Math.hypot(x[i], y[i]);
    }
  return { x, y, a };
}
function distance(a, w, h) {
  const d = Float32Array.from(a, (v) => (v > 0.15 ? 0 : Math.hypot(w, h)));
  for (const s of [1, -1])
    for (let t = 0; t < d.length; t++) {
      const i = s === 1 ? t : d.length - 1 - t,
        x = i % w;
      for (const [dx, dy] of [
        [-s, 0],
        [0, -s],
        [-s, -s],
        [s, -s],
      ]) {
        if (x + dx < 0 || x + dx >= w) continue;
        const j = i + dx + dy * w;
        if (j >= 0 && j < d.length) d[i] = Math.min(d[i], d[j] + (dx && dy ? Math.SQRT2 : 1));
      }
    }
  return d;
}
function structural(a, b, w, h) {
  const values = [];
  for (const block of [4, 8, 16, 32]) {
    let sum = 0,
      count = 0;
    for (let y = 0; y < h; y += block)
      for (let x = 0; x < w; x += block) {
        let u = 0,
          v = 0,
          uu = 0,
          vv = 0,
          uv = 0,
          n = 0;
        for (let j = y; j < Math.min(h, y + block); j++)
          for (let i = j * w + x; i < j * w + Math.min(w, x + block); i++) {
            u += a[i];
            v += b[i];
            uu += a[i] * a[i];
            vv += b[i] * b[i];
            uv += a[i] * b[i];
            n++;
          }
        u /= n;
        v /= n;
        sum +=
          ((2 * u * v + 0.0001) * (2 * (uv / n - u * v) + 0.0009)) /
          ((u * u + v * v + 0.0001) * (uu / n - u * u + vv / n - v * v + 0.0009));
        count++;
      }
    values.push(sum / count);
  }
  return values;
}
export function metrics(a, b, w, h) {
  if (a.length !== w * h || b.length !== a.length) throw RangeError('Unaligned images');
  const g = gradients(a, w, h),
    k = gradients(b, w, h),
    d = distance(g.a, w, h),
    e = distance(k.a, w, h);
  let total = 0,
    err = 0,
    edgeCount = 0,
    gradient = 0,
    norm = 0,
    angle = 0,
    paper = 0,
    saturated = 0,
    ink = 0,
    hitsA = 0,
    hitsB = 0,
    nA = 0,
    nB = 0,
    ax = 0,
    ay = 0,
    bx = 0,
    by = 0,
    weightA = 0,
    weightB = 0;
  const histogram = Array(16).fill(0);
  const cols = Math.ceil(w / 12);
  const tiles = new Float64Array(cols * Math.ceil(h / 12) * 3);
  for (let i = 0; i < a.length; i++) {
    const u = g.a[i],
      v = k.a[i];
    const x = i % w,
      y = Math.floor(i / w);
    const tile = 3 * (Math.floor(x / 12) + Math.floor(y / 12) * cols);
    tiles[tile] += k.x[i] ** 2 - k.y[i] ** 2;
    tiles[tile + 1] += 2 * k.x[i] * k.y[i];
    tiles[tile + 2] += v * v;
    ax += u * x;
    ay += u * y;
    weightA += u;
    bx += v * x;
    by += v * y;
    weightB += v;
    histogram[Math.min(15, Math.floor(b[i] * 16))]++;
    if (u > 0.15) {
      total += e[i];
      edgeCount++;
      nA++;
      if (e[i] <= 1) hitsA++;
    }
    if (v > 0.15) {
      total += d[i];
      edgeCount++;
      nB++;
      if (d[i] <= 1) hitsB++;
    }
    gradient += Math.abs(u - v);
    norm += u + v;
    angle += Math.abs(g.x[i] * k.x[i] + g.y[i] * k.y[i]) / Math.max(1e-9, u, v);
    err += Math.abs(a[i] - b[i]);
    ink += b[i];
    paper += Number(b[i] < 0.04);
    saturated += Number(b[i] > 0.85);
  }
  let directed = 0,
    totalEnergy = 0;
  for (let i = 0; i < tiles.length; i += 3) {
    directed += Math.hypot(tiles[i], tiles[i + 1]);
    totalEnergy += tiles[i + 2];
  }
  const n = w * h,
    recall = nA ? hitsA / nA : 1,
    precision = nB ? hitsB / nB : 1;
  return {
    ssimByWindow: structural(a, b, w, h),
    chamfer: total / (edgeCount || 1),
    fineEdgeF1: (2 * precision * recall) / (precision + recall || 1),
    recall,
    precision,
    msSSIM: multiscale(a, b, w, h),
    histogram,
    coherence: totalEnergy ? Math.min(1, directed / totalEnergy) : 0,
    edgeCentroidShift: Math.hypot(
      ax / (weightA || 1) - bx / (weightB || 1),
      ay / (weightA || 1) - by / (weightB || 1),
    ),
    gradient: 1 - gradient / (norm || 1),
    orientation: norm ? (2 * angle) / norm : 1,
    mae: err / n,
    ink: ink / n,
    paper: paper / n,
    saturation: saturated / n,
  };
}
