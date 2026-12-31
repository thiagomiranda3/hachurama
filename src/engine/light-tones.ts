import { tensor, type analyze, type frameData } from './analysis.ts';
import { blur, clamp, sample, smooth } from './focus.ts';
import type { resolve } from './profiles.ts';

// Recover a broad area of light color that collapsed into white during
// exposure normalization. No inferred features or reference geometry.
export function lightTones(
  data: Uint8ClampedArray,
  W: number,
  H: number,
  frame: ReturnType<typeof frameData>,
  { fine, mid, low, edge }: ReturnType<typeof analyze>,
  settings: ReturnType<typeof resolve> & { seed: number },
) {
  const {
    box: [l, t, r, b],
    w,
    h,
    mask,
  } = frame;
  if (Math.min(W * (r - l), H * (b - t)) < 52) return [];
  // Half the standard paper resolution keeps the physical brush spacing
  // comparable across quality levels. Use the same crop as the ink layers.
  const side = Math.max(w, h);
  const nx = Math.max(2, Math.round((w * 688) / side)),
    ny = Math.max(2, Math.round((h * 688) / side)),
    n = nx * ny;
  const color = new Float32Array(n),
    light = new Float32Array(n);
  const marks: number[] = [];
  let amount = 0;
  for (let y = 0, i = 0; y < ny; y++) {
    const row = W * Math.min(H - 1, Math.floor((t + ((b - t) * (y + 0.5)) / ny) * H));
    for (let x = 0; x < nx; x++, i++) {
      const k = 4 * (row + Math.min(W - 1, Math.floor((l + ((r - l) * (x + 0.5)) / nx) * W)));
      const red = data[k],
        green = data[k + 1],
        blue = data[k + 2];
      // A warm light color can be bright in red and blue at once.
      // Suppress ochre, purple, saturated cloth and nearly white paper.
      light[i] = green;
      const rg = red - green,
        warm = rg + Math.min(blue - green, 1.46 * (blue - green));
      if (rg <= 14 || warm <= 26) continue;
      const value =
        smooth((warm - 26) / 36) *
        smooth((rg - 14) / 27) *
        smooth((red - blue + 8) / 22) *
        (1 - 0.29 * smooth((blue - green - 14) / 23) * smooth((166 - green) / 56)) *
        smooth((green - 0.37 * red) / (0.115 * red)) *
        (1 - smooth((red - 232) / 19)) *
        (1 - 0.38 * smooth((rg - 86) / 38)) *
        smooth((red - 94) / 64) *
        (1 - smooth((green - 190) / 41));
      amount += value;
      color[i] = value;
    }
  }
  if (amount < n * 0.00024 || amount > n * 0.04) return marks;
  const area = blur(color, nx, ny, 3),
    surround = blur(area, nx, ny, 35);
  // Fine color controls the core. Local support and the wider ring
  // suppress speckles and global color casts. Keep narrow flashes clear.
  const blended = blur(color, nx, ny, 1),
    value = new Float32Array(n);
  // Exposure clipping turns the brightest details into a single level.
  // Test local brightness in the original green channel as well.
  const average = blur(light, nx, ny, 3);
  let mass = 0;
  for (let i = 0; i < n; i++) {
    if (!color[i] || area[i] < 0.14) continue;
    const k =
      Math.floor(((Math.floor(i / nx) + 0.5) * h) / ny) * w + Math.floor((((i % nx) + 0.5) * w) / nx);
    const v = fine[k],
      peak = Math.max(mid[k] - v, (low[k] - v) * 0.14);
    value[i] =
      (0.49 * color[i] + 0.36 * blended[i] + 0.15 * area[i]) *
      smooth((area[i] - 0.14) / 0.37) *
      smooth((area[i] - surround[i] - 0.02) / 0.26) *
      (0.488 + 0.18 * smooth((v - 0.22) / 0.28)) *
      smooth((0.77 - v) / 0.31) *
      (1 - smooth((peak - 0.021) / 0.062)) *
      (1 - smooth((light[i] - 161) / 38) * smooth((light[i] - average[i] - 4) / 8)) *
      (1 - smooth((edge[k] - 0.085) / 0.14)) *
      mask[k];
    mass += value[i];
  }
  if (mass < 18 || mass > n * 0.009 || !bands(area, value, nx, ny, mass, fine, w, h)) return marks;
  const { X, Y } = tensor(area, nx, ny, 2, 15);
  // Use an independent sequence so no earlier pass moves when toggled.
  let seed = (settings.seed ^ 0x62f82a1) >>> 0;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const point = (x: number, y: number) =>
    x < 0 || y < 0 || x >= nx || y >= ny ? 0 : sample(value, nx, ny, x, y);
  for (let y0 = 0; y0 < ny; y0 += 1.33)
    for (let x0 = 0; x0 < nx; x0 += 1.33) {
      const x = x0 + 1.33 * random(),
        y = y0 + 1.33 * random();
      const i = Math.floor(x) + Math.floor(y) * nx,
        d = point(x, y);
      if (d < 0.04 || random() > 0.79 + 0.21 * d) continue;
      const a =
        0.5 * Math.atan2(Y[i] - 0.046, X[i] + 0.017) +
        0.3 * (random() - 0.5) +
        (random() < 0.2 ? 0.98 + 0.43 * random() : 0);
      const c = Math.cos(a),
        s = Math.sin(a);
      const span = (3.67 + random() * 6.15) * Math.min(1.35, settings.length);
      const bend = (random() - 0.5) * 0.37 * span;
      const u = (z: number) => x + c * z - s * bend * (1 - (z / span) ** 2);
      const v = (z: number) => y + s * z + c * bend * (1 - (z / span) ** 2);
      let left = 0,
        right = 0,
        load = d,
        count = 1;
      // Shorten both ends against the measured color, highlight and edges.
      for (const sign of [-1, 1]) {
        for (let step = 0.8; step <= span; step += 0.8) {
          const m = point(u(sign * step), v(sign * step));
          if (m < Math.max(0.036, d * 0.14)) break;
          load += m;
          count++;
          if (sign < 0) left = step;
          else right = step;
        }
      }
      if (left + right < 3.2) continue;
      const pressure = clamp(((0.24 + 0.42 * random()) * settings.ink * load) / count);
      if (pressure < 0.045) continue;
      for (const z of [-left, (right - 2 * left) / 3, (2 * right - left) / 3, right])
        marks.push((u(z) * w) / nx, (v(z) * h) / ny);
      marks.push(0.62 + random() * 0.66, pressure, random() < 0.68 ? 0 : 1);
    }
  return marks.length < 12 * 11 ? [] : marks;
}

