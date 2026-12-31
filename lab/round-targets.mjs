import { decompose } from '../src/engine/illumination.ts';
import { surface, trace } from '../src/engine/surface.ts';
const { cos, sin, hypot, max, min, sqrt, acos, abs, PI } = Math;
const deg = PI / 180;
const sRGB = (x) => 255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);

export function plate(shape = 'cylinder', lamp = 0, spin = 0, w = 224, h = 224) {
  const data = new Uint8ClampedArray(w * h * 4),
    r = Math.min(w, h) * 0.44,
    co = cos(spin * deg),
    si = sin(spin * deg);
  const nx = new Float32Array(w * h),
    ny = nx.slice(),
    nz = nx.slice(),
    valid = nx.slice();
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i++) {
      const u = (x + 0.5 - w * 0.5) / r,
        v = (y + 0.5 - h * 0.5) / r,
        a = u * co + v * si;
      const X = shape === 'sphere' ? u : shape === 'plane' || shape === 'flat' ? 0 : a * co;
      const Y = shape === 'sphere' ? v : shape === 'plane' || shape === 'flat' ? 0 : a * si;
      const Z = sqrt(max(0, 1 - X * X - Y * Y));
      const light =
        shape === 'plane'
          ? 0.48 + 0.19 * u
          : shape === 'flat'
            ? 0.37
            : 0.13 + 0.73 * max(0, sin(lamp * deg) * (X * co + Y * si) + cos(lamp * deg) * Z);
      const b = sRGB(light);
      data.set([b, b, b, 255], 4 * i);
      nx[i] = X;
      ny[i] = Y;
      nz[i] = Z;
      valid[i] = Number(abs(u) < 0.82 && abs(v) < 0.82 && Z > 0.65);
    }
  return { data, w, h, valid, nx, ny, nz, co, si };
}
export function characterize(shape, lamp = 0, spin = 0) {
  const a = plate(shape, lamp, spin);
  const d = surface(decompose(a.data, a.w, a.h));
  let count = 0,
    n = 0,
    b = 0,
    axis = 0,
    tilt = 0,
    err = 0,
    pass = 0,
    peak = 0,
    fail = 0;
  for (let i = 0; i < d.w * d.h; i++) {
    if (!a.valid[i]) continue;
    count++;
    if (d.trust[i] > 0.45) {
      const dot = d.nx[i] * a.nx[i] + d.ny[i] * a.ny[i] + d.nz[i] * a.nz[i];
      tilt += acos(max(-1, min(1, dot))) / deg;
      const r = hypot(d.nx[i], d.ny[i]);
      axis += acos(min(1, abs(d.nx[i] * a.co + d.ny[i] * a.si) / r)) / deg;
      n++;
      if (i % 89 === 0) {
        const x = i % d.w,
          y = Math.floor(i / d.w),
          curve = trace(d, 'isophote', x, y, 19);
        if (!curve) {
          fail++;
          continue;
        }
        const k = drift(d, curve.points, d.base[i]);
        peak = max(peak, k);
        pass++;
      }
    }
    if (d.bend[i] > 0.45) {
      b++;
      err +=
        (0.5 *
          acos(max(-1, min(1, d.bendX[i] * cos(2 * spin * deg) + d.bendY[i] * sin(2 * spin * deg))))) /
        deg;
    }
  }
  return {
    shape,
    lamp,
    spin,
    count,
    trust: n / count,
    axis: n ? axis / n : null,
    normal: n ? tilt / n : null,
    bend: b / count,
    principal: b ? err / b : null,
    pass,
    fail,
    peak,
  };
}
import { sample } from '../src/engine/focus.ts';
function drift(d, p, level) {
  let e = 0;
  for (let j = 0; j <= 16; j++) {
    const t = j / 16,
      b = 1 - t;
    const at = (k) =>
      p[k] * b * b * b + 3 * p[k + 2] * b * b * t + 3 * p[k + 4] * b * t * t + p[k + 6] * t * t * t;
    e = max(e, abs(sample(d.base, d.w, d.h, at(0), at(1)) - level));
  }
  return e;
}

// Known reflectance and illumination, intersecting at right angles.
export function stripes(w, h) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const power = y < 0.5 * h ? 1 : 0.25;
      const material = x < 0.3 * w || x > 0.7 * w ? [0.7, 0.19, 0.09] : [0.045, 0.56, 0.48];
      data.set([...material.map((c) => sRGB(c * power)), 255], 4 * (x + y * w));
    }
  return { data, w, h };
}

// Schematic neutral vessel with a dark opening, body, base and cast shadow.
// Its dimensions and lighting differ from the photographs in the study.
export function pot(w = 292, h = 264) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i++) {
      const u = (x + 0.5) / w - 0.48,
        v = (y + 0.5) / h,
        r = 0.315 - 0.143 * (v - 0.18) ** 2;
      const foot = 0.81 - 0.088 * (u / 0.266) ** 2;
      const rim = Math.hypot(u / 0.315, (v - 0.219) / 0.094);
      const body = Math.abs(u) < r && v > 0.219 && v < foot;
      const ledge = v > 0.61;
      let light = ledge
        ? 0.43 + 0.18 * u - 0.168 * Math.exp(-(((v - 0.808) / 0.062) ** 2 + (u / 0.36) ** 2))
        : 0.108 - 0.08 * u;
      if (body)
        light =
          0.63 -
          0.145 * (u + 0.028) +
          0.137 * v +
          0.041 * Math.cos(8.2 * u) -
          0.042 * Math.sin(12.3 * v);
      if (rim < 1)
        light = rim > 0.886 ? 0.91 : 0.12 + 0.24 * Math.min(1, Math.abs(u) / 0.31) + 0.087 * rim;
      if (body && v > foot - 0.009) light = 0.17;
      const cast = body || rim < 1 ? 0.023 : 0.12;
      data.set([255 * (light + cast * 0.35), 255 * light, 255 * (light - cast), 255], 4 * i);
    }
  return { data, w, h };
}
