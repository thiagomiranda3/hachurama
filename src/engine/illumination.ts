import { smooth, sample } from './focus.ts';

const { abs, exp, log, max, min, round, hypot, ceil } = Math;
const field = (n: number) => new Float32Array(n);
const levels = Float64Array.from({ length: 256 }, (_, i) => {
  const c = i / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});
// Minimize the squared distance from a set of gradients, with a small
// screening term to select the additive constant. Natural boundary
// conditions omit the edges that would leave the image. Restrict the
// residual by summing each 2x2 block (the stencil scales by four).
function integrate(b: Float32Array, w: number, h: number) {
  const x = field(b.length);
  function cycle(u: Float32Array, f: Float32Array, W: number, H: number, lambda: number) {
    const direct = W < 5 || H < 5;
    function relax(out?: Float32Array) {
      for (let iteration = 0; iteration < (out ? 1 : direct ? 42 : 4); iteration++) {
        const rev = (iteration & 1) === 1;
        for (let j = 0; j < f.length; j++) {
          const i = rev ? f.length - 1 - j : j,
            a = i % W;
          let value = f[i],
            weight = lambda;
          if (a > 0) {
            value += u[i - 1];
            weight++;
          }
          if (a < W - 1) {
            value += u[i + 1];
            weight++;
          }
          if (i >= W) {
            value += u[i - W];
            weight++;
          }
          if (i + W < f.length) {
            value += u[i + W];
            weight++;
          }
          if (out) out[(a >> 1) + ceil(W / 2) * ((i / W) >> 1)] += value - weight * u[i];
          else u[i] = value / weight;
        }
      }
    }
    relax();
    if (direct) return;
    const cw = ceil(W / 2),
      ch = ceil(H / 2),
      res = field(cw * ch),
      e = field(cw * ch);
    relax(res);
    cycle(e, res, cw, ch, 4 * lambda);
    for (let j = 0, i = 0; j < H; j++)
      for (let k = 0; k < W; k++, i++) {
        u[i] += sample(e, cw, ch, 0.5 * k - 0.25, 0.5 * j - 0.25);
      }
    relax();
  }
  const screen = (0.36 / max(w, h)) ** 2;
  for (let round = 0; round < 5; round++) cycle(x, b, w, h, screen);
  const origin = x.reduce((sum, a) => sum + a, 0) / x.length;
  for (let i = 0; i < x.length; i++) x[i] -= origin;
  return x;
}

export type PhotoBox = readonly [number, number, number, number] | number[];

// Pool linear intensities before comparing color ratios or brightness.
export function sampleLight(
  data: Uint8ClampedArray,
  W: number,
  H: number,
  box: PhotoBox = [0, 0, 1, 1],
  side = 352,
) {
  const [l, t, r, b] = box,
    sw = (r - l) * W,
    sh = (b - t) * H;
  const z = min(side / max(sw, sh), 1);
  const w = max(4, round(sw * z)),
    h = max(4, round(sh * z)),
    n = w * h;
  const light = field(n),
    red = field(n),
    blue = field(n),
    reliable = field(n);
  const sub = min(5, max(1, ceil(1 / z)));
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i++) {
      let R = 0,
        G = 0,
        B = 0;
      for (let iy = 0; iy < sub; iy++)
        for (let ix = 0; ix < sub; ix++) {
          const u = min(W - 1, max(0, Math.floor(l * W + ((x + (ix + 0.5) / sub) * sw) / w)));
          const v = min(H - 1, max(0, Math.floor(t * H + ((y + (iy + 0.5) / sub) * sh) / h)));
          const p = 4 * (u + W * v);
          R += levels[data[p]];
          G += levels[data[p + 1]];
          B += levels[data[p + 2]];
        }
      const sum = R + G + B;
      const lum = (0.2126 * R + 0.7152 * G + 0.0722 * B) / (sub * sub);
      red[i] = R / max(0.000001, sum);
      blue[i] = B / max(0.000001, sum);
      reliable[i] = smooth((lum - 0.001) / 0.009) * (1 - smooth((lum - 0.9) / 0.095));
      light[i] = log(lum + 0.00002);
    }
  return { w, h, light, red, blue, reliable };
}
export type Exposure = ReturnType<typeof sampleLight>;

// Estimate intrinsic layers in linear RGB. A polarizing filter, a grey
// patch and a shadow can all produce indistinguishable luminance steps.
// Use a change of chromaticity as positive evidence of a paint boundary.
// Keep the remaining steps in the illumination estimate and expose the
// ambiguity to the caller. This is a cue, never a license to erase an edge.
export function decompose(...args: Parameters<typeof sampleLight>) {
  const { w, h, light, red, blue, reliable } = sampleLight(...args);
  const n = w * h;
  const boundary = field(n),
    step = field(n),
    rhs = field(n);
  function pair(a: number, b: number) {
    const dr = red[b] - red[a],
      db = blue[b] - blue[a];
    const chroma = hypot(dr, db, dr + db);
    const evidence = smooth((chroma - 0.013) / 0.058) * min(reliable[a], reliable[b]);
    const dl = light[b] - light[a],
      target = (1 - evidence) * dl;
    const edge = smooth((abs(target) - 0.12) / 0.33);
    boundary[a] = max(boundary[a], evidence);
    boundary[b] = max(boundary[b], evidence);
    step[a] = max(step[a], edge);
    step[b] = max(step[b], edge);
    rhs[b] += target;
    rhs[a] -= target;
  }
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i++) {
      if (x > 0) pair(i - 1, i);
      if (y > 0) pair(i - w, i);
    }
  const shading = integrate(rhs, w, h),
    reflectance = field(n);
  for (let i = 0; i < n; i++) {
    reflectance[i] = exp(light[i] - shading[i]);
  }
  return { w, h, light, shading, reflectance, red, blue, boundary, step, reliable };
}
export type Intrinsic = ReturnType<typeof decompose>;
