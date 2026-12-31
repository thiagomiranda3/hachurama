import { calibrated, combineContacts, validContact, type Contact } from './contact.ts';
import { features, traceStats, type Statistics, type Quantiles } from './traces.ts';
import type { Face } from './expression.ts';
import { blur, clamp, smooth } from './focus.ts';
import type { Sketch } from './types.ts';

export type Gesture = {
  width: number;
  pressure: number;
  variation: number;
  slant: number;
  stats?: Statistics;
  contact?: Contact;
  samples?: number;
};
function validStats(stats: Statistics) {
  if (!stats || Object.keys(stats).length !== features.length) return false;
  const limits: Record<keyof Statistics, number> = {
    length: 4e6,
    curve: 1,
    width: 8,
    darkness: 1,
    angle: Math.PI,
    crossings: 100,
    spacing: 1,
    wobble: 6,
  };
  return features.every((name) => {
    const v = stats[name];
    return (
      Array.isArray(v) &&
      v.length === 3 &&
      v.every((n, i) => Number.isFinite(n) && n >= 0 && n <= limits[name] && (!i || v[i - 1] <= n))
    );
  });
}
export function merge(scans: Gesture[]): Gesture {
  if (scans.length && scans.every((g) => g.contact && validGesture(g)))
    return calibrated(combineContacts(scans.map((g) => g.contact!)), scans.length);
  if (!scans.length || scans.some((g) => !g.stats || !validGesture(g)))
    throw Error('Invalid line measurements.');
  const mean = (f: (g: Gesture) => number) =>
    scans.reduce((avg, g, i) => avg + (f(g) - avg) / (i + 1), 0);
  const stats = {} as Statistics;
  for (const name of features)
    stats[name] = [0, 1, 2].map((i) => mean((g) => g.stats![name][i])) as Quantiles;
  return {
    width: mean((g) => g.width),
    pressure: mean((g) => g.pressure),
    slant: mean((g) => g.slant),
    variation: mean((g) => g.variation),
    samples: scans.length,
    stats,
  };
}
export function validGesture(value: Gesture) {
  return (
    value &&
    Object.keys(value).every((k) =>
      ['width', 'pressure', 'slant', 'variation', 'stats', 'samples', 'contact'].includes(k),
    ) &&
    (value.stats === undefined || validStats(value.stats)) &&
    (value.contact === undefined ||
      (!value.stats && value.samples !== undefined && validContact(value.contact))) &&
    (value.samples === undefined ||
      (Number.isSafeInteger(value.samples) && value.samples > 0 && value.samples <= 12)) &&
    [value.width, value.pressure, value.variation, value.slant].every(Number.isFinite) &&
    value.width >= 0.7 &&
    value.width <= 1.4 &&
    value.pressure >= 0.7 &&
    value.pressure <= 1.3 &&
    Math.abs(value.slant) <= 1 &&
    value.variation >= 0 &&
    value.variation <= 1
  );
}
// Estimate local paper illumination before measuring dark line cross sections.
// The original four-value recipe is still supported. Sample positions are discarded.
export function measure(pixels: Uint8ClampedArray, w: number, h: number, detailed = false): Gesture {
  if (w * h * 4 !== pixels.length || w < 24 || h < 24) throw Error('Use a larger scan.');
  const gray = Float32Array.from(
    { length: w * h },
    (_, i) => (pixels[i * 4] * 0.34 + pixels[i * 4 + 1] * 0.57 + pixels[i * 4 + 2] * 0.09) / 255,
  );
  let paper = gray;
  for (const radius of [15, 9, 5]) {
    const average = blur(paper, w, h, radius);
    paper = gray.map((v, i) => Math.max(v, average[i]));
  }
  const strength = gray.map((v, i) => clamp((paper[i] - v - 0.025) / Math.max(0.12, paper[i] - 0.025)));
  return measureStrength(strength, w, h, detailed);
}

