import { clamp, smooth } from './focus.ts';

type Point = { x: number; y: number };
export interface Face {
  left: Point;
  right: Point;
  mouth: Point;
  confidence: number;
}
// Three patches of observed contrast are required. A low score disables anatomical weighting.
// Coordinates are estimates for protection only. They are never converted into strokes.
export function locate(fine: Float32Array, w: number, h: number): Face | null {
  const z = Math.max(1, Math.ceil(Math.max(w, h) / 216)),
    W = Math.floor(w / z),
    H = Math.floor(h / z);
  if (Math.min(W, H) < 32) return null;
  const stride = W + 1,
    total = new Float64Array(stride * (H + 1));
  for (let y = 0; y < H; y++) {
    let row = 0;
    for (let x = 0; x < W; x++) {
      let sum = 0;
      for (let v = 0; v < z; v++) for (let u = 0; u < z; u++) sum += fine[(y * z + v) * w + x * z + u];
      row += sum / (z * z);
      total[(y + 1) * stride + x + 1] = total[y * stride + x + 1] + row;
    }
  }
  function mean(x: number, y: number, rx: number, ry: number) {
    const l = Math.max(0, Math.round(x - rx)),
      r = Math.min(W, Math.round(x + rx) + 1);
    const t = Math.max(0, Math.round(y - ry)),
      b = Math.min(H, Math.round(y + ry) + 1);
    if (r <= l || b <= t) return 0;
    return (
      (total[b * stride + r] - total[b * stride + l] - total[t * stride + r] + total[t * stride + l]) /
      ((r - l) * (b - t))
    );
  }
  const spot = (x: number, y: number, d: number) => {
    const dark = mean(x, y, d * 0.115, d * 0.042);
    const cheek = mean(x, y + d * 0.21, d * 0.19, d * 0.096);
    const lid = mean(x, y - d * 0.115, d * 0.15, d * 0.038);
    const brow = mean(x, y - d * 0.22, d * 0.17, d * 0.049);
    return 0.58 * (dark - cheek) + 0.34 * (dark - lid) + 0.08 * (brow - lid);
  };
  let best = 0.162,
    face: Face | null = null;
  for (
    let d = Math.max(9, Math.floor(Math.max(W, H) * 0.135));
    d <= Math.min(W * 0.48, H * 0.5);
    d += Math.max(2, Math.round(d * 0.09))
  ) {
    const step = Math.max(1, Math.round(0.05 * d));
    for (let y = Math.round(0.35 * d); y < H - 1.12 * d; y += step) {
      for (let x = Math.round(0.4 * d); x < W - 1.4 * d; x += step) {
        const a = spot(x, y, d);
        if (a < 0.073) continue;
        for (const tilt of [-0.16, -0.08, 0, 0.08, 0.16]) {
          const yy = y + tilt * d,
            b = spot(x + d, yy, d);
          if (b < 0.073) continue;
          const bridge = mean(x + d * 0.5, (y + yy) / 2, 0.13 * d, 0.1 * d);
          const eyes = (mean(x, y, d * 0.115, d * 0.05) + mean(x + d, yy, d * 0.115, d * 0.05)) / 2;
          if (eyes - bridge < 0.045) continue;
          let mouthScore = 0,
            mx = 0,
            my = 0;
          for (const dy of [0.72, 0.78, 0.84, 0.9, 0.96, 1.02]) {
            for (const shift of [-0.14, 0, 0.14]) {
              const px = x + d * (0.5 + shift - tilt * dy),
                py = (y + yy) / 2 + dy * d;
              const band = mean(px, py, d * 0.27, d * 0.046);
              const upper = mean(px, py - 0.18 * d, d * 0.21, d * 0.082);
              const lower = mean(px, py + 0.14 * d, d * 0.21, d * 0.075);
              const sides =
                (mean(px - 0.25 * d, py, 0.074 * d, 0.06 * d) +
                  mean(px + 0.25 * d, py, 0.074 * d, 0.06 * d)) *
                0.5;
              const contrast =
                0.44 * band +
                0.56 * sides -
                0.5 * (upper + lower) -
                Math.abs(shift) * 0.2 -
                0.36 * Math.abs(dy - 0.86);
              if (contrast > mouthScore) {
                mouthScore = contrast;
                mx = px;
                my = py;
              }
            }
          }
          if (mouthScore < 0.026) continue;
          // Require comparable structure on both sides. Suppress one-sided occlusions.
          let mismatch = 0;
          for (const vertical of [-0.36, -0.17, 0.06, 0.27, 0.48, 0.69]) {
            for (const horizontal of [-0.23, 0, 0.23]) {
              const l = mean(x + d * horizontal, y + d * vertical, d * 0.11, d * 0.08);
              const r = mean(x + d - d * horizontal, yy + d * vertical, d * 0.11, d * 0.08);
              mismatch += Math.abs(l - r);
            }
          }
          if (mismatch / 18 > 0.19) continue;
          const score =
            0.47 * Math.min(a, b) +
            0.19 * (a + b) +
            0.2 * (eyes - bridge) +
            0.24 * mouthScore -
            0.15 * Math.abs(a - b) -
            0.04 * Math.abs(tilt) -
            (0.38 * mismatch) / 18;
          if (score <= best) continue;
          best = score;
          const point = (u: number, v: number) => ({ x: (u + 0.5) * z, y: (v + 0.5) * z });
          face = {
            left: point(x, y),
            right: point(x + d, yy),
            mouth: point(mx, my),
            confidence: smooth((score - 0.14) / 0.24),
          };
        }
      }
    }
  }
  if (!face || face.confidence <= 0.58) return null;
  // Reject an unbroken shadow below the proposed mouth. It may be facial hair
  // or a dark object alongside the face. Do not search for a substitute.
  const separation = (face.right.x - face.left.x) / z;
  const mx = face.mouth.x / z - 0.5,
    my = face.mouth.y / z - 0.5;
  const lip = mean(mx, my, 0.18 * separation, 0.04 * separation);
  const below = mean(mx, my + 0.1 * separation, 0.18 * separation, 0.045 * separation);
  return lip - below > 0.035 ? face : null;
}

