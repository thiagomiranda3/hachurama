import { surfaces } from './materials.ts';
import type { Options } from './types.ts';
import { blur, clamp, smooth } from './focus.ts';
import { study } from './framing.ts';

export const profileVersion = 1;
export const profiles = {
  universal: {
    edge: 1,
    texture: 1,
    length: 1,
    width: 1,
    curve: 1,
    density: 1,
    layers: 3,
    glint: 1,
    shadow: 1,
  },
  person: {
    edge: 1,
    texture: 1,
    length: 1,
    width: 1,
    curve: 1,
    density: 1,
    layers: 3,
    glint: 1.01,
    shadow: 1,
  },
  animal: {
    edge: 1,
    texture: 1,
    length: 1,
    width: 1,
    curve: 1,
    density: 1,
    layers: 3,
    glint: 1.02,
    shadow: 1,
  },
  landscape: {
    edge: 0.93,
    texture: 0.9,
    length: 1.22,
    width: 0.88,
    curve: 0.85,
    density: 0.94,
    layers: 3,
    glint: 1,
    shadow: 0.91,
  },
  vehicle: {
    edge: 1.13,
    texture: 0.82,
    length: 1.16,
    width: 1.04,
    curve: 0.63,
    density: 1,
    layers: 3,
    glint: 1.18,
    shadow: 1.04,
  },
  architecture: {
    edge: 1.28,
    texture: 0.71,
    length: 1.32,
    width: 0.95,
    curve: 0.19,
    density: 1,
    layers: 3,
    glint: 0.98,
    shadow: 0.94,
  },
  food: {
    edge: 0.98,
    texture: 1.12,
    length: 0.79,
    width: 1,
    curve: 1.2,
    density: 0.99,
    layers: 3,
    glint: 1.19,
    shadow: 1,
  },
  objects: {
    edge: 1.14,
    texture: 0.84,
    length: 1.05,
    width: 1,
    curve: 0.78,
    density: 1,
    layers: 3,
    glint: 1.04,
    shadow: 1,
  },
  botanical: {
    edge: 1.08,
    texture: 1.12,
    length: 0.82,
    width: 0.88,
    curve: 1.33,
    density: 0.96,
    layers: 3,
    glint: 1,
    shadow: 0.98,
  },
};
export type Subject = keyof typeof profiles;
export const budgets = {
  draft: [760, 0],
  normal: [1376, 0],
  high: [1500, 2],
  artist: [1650, 4],
  master: [1800, 8],
  experimental: [1800, 32],
} as const;
export const finishes = { delicate: 0.74, classic: 1, intense: 1.23 };
export const instruments = {
  ballpoint: [1, 1, 1],
  'dry ballpoint': [1, 1, 1],
  gel: [1.14, 1.15, 0.56],
  fineliner: [0.73, 1.28, 0.28],
  'india ink': [1.48, 1.33, 0.84],
  fountain: [1.22, 1.09, 1.16],
  graphite: [1.48, 0.63, 1.32],
  'colored pencil': [1, 1, 0],
} as const;
export const styles = [
  'realistic',
  'fine hatching',
  'sketch',
  'crosshatching',
  'stipple',
  'engraving',
  'technical',
  'minimal',
  'scribble',
  'hyperreal',
  'continuous',
] as const;
export const choices = {
  subject: ['auto', ...Object.keys(profiles)],
  quality: Object.keys(budgets),
  finish: Object.keys(finishes),
  instrument: Object.keys(instruments),
  style: styles,
};
export const initial = {
  subject: 'universal',
  quality: 'normal',
  finish: 'classic',
  instrument: 'ballpoint',
  style: 'realistic',
} as const;
export type Controls = {
  subject: Subject | 'auto';
  quality: keyof typeof budgets;
  finish: keyof typeof finishes;
  instrument: keyof typeof instruments;
  style: (typeof styles)[number];
};

export function classify(data: Uint8ClampedArray, w: number, h: number): Subject {
  const field = study(data, w, h);
  let green = 0,
    sky = 0,
    skin = 0,
    texture = 0,
    axes = 0,
    strong = 0;
  const n = field.Y.length;
  for (let i = field.w; i < n - field.w; i++) {
    const a = field.A[i],
      b = field.B[i],
      y = field.Y[i];
    if (a < -14 && b > 12) green++;
    if (i < n * 0.4 && b < -15 && a < 0 && y > 65) sky++;
    if (a > 10 && a < 65 && b > 3 && b < 48 && y > 70 && y < 238) skin++;
    if (field.E[i] > 26) texture++;
    if (field.E[i] > 42) {
      strong++;
      const u = Math.abs(field.Y[i + 1] - field.Y[i - 1]),
        v = Math.abs(field.Y[i + field.w] - field.Y[i - field.w]);
      if (Math.max(u, v) > 6 * Math.min(u, v)) axes++;
    }
  }
  if (sky > n * 0.16 && w >= h) return 'landscape';
  if (green > n * 0.36 && texture > n * 0.14) return 'botanical';
  if (strong > n * 0.08 && axes > strong * 0.6) return 'architecture';
  if (skin > n * 0.19 && h > w && field.core > field.sides * 1.5 && texture < n * 0.27) return 'person';
  return 'universal';
}

