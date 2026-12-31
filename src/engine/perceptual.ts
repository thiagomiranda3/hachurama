// Oklab, D65. Channel arguments are encoded sRGB in [0,1]. Conversion
// coefficients from Ottosson, https://bottosson.github.io/posts/oklab/.
const { max, min, cbrt, round } = Math;
export type Triple = [number, number, number];
const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const encoded = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
const decodes = Float64Array.from({ length: 4097 }, (_, j) => linear(j / 4096));
function decode(c: number) {
  const j = min(4096, max(0, c * 4096)),
    i = j | 0;
  return i === 4096 ? 1 : decodes[i] + (j - i) * (decodes[i + 1] - decodes[i]);
}
export function oklab(r: number, g: number, b: number): Triple {
  const R = decode(r),
    G = decode(g),
    B = decode(b);
  const l = cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}
export function srgb(L: number, a: number, b: number): Triple {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    encoded(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    encoded(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    encoded(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}
export function unpack(hex: string): Triple {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
export function chromaHex(hex: string, gain: number) {
  const [L, a, b] = oklab(...unpack(hex));
  let lo = 0,
    hi = gain,
    s = gain;
  // Increase chroma only to the boundary of sRGB at this hue and lightness.
  for (let j = 0; j < 14; j++) {
    const [r, g, b1] = srgb(L, s * a, s * b);
    if (min(r, g, b1) >= -1e-6 && max(r, g, b1) <= 1.000001) {
      lo = s;
      if (j === 0) break;
    } else hi = s;
    s = (hi + lo) * 0.5;
  }
  return (
    '#' +
    srgb(L, lo * a, lo * b)
      .map((x) =>
        round(min(1, max(0, x)) * 255)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}