// Continuous protection, not discrete ink strengths. No left-right mirroring.
export function importance(face: Face, x: number, y: number) {
  const { left, right, mouth } = face,
    d = right.x - left.x,
    tilt = (right.y - left.y) / d;
  const local = (p: Point, u: number, v: number, a: number, b: number) => {
    const dx = (x - p.x) / d - u,
      dy = (y - p.y) / d - v - tilt * dx;
    return Math.exp(-((dx / a) ** 2 + (dy / b) ** 2));
  };
  const center = { x: (left.x + right.x) * 0.5, y: (left.y + right.y) * 0.5 };
  const eye = (p: Point) => Math.max(local(p, 0, 0, 0.29, 0.107), 0.9 * local(p, 0, -0.24, 0.34, 0.11));
  const boundary = Math.abs(
    Math.hypot((x - center.x) / d, (y - center.y - 0.08 * d) / (d * 1.28)) - 1.03,
  );
  return Math.max(
    0.15,
    eye(left),
    eye(right),
    0.95 * local(mouth, 0, 0, 0.46, 0.155),
    0.85 * local(center, 0, 0.47, 0.27, 0.23),
    0.8 * Math.exp(-((boundary / 0.12) ** 2)),
    0.5 * local(center, 0, -0.82, 0.94, 0.41),
    0.3 * local(center, 0, 1.65, 0.92, 0.38),
  );
}

export function estimate(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  box: number[],
  W: number,
  H: number,
) {
  const gray = Float32Array.from(
    { length: w * h },
    (_, i) => 1 - (0.34 * data[i * 4] + 0.57 * data[i * 4 + 1] + 0.09 * data[i * 4 + 2]) / 255,
  );
  const face = locate(gray, w, h);
  if (!face) return null;
  const [l, t, r, b] = box;
  const adjust = (p: Point) => ({ x: (W * (p.x / w - l)) / (r - l), y: (H * (p.y / h - t)) / (b - t) });
  const aligned = {
    left: adjust(face.left),
    right: adjust(face.right),
    mouth: adjust(face.mouth),
    confidence: face.confidence,
  };
  if (
    [aligned.left, aligned.right, aligned.mouth].some((p) => p.x < 0 || p.x > W || p.y < 0 || p.y > H)
  )
    return null;
  return aligned;
}
// Blend only the pressure channel, using the pre-refinement geometry and local evidence.
export function preserve(
  p: Float32Array,
  original: Float32Array,
  face: Face,
  w: number,
  h: number,
  edge: Float32Array,
  fine: Float32Array,
  mid: Float32Array,
) {
  const d = face.right.x - face.left.x,
    cx = (face.right.x + face.left.x) / 2,
    cy = (face.right.y + face.left.y) / 2;
  for (let j = 0; j < p.length; j += 11) {
    const x = (p[j] + p[j + 6]) * 0.5,
      y = (p[j + 1] + p[j + 7]) * 0.5;
    const dx = (x - cx) / d,
      dy = (y - cy) / d;
    if (Math.abs(dx) > 1.4 || dy < -1.4 || dy > 1.6) continue;
    const area = 1 - smooth((Math.hypot(dx, dy * 0.78) - 0.74) / 0.58);
    const idx =
      Math.min(w - 1, Math.max(0, Math.round(x))) + Math.min(h - 1, Math.max(0, Math.round(y))) * w;
    const priority = importance(face, x, y);
    const evidence = smooth(7 * edge[idx] + Math.abs(fine[idx] - mid[idx]) * 21);
    const protect = Math.max(evidence, priority);
    const a = p[j + 9],
      before = original[j / 11];
    const shadow = smooth((fine[idx] - 0.05) * 6) * (1 - smooth((fine[idx] - 0.57) * 4));
    const under = (eye: Point) =>
      Math.exp(-(((x - eye.x) / (0.29 * d)) ** 2 + ((y - eye.y - 0.21 * d) / (0.145 * d)) ** 2));
    const cheek = Math.max(under(face.left), under(face.right));
    const forehead = Math.exp(-((dx / 0.53) ** 2 + ((dy + 0.56) / 0.19) ** 2));
    const tint =
      1 - (0.3 * cheek + 0.21 * forehead) * face.confidence * (1 - protect) * (0.7 + 0.3 * shadow);
    const lock = Math.max(area, smooth((priority - 0.6) / 0.22));
    p[j + 9] = p[j + 10] === 3 || priority >= 0.82 ? before : clamp((a + (before - a) * lock) * tint);
  }
}
