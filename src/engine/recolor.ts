// Reassign a pencil to an existing mark. Preserve its endpoints, order,
// pressure, paper recovery, local edit coordinates and sampling budget.
import { pencilMixer } from './pencil-mix.ts';
import { mixerFor } from './color-search.ts';
import type { Sketch } from './types.ts';
import type { BoxChoice, PencilSet } from './pencil-box.ts';
import { clamp, smooth } from './focus.ts';
const { min, max, round, abs, exp, log1p, imul } = Math;
type Strategy = {
  slots?: number;
  metric?: 'ok' | 'rgb';
  strength?: number;
  weight?: number;
  chroma?: number;
  accent?: number;
  suppress?: number;
  line?: number;
  adaptive?: number;
  softness?: number;
  shade?: number;
  rim?: number;
};
const steps = [
  [0, 0.39],
  [0.39, 0.37],
  [0.76, 0.24],
];
function unit(j: number, seed: number) {
  let a = imul(j ^ seed, 0x45d9f3b);
  a = imul(a ^ (a >>> 16), 0x45d9f3b);
  return ((a ^ (a >>> 16)) >>> 0) / 4294967296;
}
type Plan = { stops: { id: number; at: number }[]; dominant: number; line: number };
function plans(set: PencilSet, config: Strategy) {
  const {
    slots = 3,
    metric = 'ok',
    strength = 0.879,
    weight = 0.15,
    chroma = 1.12,
    line = 0.184,
    adaptive = 1,
    shade = 0.695,
    rim = 0.94,
  } = config;
  const original = pencilMixer(),
    mix = mixerFor(set, slots, metric, weight),
    tip = mixerFor(set, 1, metric, weight);
  const cache = new Map<number, Plan>();
  function solve(r: number, g: number, b: number) {
    const c = original(r * 255, g * 255, b * 255);
    const total = max(0.03, c.base + c.coat),
      coverage = 1 - exp(-total);
    const y = r * 0.31 + g * 0.58 + b * 0.11;
    const intensity = max(r, g, b) - min(r, g, b);
    const hot = smooth((intensity - 0.16) / 0.48);
    const warm = smooth((r - g - 0.05) / 0.14) * smooth((g - b + 0.07) / 0.11);
    const complexion = warm * smooth((r - 0.24) / 0.46) * (1 - hot);
    const power =
      strength +
      adaptive * (0.067 * hot - 0.058 * complexion - 0.036 * (1 - hot) * smooth((y - 0.54) / 0.28));
    const target = 1 - (1 - y) * power;
    // Red and yellow tend to dominate isolated low-value accents.
    const quiet = warm * (1 - smooth((intensity - 0.34) / 0.46));
    const low = 1 - smooth((y - 0.16) / 0.49);
    const desaturate = quiet * (0.2 + 0.51 * low);
    const change =
      (chroma * (1 + 0.036 * smooth((intensity - 0.19) / 0.33)) +
        adaptive * (0.133 * hot - 0.071 * complexion)) *
      (1 - shade * desaturate);
    const rr = clamp(target + (r - y) * change),
      gg = clamp(target + (g - y) * change),
      bb = clamp(target + (b - y) * change);
    const { pigments } = mix(rr, gg, bb, coverage);
    let later = 0,
      strongest = -1,
      dominant = 2;
    const stops = [];
    // If a later layer occupies v, the visible fraction of the earlier
    // one is multiplied by 1-v. Invert that relation before stratifying.
    for (let i = pigments.length - 1; i >= 0; i--) {
      const { id, fraction } = pigments[i];
      const at = 1 + log1p(-min(0.9999, later)) / total;
      stops.push({ id, at });
      later += fraction * coverage;
      if (fraction > strongest) {
        strongest = fraction;
        dominant = id;
      }
    }
    const dim = line * (0.67 + 0.33 * y);
    const scale = (1 - adaptive * (0.31 * complexion + 0.13 * (1 - hot))) * (1 - rim * quiet * 0.68);
    const deepen = (c: number) => clamp(y + (c - y) * scale - dim);
    const contour = tip(deepen(r), deepen(g), deepen(b), 1);
    return { stops: stops.reverse(), dominant, line: contour.pigments[0].id };
  }
  return (R: number, G: number, B: number) => {
    const r = round((R * 63) / 255),
      g = round((G * 63) / 255),
      b = round((B * 63) / 255);
    const code = (r << 12) + (g << 6) + b;
    let plan = cache.get(code);
    if (plan === undefined) {
      plan = solve(r / 63, g / 63, b / 63);
      cache.set(code, plan);
    }
    return plan;
  };
}
export function recolor(
  art: Sketch,
  pixels: Uint8ClampedArray,
  W: number,
  H: number,
  settings: BoxChoice & { seed?: number },
  config: Strategy = {},
) {
  if (art.nib !== 'colored pencil') return;
  const { pencilSet = 'original', colorIntensity = 1, seed = 928371 } = settings;
  if (colorIntensity !== 1) art.colorIntensity = colorIntensity;
  if (pencilSet === 'original') return;
  art.pencilSet = pencilSet;
  const plan = plans(pencilSet, config);
  const { accent = 0.58, suppress = 0.68, softness = 0.58 } = config;
  const {
    points: p,
    box: [left, top, right, bottom],
  } = art;
  const dx = ((right - left) * W) / (art.w - 2 * art.margin),
    dy = ((bottom - top) * H) / (art.h - 2 * art.margin);
  const offset = (x: number, y: number) =>
    4 * (max(0, min(W - 1, round(x))) + W * max(0, min(H - 1, round(y))));
  const spread = max(1, round(min(W * (right - left), H * (bottom - top)) / 315));
  let i = 0,
    tiny = 0,
    guard = 0,
    changes = 0;
  for (const layer of art.layers) {
    const tier = ['Base', 'Color', 'Glaze'].indexOf(layer.name);
    for (; i < layer.end * 11; i += 11) {
      if (p[i + 10] === 3) continue;
      const x = (p[i] + p[i + 6]) * 0.5 * dx + left * W - 0.5,
        y = (p[i + 1] + p[i + 7]) * 0.5 * dy + top * H - 0.5;
      const center = offset(x, y);
      const r = pixels[center],
        g = pixels[center + 1],
        b = pixels[center + 2];
      let dr = 0,
        dg = 0,
        db = 0,
        den = 0,
        similar = 0,
        peak = 0,
        flat = 0;
      const u = r - g,
        v = b - g,
        c = u * u + v * v;
      for (let j = 0; j < 8; j++) {
        const step = j % 2 === 0 ? spread : 1;
        const id = offset(
          x + (j < 2 ? step : j < 4 ? -step : 0),
          y + (j < 4 ? 0 : j < 6 ? -step : step),
        );
        const R = pixels[id] - r,
          G = pixels[id + 1] - g,
          B = pixels[id + 2] - b;
        const t = 0.3 * R + 0.58 * G + 0.12 * B;
        const diff = (R - G) ** 2 + (B - G) ** 2;
        const k = max(0, 1 - (t * t + 0.33 * diff) / 3300);
        const weight = k * k;
        dr += weight * R;
        dg += weight * G;
        db += weight * B;
        den += weight;
        if (accent) {
          const h = (R - G) * u + (B - G) * v;
          similar += Number(h > -0.3 * c && abs(t) < 51);
          peak = max(peak, -h);
          flat += Number(h < -0.48 * c);
        }
      }
      const a = softness / (1 + den);
      let R = r + a * dr,
        G = g + a * dg,
        B = b + a * db;
      if (accent && c > 200) {
        const coherent = smooth((similar - 2) / 3);
        const isolated =
          1 - smooth((Math.hypot((p[i] - p[i + 6]) * dx, (p[i + 1] - p[i + 7]) * dy) / spread - 2) / 5);
        const confidence = coherent * isolated * smooth(peak / max(c, 1)) * smooth((c - 200) / 450);
        const support =
          1 - smooth((r - g - 8) / 36) * smooth((g - b + 14) / 22) * (1 - smooth((r - 133) / 62));
        const amount = accent * confidence * support - suppress * (1 - coherent) * smooth(flat / 4);
        if (amount > 0.05) tiny++;
        else if (amount < -0.05) guard++;
        const y = 0.31 * R + 0.58 * G + 0.11 * B;
        R = max(0, min(255, R + (R - y) * amount));
        G = max(0, min(255, G + (G - y) * amount));
        B = max(0, min(255, B + (B - y) * amount));
      }
      const mix = plan(R, G, B);
      const j = unit(i, seed);
      let index = mix.dominant;
      if (tier >= 0) {
        const [first, share] = steps[tier],
          target = first + share * j;
        for (const stop of mix.stops)
          if (target < stop.at) {
            index = stop.id;
            break;
          }
      } else if (j < 0.71 || p[i + 9] > 0.5) index = mix.line;
      changes += Number(index !== p[i + 10]);
      p[i + 10] = index;
    }
  }
  return { tiny, guard, changes };
}
