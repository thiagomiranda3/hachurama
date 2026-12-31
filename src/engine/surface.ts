import { blur, smooth, sample } from './focus.ts';
import type { Intrinsic } from './illumination.ts';

const { sqrt, abs, sin, cos, atan2, min, max, hypot, round } = Math;
const field = (n: number) => new Float32Array(n);
const soften = (a: Float32Array, w: number, h: number, r: number) =>
  blur(blur(blur(a, w, h, r), w, h, r), w, h, r);

// Treat a patch of log light as a shallow height field. The sign and scale
// of depth cannot be recovered from one photograph. Use projected axes,
// never this proxy to move an outline or infer an occluded surface.
function derivatives(a: Float32Array, w: number, h: number, r: number, scale: number) {
  const n = w * h,
    base = soften(a, w, h, r),
    gx = field(n),
    gy = field(n),
    xx = field(n),
    xy = field(n),
    yy = field(n),
    s = max(1, round(r * 0.63)),
    d = w * s;
  for (let y = s; y < h - s; y++)
    for (let x = s, i = w * y + s; x < w - s; x++, i++) {
      gx[i] = ((base[i + s] - base[i - s]) * scale) / (2 * s);
      gy[i] = ((base[i + d] - base[i - d]) * scale) / (2 * s);
      const f = (scale * scale) / (s * s);
      xx[i] = (base[i + s] + base[i - s] - 2 * base[i]) * f;
      yy[i] = (base[i + d] + base[i - d] - 2 * base[i]) * f;
      xy[i] = (base[i + s + d] - base[i + s - d] - base[i - s + d] + base[i - s - d]) * 0.25 * f;
    }
  return { base, gx, gy, xx, xy, yy };
}

function curvature(d: ReturnType<typeof derivatives>, i: number) {
  const p = d.gx[i],
    q = d.gy[i],
    c = sqrt(1 + p * p + q * q),
    k = 1 / (c * (1 + c));
  // B = (I + vv^T)^(-1/2). B H B / c is symmetric and has
  // the eigenvalues of the shape operator of the local height graph.
  const a = 1 - k * p * p,
    b = -k * p * q,
    e = 1 - k * q * q;
  const x = d.xx[i],
    y = d.xy[i],
    z = d.yy[i];
  const xx = (a * a * x + 2 * a * b * y + b * b * z) / c,
    xy = (a * b * x + (a * e + b * b) * y + b * e * z) / c,
    yy = (b * b * x + 2 * b * e * y + e * e * z) / c;
  const h = xx + yy,
    disc = hypot(xx - yy, 2 * xy);
  const high = (abs(h) + disc) * 0.5,
    low = abs(abs(h) - disc) * 0.5;
  const t = 0.5 * atan2(2 * xy, xx - yy) + (h < 0 ? Math.PI / 2 : 0);
  const u = cos(t),
    v = sin(t);
  const phi = atan2(b * u + e * v, a * u + b * v);
  const confidence = smooth((high - 0.014) / 0.09) * smooth((0.47 - low / (high + 0.00001)) / 0.34);
  return { x: cos(2 * phi), y: sin(2 * phi), confidence };
}