// Keep coherent bands of color. A round patch or an isolated hot pixel
// does not justify a new layer. Directional confidence uses the eigenvalue
// gap of the weighted second moments and is independent of image rotation.
function bands(
  area: Float32Array,
  value: Float32Array,
  w: number,
  h: number,
  mass: number,
  fine: Float32Array,
  W: number,
  H: number,
) {
  const n = w * h;
  const visited = new Uint8Array(n);
  const ids = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    if (visited[i] || area[i] < 0.25) continue;
    ids[0] = i;
    visited[i] = 1;
    let count = 1,
      total = 0,
      energy = 0,
      sx = 0,
      sy = 0,
      sxx = 0,
      syy = 0,
      sxy = 0;
    function add(k: number) {
      if (!visited[k] && area[k] >= 0.25) {
        ids[count++] = k;
        visited[k] = 1;
      }
    }
    for (let j = 0; j < count; j++) {
      const p = ids[j],
        x = p % w,
        y = Math.floor(p / w),
        v = area[p];
      total += v;
      energy += value[p];
      sx += v * x;
      sy += v * y;
      sxx += v * x * x;
      syy += v * y * y;
      sxy += v * x * y;
      if (x > 0) add(p - 1);
      if (x + 1 < w) add(p + 1);
      if (y > 0) add(p - w);
      if (y + 1 < h) add(p + w);
    }
    // One connected band must account for a majority of all eligible
    // color. Scattered patches or clothing across the frame are unsafe.
    if (energy < Math.max(0.00034 * n, mass * 0.55) || count < 0.00155 * n || count > 0.032 * n)
      continue;
    const xx = sxx - (sx * sx) / total,
      yy = syy - (sy * sy) / total,
      xy = sxy - (sx * sy) / total;
    const gap = Math.hypot(xx - yy, 2 * xy),
      axis = gap / (xx + yy + total);
    if (axis < 0.36) continue;
    // A patch of blush on a cheek may be just as pink. Look across the
    // short axis for darker ink on both sides and an actual change in
    // brightness on at least one. Never draw those boundaries.
    const phi = 0.5 * Math.atan2(2 * xy, xx - yy),
      dx = (-Math.sin(phi) * W) / w,
      dy = (Math.cos(phi) * H) / h;
    const spread = Math.sqrt(Math.max(0, (xx + yy - gap) / (2 * total)));
    const span = Math.min(36, Math.max(6, 3.2 * spread));
    let enclosed = 0,
      contrast = 0;
    for (let j = 0; j < count; j++) {
      const k = ids[j],
        load = value[k];
      if (!load) continue;
      const x = (((k % w) + 0.5) * W) / w - 0.5,
        y = ((Math.floor(k / w) + 0.5) * H) / h - 0.5;
      const at = (r: number) => sample(fine, W, H, x + dx * r, y + dy * r);
      const center = at(0);
      let a = 0,
        b = 0,
        steep = 0;
      for (let r = 2; r <= span + 1; r += 1.5) {
        const f = at(r),
          g = at(-r);
        a = Math.max(a, f - center);
        b = Math.max(b, g - center);
        steep = Math.max(steep, f - at(r - 3), g - at(3 - r));
      }
      enclosed += load * Math.min(a, b, 0.25);
      contrast += load * Math.min(steep, 0.25);
    }
    const weight =
      smooth((axis - 0.36) / 0.165) *
      smooth((energy / count - 0.07) / 0.084) *
      smooth((count / n - 0.00155) / 0.00122) *
      smooth((enclosed / energy - 0.029) / 0.035) *
      smooth((contrast / energy - 0.064) / 0.06) *
      (0.57 + 0.43 * smooth((enclosed / energy - 0.059) / 0.128));
    if (weight < 0.06) continue;
    const support = new Float32Array(n);
    for (let j = 0; j < count; j++) support[ids[j]] = weight;
    const fade = blur(support, w, h, 2);
    for (let j = 0; j < n; j++) value[j] *= fade[j];
    return true;
  }
  return false;
}
