import { pencils } from './pigments.ts';
import { clamp, smooth } from './focus.ts';

const { abs, max, min, sqrt, round, log1p } = Math;
const value = (r: number, g: number, b: number) => 0.31 * r + 0.58 * g + 0.11 * b;
const channel = (hex: string, k: number) => parseInt(hex.slice(k, k + 2), 16) / 255;
// A point gives the change from white in value and two opponent axes.
// Ordinary source-over compositing stays linear in these coordinates.
const box = pencils
  .map(([, hex], index) => {
    const r = channel(hex, 1),
      g = channel(hex, 3),
      b = channel(hex, 5);
    const y = value(1 - r, 1 - g, 1 - b),
      u = r - g,
      v = b - g;
    return { index, y, u, v, length: y * y + u * u + v * v, chroma: sqrt(u * u + v * v) };
  })
  .filter((p) => p.index !== 3)
  .sort((a, b) => a.y - b.y);

const pairs = box.flatMap((a, i) =>
  box.slice(i + 1).map((b) => {
    const dot = a.y * b.y + a.u * b.u + a.v * b.v;
    const det = a.length * b.length - dot * dot;
    return { a, b, dot, solve: 1 / max(1e-9, det), line: 1 / (a.length + b.length - 2 * dot) };
  }),
);

// Pick one or two compatible pencils. Test the edges of each triangle too.
// The small hue penalty discourages two bright complements in neutral shadows.
function solve(r: number, g: number, b: number) {
  const tone = value(1 - r, 1 - g, 1 - b);
  const warmth =
    smooth((r - g - 0.022) / 0.061) *
    smooth((g - b + 0.054) / 0.094) *
    smooth((r - 0.41) / 0.33) *
    (1 - smooth((r - g - 0.115) / 0.1));
  const u = (r - g) * 1.15 + 0.028 * warmth,
    v = (b - g) * 1.11 - 0.023 * warmth,
    saturation = sqrt(u * u + v * v);
  const y =
    tone * 0.755 + 0.056 * saturation + 0.061 * Math.sin(tone * Math.PI) * smooth(saturation * 6.6);
  const ceiling = 0.953;
  let first = 24,
    second = 24,
    light = 0,
    dark = 0,
    error = 0;
  let line = 2,
    lineError = Infinity;
  const shadow = min(0.915, 0.334 + 0.677 * tone);
  const weight = min(1, saturation / 0.057);
  for (const p of box) {
    const { index, chroma } = p;
    const similarity = (u * p.u + v * p.v) / max(0.001, chroma * saturation);
    const conflict = (1 - clamp(similarity) * weight) * chroma;
    const neutral = index === 1 || index === 2 || index === 24;
    const prior =
      (0.011 + 0.047 * warmth) * max(0, p.y - y - 0.08) ** 2 +
      0.074 * conflict * conflict +
      0.003 * abs(chroma - saturation) +
      (neutral ? 0 : 0.09 * (1 - weight) ** 2);
    dots[index] = y * p.y + u * p.u + v * p.v;
    cost[index] = prior;
    const shade = (p.y - shadow) ** 2 + (p.u - u * 0.74) ** 2 + (p.v - v * 0.74) ** 2 + prior;
    if (shade < lineError) {
      line = index;
      lineError = shade;
    }
    const alpha = min(ceiling, max(0, dots[index] / p.length));
    const distance = alpha * (alpha * p.length - 2 * dots[index] + prior);
    if (distance < error) {
      error = distance;
      first = second = index;
      light = alpha;
      dark = 0;
    }
  }
  for (const { a, b, dot, solve, line } of pairs) {
    const m = dots[a.index],
      n = dots[b.index];
    let A = (m * b.length - n * dot) * solve;
    let B = (n * a.length - m * dot) * solve;
    if (A + B > ceiling) {
      A = (m - n + ceiling * (b.length - dot)) * line;
      B = ceiling - A;
    }
    if (A <= 0 || B <= 0) continue;
    const distance =
      A * (A * a.length - 2 * m + cost[a.index]) +
      B * (B * b.length - 2 * n + cost[b.index]) +
      2 * A * B * dot;
    if (distance < error) {
      error = distance;
      first = a.index;
      second = b.index;
      light = A;
      dark = B;
    }
  }
  // A later pass covers part of the earlier one. Invert that loss before
  // converting coverage into optical thickness for overlapping lines.
  const base = -log1p(-light / (1 - dark)),
    coat = -log1p(-dark);
  const dominant = light > dark ? first : second;
  return { first, second, base, coat, line, dominant };
}
const dots = new Float64Array(pencils.length),
  cost = new Float64Array(pencils.length);

// The cache is scoped to one drawing. Always solve for the cell center so
// the answer stays independent of stroke order.
export function pencilMixer() {
  const cache = new Map<number, ReturnType<typeof solve>>();
  return (r: number, g: number, b: number) => {
    const a = round((r * 63) / 255),
      d = round((g * 63) / 255),
      e = round((b * 63) / 255);
    const key = a * 4096 + d * 64 + e;
    let mix = cache.get(key);
    if (!mix) {
      mix = solve(a / 63, d / 63, e / 63);
      cache.set(key, mix);
    }
    return mix;
  };
}
