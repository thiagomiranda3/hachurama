import { plates } from './pencil-plans.mjs';
import { assist } from './cases.mjs';
import { clamp, smooth } from '../src/engine/focus.ts';
const { sin, cos, abs, min, max, floor, exp } = Math;

// Use the same frozen underdrawing as the ink studies. Paint the broad
// regions by hand-chosen material and direction, finish with the guides.
export function proof(study, sketch, rgb, studySeed) {
  const drawing = assist(study, sketch),
    plan = plates[study.id];
  if (!plan) throw Error('Missing directed color instructions for ' + study.id);
  const w = drawing.w - 2 * drawing.margin,
    h = drawing.h - 2 * drawing.margin;
  const [, , W, H] = study.crop;
  const at = (x, y) =>
    min(W - 1, max(0, floor((x * W) / w))) + W * min(H - 1, max(0, floor((y * H) / h)));
  const schemes = new Float32Array(W * H * 9);
  for (let i = 0; i < W * H; i++) {
    const r = rgb[i * 4],
      g = rgb[i * 4 + 1],
      b = rgb[i * 4 + 2],
      d = 1 - (r * 0.33 + g * 0.57 + b * 0.1) / 255;
    schemes.set(plan(i % W, floor(i / W), r, g, b, d), 9 * i);
  }
  // Separate the colored passes from the underlying drawing's random stream.
  let seed = (studySeed ^ 0x40f616b) >>> 0;
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const strokes = [],
    layers = [];
  for (const [level, spacing, length, width, turn, name] of [
    [0, 4.95, 57, 2.1, 0.18, 'Base'],
    [1, 4.05, 46, 1.58, 0, 'Color'],
    [2, 3.85, 38, 1.27, -0.32, 'Glaze'],
  ]) {
    for (let t = 0; t < h; t += spacing)
      for (let s = 0; s < w; s += spacing) {
        const x = s + random() * spacing,
          y = t + random() * spacing;
        if (x >= w || y >= h) continue;
        const i = at(x, y),
          k = i * 9,
          slot = k + 1 + 2 * level;
        const shadow = schemes[slot + 1];
        if (shadow < 0.02) continue;
        const paper = min(1, min(x, w - x, y, h - y) / (0.061 * min(w, h)));
        const a = schemes[k] + turn + 0.17 * (random() + random() - 1);
        const u = cos(a),
          v = sin(a),
          l = length * (0.45 + random());
        const reach = (sign) => {
          for (let j = 1; j <= 8; j++) {
            const delta = (j * sign * l) / 16;
            const xx = x + u * delta,
              yy = y + v * delta;
            if (xx < 0 || xx >= w || yy < 0 || yy >= h) return (j - 0.86) / 16;
            const b = at(xx, yy);
            const diff = max(...[0, 1, 2].map((c) => abs(rgb[i * 4 + c] - rgb[b * 4 + c])));
            if (schemes[slot] !== schemes[9 * b + 1 + 2 * level] || diff > 76 + 13 * level)
              return (j - 0.52) / 16;
          }
          return 0.5;
        };
        const left = reach(-1),
          right = reach(1);
        const len = l * (left + right);
        if (len < 1.2) continue;
        const curve = (random() - 0.5) * len * 0.071;
        const alpha = clamp(
          (1 -
            exp(
              (-shadow * spacing * spacing) /
                (width * max(0.42 * length, 0.27 * len + 0.73 * length) * 0.72),
            )) *
            (0.75 + random() * 0.52) *
            (0.033 + 0.967 * smooth(paper)),
        );
        if (alpha < 0.012) continue;
        const X = x - left * l * u,
          Y = y - left * l * v;
        strokes.push(
          X,
          Y,
          X + 0.32 * len * u - curve * v,
          Y + 0.32 * len * v + curve * u,
          X + 0.67 * len * u - curve * v * 0.47,
          Y + 0.67 * len * v + curve * u * 0.47,
          X + u * len,
          Y + v * len,
          width * (0.78 + 0.45 * random()),
          alpha,
          schemes[slot],
        );
      }
    layers.push({ name, end: strokes.length / 11 });
  }
  const p = drawing.points;
  for (let i = 0; i < p.length; i += 11) {
    const j = 9 * at((p[i] + p[i + 6]) / 2, (p[i + 1] + p[i + 7]) / 2);
    const override = study.pencilGuides?.[(i - sketch.points.length) / 11];
    if (override !== undefined) {
      p[i + 10] = override;
      continue;
    }
    if (p[i + 10] === 3) {
      p[i + 9] *=
        i >= sketch.points.length
          ? 0.64
          : ['malachite', 'berryfruit', 'jemison', 'copper'].includes(study.id)
            ? 0.36
            : 0.68;
      continue;
    }
    const guide = i >= sketch.points.length;
    p[i + 10] = schemes[j + 7];
    p[i + 8] *= guide ? 0.96 : 1.07;
    p[i + 9] = clamp(p[i + 9] * schemes[j + 8] * (guide ? 0.97 : 0.85));
  }
  const points = new Float32Array(strokes.length + p.length);
  points.set(strokes);
  points.set(p, strokes.length);
  layers.push({ name: 'Structure', end: points.length / 11 });
  return { ...drawing, points, nib: 'colored pencil', layers, count: points.length / 11 };
}
