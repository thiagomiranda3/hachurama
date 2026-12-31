import type { Region } from './types.ts';
// Estimate geodesic costs from the focus point and the image boundary.
// Downsample so sensor noise does not become a barrier.
export const clamp = (x: number) => Math.min(1, Math.max(0, x));
export const smooth = (t: number) => {
  t = clamp(t);
  return t * t * (3 - 2 * t);
};
export function blur(src: Float32Array, w: number, h: number, r: number) {
  r = Math.max(1, Math.round(r));
  const tmp = new Float32Array(w * h),
    out = new Float32Array(w * h);
  function pass(a: Float32Array, b: Float32Array, W: number, H: number, dx: number, dy: number) {
    const count = 2 * r + 1;
    for (let y = 0; y < H; y++) {
      const p = y * dy;
      let sum = a[p] * (r + 1);
      for (let i = 1; i <= r; i++) sum += a[p + Math.min(W - 1, i) * dx];
      for (let x = 0; x < W; x++) {
        b[p + x * dx] = sum / count;
        sum += a[p + Math.min(W - 1, x + r + 1) * dx] - a[p + Math.max(0, x - r) * dx];
      }
    }
  }
  pass(src, tmp, w, h, 1, w);
  pass(tmp, out, h, w, w, 1);
  return out;
}
export function sample(a: Float32Array, w: number, h: number, x: number, y: number) {
  x = Math.max(0, Math.min(w - 1.001, x));
  y = Math.max(0, Math.min(h - 1.001, y));
  const i = x | 0,
    j = y | 0,
    index = j * w + i,
    u = x - i,
    v = y - j;
  return (
    (a[index] * (1 - u) + a[index + 1] * u) * (1 - v) +
    (a[index + w] * (1 - u) + a[index + w + 1] * u) * v
  );
}
export function isolate(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  { cx = 0.5, cy = 0.5, reach = 1 } = {},
): Region | null {
  const scale = Math.min(1, 292 / Math.max(width, height));
  const w = Math.max(4, Math.round(width * scale)),
    h = Math.max(4, Math.round(height * scale)),
    n = w * h;
  const planes = [0, 1, 2].map(() => new Float32Array(n)),
    count = new Float32Array(n);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const j = Math.floor((y * h) / height) * w + Math.floor((x * w) / width),
        i = 4 * (y * width + x);
      for (let k = 0; k < 3; k++) planes[k][j] += data[i + k];
      count[j]++;
    }
  for (const a of planes) for (let i = 0; i < n; i++) a[i] /= Math.max(1, count[i]);
  const [R, G, B] = planes;
  // A light studio backdrop already provides separation, including thin limbs.
  // Uniform surfaces should not generate artificial outlines.
  if (planes.every((plane) => plane.every((v) => Math.abs(v - plane[0]) < 1))) return null;
  let white = 0,
    total = 0;
  for (let i = 0; i < n; i++) {
    if (i < w || i >= n - w || !(i % w) || i % w === w - 1) {
      total++;
      if (Math.min(R[i], G[i], B[i]) > 238) white++;
    }
  }
  if (white > 0.91 * total && reach === 1 && cx === 0.5 && cy === 0.5) return null;
  const dx = new Float32Array(n),
    dy = new Float32Array(n),
    prior = new Float32Array(n);
  function cost(i: number, j: number) {
    let r = R[i] - R[j],
      g = G[i] - G[j],
      b = B[i] - B[j];
    const y = 0.32 * r + 0.57 * g + 0.11 * b;
    return (
      0.59 + Math.min(210, Math.pow((y * y + 1.5 * ((r - g) ** 2 + (g - b) ** 2)) / 65, 0.75) * 1.8)
    );
  }
  const fg = new Float32Array(n).fill(1e5),
    bg = fg.slice();
  const base = Math.min(w, h);
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i++) {
      if (x > 0) dx[i] = cost(i, i - 1);
      if (y > 0) dy[i] = cost(i, i - w);
      const d =
        Math.hypot(
          ((x / w - cx) * w) / (0.38 * base + 0.05 * w),
          ((y / h - cy) * h) / (0.45 * base + 0.04 * h),
        ) / reach;
      prior[i] = d;
      if (d < 0.27) fg[i] = 0;
      if (!x || !y || x === w - 1 || y === h - 1 || d > 1.66) bg[i] = 0;
    }
  // Chamfer transforms with positive, image-dependent horizontal and vertical costs.
  for (const a of [fg, bg]) {
    for (let k = 0; k < 7; k++) {
      let change = 0;
      for (let i = 0; i < n; i++) {
        let v = a[i];
        if (i % w) v = Math.min(v, a[i - 1] + dx[i]);
        if (i >= w) v = Math.min(v, a[i - w] + dy[i]);
        if (v < a[i]) {
          a[i] = v;
          change++;
        }
      }
      for (let i = n - 1; i >= 0; i--) {
        let v = a[i];
        if ((i + 1) % w) v = Math.min(v, a[i + 1] + dx[i + 1]);
        if (i < n - w) v = Math.min(v, a[i + w] + dy[i + w]);
        if (v < a[i]) {
          a[i] = v;
          change++;
        }
      }
      if (!change) break;
    }
  }
  // Opponent-colour density in the core. Disregard lightness variations more than hue.
  const palette = [];
  const lum = (i: number) => R[i] * 0.3 + G[i] * 0.59 + B[i] * 0.11;
  for (let i = 0; i < n; i += 3) if (prior[i] < 0.34) palette.push([lum(i), R[i] - G[i], G[i] - B[i]]);
  const affinity = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    if (prior[i] > 1.38) continue;
    let total = 0;
    const y = lum(i),
      a = R[i] - G[i],
      b = G[i] - B[i];
    for (let k = 0; k < palette.length; k++) {
      let p = palette[k],
        d = ((p[0] - y) / 42) ** 2 + ((p[1] - a) / 11) ** 2 + ((p[2] - b) / 14) ** 2;
      total += 1 / ((1 + d) * (1 + d));
    }
    affinity[i] = total / Math.max(1, palette.length);
  }
  let mask = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const distance = (bg[i] - fg[i]) / (44 + fg[i] + bg[i]);
    const dx = Math.abs((i % w) - cx * w) / base / reach,
      dy = Math.abs(Math.floor(i / w) - cy * h) / base / reach;
    const spread = dy - dx;
    mask[i] = smooth(
      0.5 +
        3.9 *
          (distance * 0.39 +
            0.83 * (0.69 - prior[i]) +
            0.215 * Math.log((0.004 + affinity[i]) / 0.18) +
            0.42 * spread),
    );
  }
  for (let k = 0; k < 4; k++) {
    const local = blur(mask, w, h, 3);
    for (let i = 0; i < n; i++)
      mask[i] = smooth(0.5 + (local[i] * 0.85 + 0.15 * mask[i] - 0.49) * 1.95);
  }
  // Fill enclosed details such as dark pupils and the mouth.
  const outside = new Uint8Array(n),
    stack = [];
  for (let i = 0; i < n; i++) if (i < w || i >= n - w || !(i % w) || i % w === w - 1) stack.push(i);
  while (stack.length) {
    const i: number = stack.pop()!;
    if (i < 0 || i >= n || outside[i] || mask[i] > 0.54) continue;
    outside[i] = 1;
    stack.push(i - w, i + w);
    if (i % w) stack.push(i - 1);
    if ((i + 1) % w) stack.push(i + 1);
  }
  for (let i = 0; i < n; i++) if (!outside[i]) mask[i] = 1;
  // Only the connected component containing the focus survives.
  const keep = new Uint8Array(n);
  let start = Math.min(h - 1, Math.floor(cy * h)) * w + Math.min(w - 1, Math.floor(cx * w));
  mask[start] = 1;
  stack.push(start);
  while (stack.length) {
    const i: number = stack.pop()!;
    if (i < 0 || i >= n || keep[i] || mask[i] < 0.4) continue;
    keep[i] = 1;
    if (i % w) stack.push(i - 1);
    if ((i + 1) % w) stack.push(i + 1);
    stack.push(i - w, i + w);
  }
  for (let i = 0; i < n; i++) mask[i] = keep[i];
  // Remove narrow bridges and protrusions that often belong to neighbouring objects.
  const core = blur(mask, w, h, 5);
  for (let i = 0; i < n; i++) core[i] = smooth((core[i] - 0.82) * 7);
  const body = blur(core, w, h, 6);
  // Smooth extremes of radial silhouette; protect the local outline in the interior.
  const radial = new Float32Array(180);
  const centerX = cx * w,
    centerY = cy * h;
  for (let k = 0; k < radial.length; k++) {
    const a = (k * Math.PI) / 90,
      dx = Math.cos(a),
      dy = Math.sin(a);
    for (let r = 0; r < base; r++) {
      let x = Math.floor(centerX + dx * r),
        y = Math.floor(centerY + dy * r);
      if (x < 0 || x >= w || y < 0 || y >= h || mask[y * w + x] < 0.4) break;
      radial[k] = r;
    }
  }
  const limit = new Float32Array(180);
  for (let k = 0; k < 180; k++) {
    const rs = [];
    for (let j = -12; j <= 12; j++) rs.push(radial[(k + j + 180) % 180]);
    rs.sort((a, b) => a - b);
    limit[k] = rs[9] + base * 0.008;
  }
  let x0 = w,
    x1 = 0,
    y0 = h,
    y1 = 0;
  for (let i = 0; i < n; i++) {
    const u = (i % w) - centerX,
      v = Math.floor(i / w) - centerY;
    const key = (Math.round((Math.atan2(v, u) * 90) / Math.PI) + 180) % 180;
    mask[i] *= smooth((body[i] - 0.052) * 5) * smooth(0.82 + (limit[key] - Math.hypot(u, v)) / 6);
    if (mask[i] < 0.48) continue;
    const x = i % w,
      y = (i / w) | 0;
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  if ((x1 - x0) * (y1 - y0) > 0.05 * n) {
    // Snap a smooth closed contour to colour edges. Use a dynamic programme
    // over radial offsets, with a robust penalty for rapid changes of radius.
    const N = 480,
      radius = Math.ceil(base * 0.087),
      steps = 2 * radius + 1,
      distances = new Float32Array(N);
    const angle = (i: number) => (i * Math.PI * 2) / N;
    const at = (x: number, y: number) =>
      Math.min(h - 1, Math.max(0, Math.round(y))) * w + Math.min(w - 1, Math.max(0, Math.round(x)));
    for (let i = 0; i < N; i++) {
      const ax = Math.cos(angle(i)),
        ay = Math.sin(angle(i));
      for (let t = 0; t < Math.hypot(w, h); t++) {
        const x = centerX + ax * t,
          y = centerY + ay * t;
        if (x < 0 || x >= w || y < 0 || y >= h || mask[at(x, y)] < 0.4) break;
        distances[i] = t;
      }
    }
    const ref = distances.map((v, i) => {
      let sum = 0;
      for (let j = -7; j <= 7; j++) sum += distances[(i + N + j) % N];
      return (sum / 15) * (1 + 0.125 * Math.sin(2 * angle(i)) ** 4);
    });
    const costs = new Float32Array(steps * N);
    const links = new Int16Array(steps * N);
    for (let i = 0; i < N; i++) {
      const ax = Math.cos(angle(i)),
        ay = Math.sin(angle(i));
      const index = (t: number) => at(centerX + ax * t, centerY + ay * t);
      for (let j = 0; j < steps; j++) {
        const t = ref[i] + j - radius;
        const diff = (delta: number) => {
          const a = index(t - delta),
            b = index(t + delta);
          return Math.hypot(R[a] - R[b], G[a] - G[b], B[a] - B[b]) * 0.577;
        };
        const strength = 0.42 * diff(1) + 0.36 * diff(2) + 0.22 * diff(4);
        const k = i * steps + j;
        costs[k] =
          0.644 * ((j - radius) / radius) ** 2 +
          0.006 * (j - radius) -
          Math.min(1.37, Math.log1p(strength / 12)) -
          (affinity[index(t - 3)] - affinity[index(t + 3)]) * 0.6;
        if (i) {
          let best = Infinity,
            sel = 0;
          for (let l = 0; l < steps; l++) {
            const step = Math.abs(ref[i - 1] + l - ref[i] - j);
            const c = costs[k - j - steps + l] + 0.137 * step + 0.01 * step * step;
            if (c < best) {
              best = c;
              sel = l;
            }
          }
          costs[k] += best;
          links[k] = sel;
        }
      }
    }
    const last = costs.subarray((N - 1) * steps);
    let j = last.indexOf(Math.min(...last));
    for (let i = N - 1; i >= 0; i--) {
      distances[i] = ref[i] + j - radius;
      j = links[i * steps + j];
    }
    x0 = w;
    x1 = 0;
    y0 = h;
    y1 = 0;
    for (let i = 0; i < n; i++) {
      let x = i % w,
        y = Math.floor(i / w),
        u = x - centerX,
        v = y - centerY;
      const k = (Math.round((Math.atan2(v, u) * N) / (2 * Math.PI)) + N) % N;
      const d = (distances[(k + N - 1) % N] + distances[(k + 1) % N] + 2 * distances[k]) / 4;
      mask[i] = smooth((d - Math.hypot(u, v) + 1) / 2);
      if (mask[i] < 0.5) continue;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  }
  mask = blur(mask, w, h, 1);
  return { w, h, mask, box: [x0 / w, y0 / h, (x1 + 1) / w, (y1 + 1) / h] };
}