// Both direct scans and rectified sheets enter the same line detector here.
export function measureStrength(
  strength: Float32Array,
  w: number,
  h: number,
  detailed = true,
): Gesture {
  if (w * h !== strength.length || w < 24 || h < 24) throw Error('Use a larger scan.');
  const samples: number[] = [],
    widths: number[] = [];
  let angle = 0;
  for (let y = 10; y < h - 10; y++)
    for (let x = 10; x < w - 10; x++) {
      const i = x + y * w,
        s = strength[i];
      if (s < 0.095) continue;
      const horizontal = 2 * s - strength[i - 1] - strength[i + 1];
      const vertical = 2 * s - strength[i - w] - strength[i + w];
      const stride = horizontal > vertical ? 1 : w;
      if (s <= strength[i - stride] || s < strength[i + stride]) continue;
      let width = 1;
      for (const sign of [-1, 1])
        for (let j = 1; j <= 8; j++) {
          if (strength[i + sign * j * stride] < s * 0.46) break;
          width++;
        }
      if (width > 8) continue;
      samples.push(s);
      widths.push(width);
      angle += stride === 1 ? 1 : -1;
    }
  if (samples.length < 80) throw Error('Use a larger, well-lit pen drawing on plain paper.');
  samples.sort((a, b) => a - b);
  widths.sort((a, b) => a - b);
  const at = (q: number) => Math.floor(q * samples.length);
  return {
    width: 0.7 + clamp((widths[at(0.6)] - 0.5) / 4) * 0.7,
    pressure: 0.7 + 0.6 * clamp(samples[at(0.68)] * 1.22),
    variation: clamp(samples[at(0.87)] - samples[at(0.13)]),
    slant: angle / samples.length,
    ...(detailed ? { stats: traceStats(strength, w, h, widths, samples), samples: 1 } : {}),
  };
}
// Bound the whole cubic, including controls. A long stroke that reaches into a
// protected feature must not grow thicker just because its midpoint lies outside.
export function penWeight(points: Float32Array, i: number, face: Face) {
  const { left, right, mouth } = face;
  const d = right.x - left.x;
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (let j = i; j < i + 8; j += 2) {
    x0 = Math.min(x0, points[j]);
    x1 = Math.max(x1, points[j]);
    y0 = Math.min(y0, points[j + 1]);
    y1 = Math.max(y1, points[j + 1]);
  }
  // Measure the gap to a band across eyes, brows and lips. Ease the profile
  // back in over half an eye separation at the hair and jaw.
  const across = Math.max(
    left.x - x1,
    x0 - right.x,
    Math.abs(mouth.x - (x0 + x1) * 0.5) - (x1 - x0) * 0.5 - 0.4 * d,
    0,
  );
  const down = Math.max(Math.min(left.y, right.y) - y1, y0 - mouth.y, 0);
  return smooth((Math.hypot(across, down) / d - 0.46) / 0.54);
}

export function applyGesture(base: Sketch, gesture?: Gesture, amount = 100) {
  if (!gesture || amount <= 0 || base.protectedFace === null) return base;
  const mix = clamp(amount / 100);
  const points = base.points.slice();
  if (gesture.contact) {
    const { deposit, stiffness } = gesture.contact;
    const tipPressure = base.dry ? new Float32Array(base.count) : undefined;
    for (let i = 0; i < points.length; i += 11) {
      const ink = points[i + 9],
        width = points[i + 8];
      if (tipPressure) tipPressure[i / 11] = ink;
      if (points[i + 10] === 3 || ink <= 0.18 || width <= 0.78) continue;
      const len = Math.hypot(points[i + 6] - points[i], points[i + 7] - points[i + 1]);
      const detail =
        smooth((width - 0.78) / 0.42) * smooth((ink - 0.18) / 0.32) * smooth((len - 2.5) / 5);
      const amount = mix * detail * (base.protectedFace ? penWeight(points, i, base.protectedFace) : 1);
      if (amount <= 0) continue;
      const response = 1 - 0.52 * (1 - stiffness / 100) * (1 - ink);
      points[i + 8] = width * (1 + amount * (gesture.width * response - 1));
      points[i + 9] = ink + amount * (clamp((ink * gesture.pressure * deposit) / 100) - ink);
    }
    return { ...base, points, tipPressure };
  }
  const stats = gesture.stats;
  const frequency = stats ? 0.6 + clamp(stats.length[1] / 48) : 1;
  const emphasis = stats ? clamp(stats.curve[1] * 3 + stats.wobble[2] * 0.35) : 0;
  const density = stats ? clamp(stats.crossings[2] / 5) : 0;
  const rhythm = stats ? stats.spacing[1] : 0;
  for (let i = 0; i < points.length; i += 11) {
    if (points[i + 10] === 3) continue;
    const dx = points[i + 6] - points[i],
      dy = points[i + 7] - points[i + 1];
    const alignment = (dy * dy - dx * dx) / (dx * dx + dy * dy || 1);
    const shift = Math.sin((points[i] * 0.75 + points[i + 1] * 0.6) / frequency);
    if (stats) {
      const axis = Math.cos(2 * (Math.atan2(dy, dx) - stats.angle[1]));
      const spread = clamp((stats.width[2] - stats.width[0]) / 6);
      points[i + 8] *= 1 + 0.05 * spread * shift + 0.045 * rhythm * axis;
      points[i + 9] *= 1 + 0.08 * emphasis * shift - 0.045 * density * points[i + 9];
    }
    points[i + 8] *= gesture.width * (1 + alignment * 0.18 * gesture.slant);
    points[i + 9] = clamp(points[i + 9] * gesture.pressure * (1 + shift * 0.26 * gesture.variation));
    const weight = base.protectedFace ? mix * penWeight(points, i, base.protectedFace) : mix;
    if (weight < 1) {
      for (const k of [i + 8, i + 9])
        points[k] = base.points[k] + weight * (points[k] - base.points[k]);
    }
  }
  return { ...base, points };
}