export function surface(input: Intrinsic, separate = true) {
  const { w, h, shading, light, reliable, boundary, step } = input;
  const n = w * h,
    s = max(w, h),
    r = max(2, round(0.016 * s)),
    scale = 0.112 * s;
  const a = separate ? shading : light;
  const fine = derivatives(a, w, h, r, scale),
    broad = derivatives(a, w, h, 2 * r, scale);
  const nx = field(n),
    ny = field(n),
    nz = field(n),
    trust = field(n);
  const bendX = field(n),
    bendY = field(n),
    bend = field(n);
  const barrier = field(n);
  for (let i = 0; i < n; i++) {
    if (separate) barrier[i] = max(step[i], boundary[i], 1 - reliable[i]);
    else {
      // A raw-light control must have no color-based boundary information.
      const delta = max(
        i % w ? abs(a[i] - a[i - 1]) : 0,
        (i + 1) % w ? abs(a[i] - a[i + 1]) : 0,
        i >= w ? abs(a[i] - a[i - w]) : 0,
        i + w < n ? abs(a[i] - a[i + w]) : 0,
      );
      barrier[i] = max(smooth((delta - 0.12) / 0.33), 1 - reliable[i]);
    }
  }
  const nearby = blur(barrier, w, h, r);
  for (let i = 0; i < n; i++) {
    const x = i % w,
      y = (i / w) | 0;
    const rim = smooth((min(x, y, w - 1 - x, h - 1 - y) - r) / (2 * r));
    const usable = rim * (1 - barrier[i]) * (1 - smooth((nearby[i] - 0.005) / 0.18));
    const gx = fine.gx[i],
      gy = fine.gy[i],
      lx = broad.gx[i],
      ly = broad.gy[i];
    const length = hypot(gx, gy),
      other = hypot(lx, ly);
    // Under frontal Lambertian lighting on a round patch the projected
    // length of the normal is |I'|/sqrt(-I I''). Convert that expression
    // to log derivatives. At oblique light or positive curvature of light
    // it is unreliable. Bound the tilt and keep the measured direction.
    const hessian =
      (gx * gx * broad.xx[i] + 2 * gx * gy * broad.xy[i] + gy * gy * broad.yy[i]) /
      max(1e-8, length ** 2);
    const k = -hessian - other * other;
    const local = length / sqrt(1 + length * length);
    const shape = smooth((k - 0.013) / 0.042) * (1 - smooth((length - 0.18) / 0.63));
    const proj = local + shape * (min(0.81, length / sqrt(max(0.001, k))) - local) * 0.32;
    const normalization = proj / max(0.00001, length);
    nx[i] = -gx * normalization;
    ny[i] = -gy * normalization;
    nz[i] = sqrt(max(0, 1 - proj * proj));
    if (!usable) continue;
    const consistent = (gx * lx + gy * ly) / max(0.000001, other * length);
    trust[i] =
      usable *
      smooth((min(length, other) - 0.014) / 0.085) *
      smooth((consistent - 0.6) / 0.36) *
      (1 - smooth((max(length, other) - 1.85) / 1.4));
    const u = curvature(fine, i),
      v = curvature(broad, i);
    const aligned = u.x * v.x + u.y * v.y;
    const m = hypot(u.x + v.x, u.y + v.y);
    // Keep agreement separate from contrast. At an umbilic, or on a
    // plane, there is no stable preferred bend even under good lighting.
    bend[i] =
      usable *
      min(u.confidence, v.confidence) *
      smooth((aligned - 0.42) / 0.53) *
      (1 - smooth((length - 1.8) / 1.5));
    if (m > 0.00001) {
      bendX[i] = (u.x + v.x) / m;
      bendY[i] = (u.y + v.y) / m;
    }
  }
  return {
    w,
    h,
    nx,
    ny,
    nz,
    trust,
    bendX,
    bendY,
    bend,
    base: fine.base,
    barrier,
    gx: fine.gx,
    gy: fine.gy,
    scale,
  };
}
export type Surface = ReturnType<typeof surface>;
export type PathKind = 'normal' | 'principal' | 'isophote';

// Bidirectional integration, followed by cubic Hermite interpolation.
// Reject any unreliable step instead of drawing a bridge over it.
export function trace(d: Surface, kind: PathKind, x: number, y: number, length: number) {
  const { w, h } = d;
  const get = (a: Float32Array, X: number, Y: number) => sample(a, w, h, X, Y);
  const principal = kind === 'principal',
    iso = kind === 'isophote';
  const confidence = principal ? d.bend : d.trust;
  let score = 1;
  function read(X: number, Y: number, tx: number, ty: number) {
    if (X <= 0 || Y <= 0 || X >= w - 1 || Y >= h - 1) return null;
    score = min(score, get(confidence, X, Y));
    if (score < 0.14 || get(d.barrier, X, Y) > 0.2) return null;
    let a = 0,
      b = 0;
    if (principal) {
      const t = 0.5 * atan2(get(d.bendY, X, Y), get(d.bendX, X, Y));
      a = cos(t);
      b = sin(t);
    } else {
      a = get(d.ny, X, Y);
      b = -get(d.nx, X, Y);
      const len = hypot(a, b);
      if (len < 0.006) return null;
      a /= len;
      b /= len;
    }
    if (a * tx + b * ty < 0) {
      a = -a;
      b = -b;
    }
    if ((tx || ty) && a * tx + b * ty < 0.925) return null;
    return { a, b };
  }
  const first = read(x, y, 0, 0);
  if (!first || !(length > 0)) return null;
  const level = get(d.base, x, y),
    steps = max(1, Math.ceil(length / 2.6));
  function branch(direction: number, t: { a: number; b: number }) {
    let X = x,
      Y = y;
    const ds = (length * direction) / (2 * steps);
    for (let j = 0; j < steps; j++) {
      const m = read(X + 0.5 * ds * t.a, Y + 0.5 * ds * t.b, t.a, t.b);
      if (!m) return null;
      X += ds * m.a;
      Y += ds * m.b;
      if (iso) {
        const gx = get(d.gx, X, Y),
          gy = get(d.gy, X, Y);
        const err = get(d.base, X, Y) - level;
        const correction = (d.scale * err) / max(0.000001, gx * gx + gy * gy);
        if (abs(correction) * hypot(gx, gy) > 0.3 * abs(ds)) return null;
        X -= gx * correction;
        Y -= gy * correction;
      }
      const next = read(X, Y, t.a, t.b);
      if (!next) return null;
      t = next;
    }
    return { X, Y, a: t.a, b: t.b };
  }
  const start = branch(-1, first),
    end = branch(1, first);
  if (!start || !end || start.a * end.a + start.b * end.b < 0.71) return null;
  const r = length / 3;
  return {
    points: [
      start.X,
      start.Y,
      start.X + r * start.a,
      start.Y + r * start.b,
      end.X - r * end.a,
      end.Y - r * end.b,
      end.X,
      end.Y,
    ],
    score,
  };
}