export function resolve(data: Uint8ClampedArray, w: number, h: number, opts: Partial<Options>) {
  const controls = { ...initial, ...opts };
  const subject = controls.subject === 'auto' ? classify(data, w, h) : controls.subject;
  const profile = { ...profiles[controls.adaptive ? 'universal' : subject] };
  const { style } = controls;
  if (style === 'sketch' || style === 'minimal') profile.layers = 1;
  if (style === 'technical' || style === 'engraving') profile.curve *= 0.18;
  if (style === 'hyperreal') profile.texture *= 1.16;
  const [side, iterations] = budgets[controls.quality];
  return {
    ...controls,
    subject,
    profile,
    side,
    iterations,
    length: (opts.length ?? 1) * profile.length * (style === 'sketch' ? 1.6 : 1),
    detail: (opts.detail ?? 1) * profile.texture,
    ink: (opts.ink ?? 1) * profile.density * finishes[controls.finish],
  };
}

type Fields = {
  fine: Float32Array;
  low: Float32Array;
  flow: Float32Array;
  edge: Float32Array;
  mid: Float32Array;
};
// Pressure changes are continuous. No landmark, subject identity or sample coordinates are stored.
export function finishStrokes(
  p: Float32Array,
  w: number,
  h: number,
  fields: Fields,
  warm: Float32Array,
  settings: ReturnType<typeof resolve>,
  unweighted?: Float32Array,
) {
  const { subject, profile, style, instrument } = settings;
  const [width, deposit, motion] = instruments[instrument];
  const { edge, fine, low, mid, flow } = fields;
  const scale = settings.side / 1376;
  const activity = subject === 'animal' || subject === 'person' ? blur(edge, w, h, 21) : edge;
  const surface = settings.adaptive ? surfaces(fine, warm, w, h, subject) : null;
  let drift = 0;
  for (let j = 0; j < p.length; j += 11) {
    const x = (p[j] + p[j + 6]) / 2,
      y = (p[j + 1] + p[j + 7]) / 2;
    const i =
      Math.max(0, Math.min(h - 1, Math.round(y))) * w + Math.max(0, Math.min(w - 1, Math.round(x)));
    const white = p[j + 10] === 3;
    const strength = smooth(edge[i] * 8),
      dark = fine[i],
      contrast = Math.abs(mid[i] - dark);
    let pressure = white ? profile.glint : 1 + (profile.shadow - 1) * smooth((dark - 0.45) * 2);
    if (!white && subject === 'person') {
      // Keep existing expression lines and suppress only smooth low-frequency shading.
      const ridge = smooth((dark - mid[i]) * 22) * smooth(edge[i] * 14);
      const softShadow =
        smooth((low[i] - 0.16) * 6) * (1 - smooth((low[i] - 0.43) * 5)) * (1 - smooth(activity[i] * 9));
      pressure *= 1 - 0.13 * softShadow * (1 - strength) * (1 - smooth(contrast * 36)) + 0.028 * ridge;
    }
    // Keep the instrument, style and material response when restoring portrait pressure.
    const personWeight = subject === 'person' ? pressure : 1;
    if (!white && subject === 'animal') {
      const texture = smooth((activity[i] - 0.012) * 19 + contrast * 4);
      pressure *= 0.65 + 0.35 * texture;
    }
    if (white && subject === 'animal') pressure *= 1 + smooth((mid[i] - dark) * 8) * 0.025;
    if (surface && !white) pressure *= surface.adjust(x, y, edge[i]);
    const dx = p[j + 6] - p[j],
      dy = p[j + 7] - p[j + 1],
      len = Math.hypot(dx, dy);
    if (style === 'minimal') pressure *= 0.035 + 0.98 * strength;
    if (style === 'sketch') pressure *= 0.49 + 0.43 * strength;
    if (style === 'hyperreal') pressure *= 1.09;
    if (style === 'stipple') {
      const radius = Math.min(2.8, len * 0.38);
      for (let k = 0; k < 4; k++) {
        p[j + k * 2] = x + radius * (k / 1.5 - 1);
        p[j + 1 + k * 2] = y;
      }
      p[j + 8] = radius * 1.32;
      pressure *= 2.4;
    }
    if (style === 'engraving' || style === 'crosshatching') {
      const a = style === 'engraving' ? -1.06 + 0.22 * Math.sin(flow[i]) : (j / 11) % 2 ? 0.62 : -0.92;
      const blend = 1 - strength;
      for (let k = 0; k < 4; k++) {
        const t = (k / 3 - 0.5) * len;
        p[j + 2 * k] += blend * (x + t * Math.cos(a) - p[j + 2 * k]);
        p[j + 2 * k + 1] += blend * (y + t * Math.sin(a) - p[j + 2 * k + 1]);
      }
    }
    if (style === 'technical') pressure *= 0.35 + strength;
    if (style === 'scribble') {
      p[j + 2] -= dy * 0.48;
      p[j + 3] += dx * 0.48;
      p[j + 4] += dy * 0.44;
      p[j + 5] -= dx * 0.44;
    }
    if (
      (!settings.natural || style === 'stipple') &&
      instrument !== 'colored pencil' &&
      instrument !== 'ballpoint' &&
      instrument !== 'dry ballpoint'
    ) {
      const speed = clamp(len / 74),
        tilt = Math.abs(dy) / (len || 1);
      drift = 0.81 * drift + 0.19 * Math.sin(x * 3.4 + y * 0.73 + j);
      p[j + 2] += drift * motion;
      p[j + 5] -= drift * motion;
      pressure *= deposit * (1.12 - 0.2 * speed + 0.08 * drift);
      p[j + 8] *= width * (instrument === 'fountain' ? 0.68 + 0.78 * tilt : 1);
    }
    p[j + 8] *= profile.width * scale;
    if (unweighted) unweighted[j / 11] = clamp((p[j + 9] * pressure) / personWeight);
    p[j + 9] = clamp(p[j + 9] * pressure);
  }
  return surface?.confidence;
}
