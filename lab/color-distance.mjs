// Reference measurements only. Inputs are display-referred sRGB bytes.
// Keep the same D65 observer and encoding for the photo and both drawings.
// See the color section of docs/PAPER.md for equations and test data.
import { createCanvas } from '@napi-rs/canvas';
const { atan2, hypot, sin, cos, PI, abs, sqrt, cbrt, exp, max, min, round } = Math;
const radians = PI / 180;
const decode = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const linear = Float64Array.from({ length: 256 }, (_, k) => decode(k / 255));
const transfer = (t) => (t > 216 / 24389 ? cbrt(t) : ((24389 / 27) * t + 16) / 116);
export function fromBytes(r, g, b) {
  return fromLinear(linear[r], linear[g], linear[b]);
}
export function fromLinear(r, g, b) {
  // D65, 2-degree observer. Normalize X and Z by the actual matrix
  // row sums so a neutral sample stays exactly on the neutral axis.
  const x = transfer((0.4123907993 * r + 0.3575843394 * g + 0.1804807884 * b) / 0.9504559271);
  const y = transfer(0.2126390059 * r + 0.7151686788 * g + 0.0721923153 * b);
  const z = transfer((0.0193308187 * r + 0.1191947798 * g + 0.9505321522 * b) / 1.0890577507);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
function reach(c) {
  if (c === 0) return 0;
  return 1 / sqrt(1 + (25 / c) ** 7);
}
function angle(x, y) {
  const a = atan2(y, x) / radians;
  return a < 0 ? a + 360 : a;
}
// CIEDE2000, kL = kC = kH = 1. Treat the half-turn boundary after
// floating point conversion explicitly, and skip hue for neutrals.
export function delta2000([l, a, b], [L, A, B]) {
  const mid = 0.5 * (l + L);
  const scale = 1.5 - 0.5 * reach(0.5 * (hypot(a, b) + hypot(A, B)));
  const u = a * scale,
    v = A * scale;
  const first = hypot(u, b),
    second = hypot(v, B),
    chroma = 0.5 * (first + second);
  const x = angle(u, b),
    y = angle(v, B);
  const noHue = !first || !second;
  let turn = noHue ? 0 : y - x;
  const across = abs(turn) > 180 + 1e-11;
  if (across) turn += turn > 0 ? -360 : 360;
  const center = noHue ? x + y : (x + y + (!across ? 0 : x + y < 360 ? 360 : -360)) * 0.5;
  const h = center * radians;
  const T =
    1 -
    0.17 * cos(h - 30 * radians) +
    0.24 * cos(2 * h) +
    0.32 * cos(3 * h + 6 * radians) -
    0.2 * cos(4 * h - 63 * radians);
  const rotation = -2 * reach(chroma) * sin(60 * radians * exp(-(((center - 275) / 25) ** 2)));
  const dL = (L - l) / (1 + (0.015 * (mid - 50) ** 2) / sqrt(20 + (mid - 50) ** 2));
  const dC = (second - first) / (1 + 0.045 * chroma);
  const dH = (2 * sqrt(first * second) * sin((turn * radians) / 2)) / (1 + 0.015 * chroma * T);
  return sqrt(max(0, dL * dL + dC * dC + dH * dH + rotation * dC * dH));
}
function crop(source, area, w, h) {
  const g = createCanvas(w, h).getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(source, ...area, 0, 0, w, h);
  const pixels = g.getImageData(0, 0, w, h).data;
  return Array.from({ length: w * h }, (_, i) => fromBytes(...pixels.subarray(i * 4, i * 4 + 3)));
}
function distance(reference, candidate) {
  let dl = 0,
    dc = 0,
    de = 0,
    ab = 0;
  for (let i = 0; i < reference.length; i++) {
    const u = reference[i],
      v = candidate[i];
    dl += v[0] - u[0];
    dc += hypot(v[1], v[2]) - hypot(u[1], u[2]);
    ab += hypot(v[1] - u[1], v[2] - u[2]);
    de += delta2000(u, v);
  }
  const n = reference.length;
  return { error: de / n, light: dl / n, chroma: dc / n, tint: ab / n };
}
// Each measurement uses the same low-pass crop to suppress small
// registration differences at individual tooth and hatch boundaries.
export function pigmentErrors(s, art, page, reference, source) {
  const [left, top, W, H] = s.crop;
  const result = {};
  for (const [name, [x, y, w, h]] of Object.entries({ thumbnail: s.crop, ...s.windows })) {
    const scale = (name === 'thumbnail' ? 64 : 28) / max(w, h);
    const u = max(1, round(scale * w)),
      v = max(1, round(scale * h));
    const norm = (canvas, margin) => {
      const X = canvas.width / art.w,
        Y = canvas.height / art.h;
      const l = margin * X,
        t = margin * Y;
      const a = (canvas.width - l * 2) / W,
        b = (canvas.height - t * 2) / H;
      return crop(canvas, [l + a * (x - left), t + b * (y - top), a * w, b * h], u, v);
    };
    const render = norm(page, art.margin);
    result[name] = {
      study: distance(norm(reference, art.margin), render),
      photo: distance(norm(source, 0), render),
    };
  }
  return result;
}
