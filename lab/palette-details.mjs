// Diagnostic masks belong to registered windows only. No drawing code
// imports these hue families, thresholds or lightness bounds.
import { createCanvas } from '@napi-rs/canvas';
import { fromBytes } from './color-distance.mjs';

const { hypot, atan2, round, max, cos, PI } = Math;
const families = {
  cosmos: { pollen: [79, 29, 44] },
  snowstar: { pollen: [95, 38, 20] },
  opal: { blue: [258, 55, 6, 47] },
  glassleaf: { aqua: [136, 30, 23], window: [0, 180, 0, 91] },
  lakebird: { flecks: [224, 42, 10, 43] },
  tealwing: { flash: [235, 51, 21, 42] },
  kingblue: { spots: [208, 28, 26, 38] },
  coronet: { crest: [107, 31, 26], white: [0, 180, 0, 91] },
  roma: { seeds: [80, 23, 27, 51] },
  ginger: { eye: [214, 36, 9] },
};
function grid(ctx, canvas, margin, s, art, [x, y, w, h]) {
  const [l, t, W, H] = s.crop;
  const a = (canvas.width * margin) / art.w,
    b = (canvas.height * margin) / art.h;
  const u = (canvas.width - 2 * a) / W,
    v = (canvas.height - 2 * b) / H;
  const { width, height } = ctx.canvas;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(canvas, a + u * (x - l), b + v * (y - t), u * w, v * h, 0, 0, width, height);
  const data = ctx.getImageData(0, 0, width, height).data;
  return Array.from({ length: width * height }, (_, i) =>
    fromBytes(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]),
  );
}
function capture(ref, out, [angle, tolerance, threshold, minimum = 0]) {
  let area = 0,
    detected = 0,
    both = 0,
    intended = 0,
    actual = 0,
    dark = 0,
    edge = 0;
  const C = (q) => hypot(q[1], q[2]);
  const inside = (q) =>
    q[0] >= minimum &&
    C(q) >= threshold &&
    cos(atan2(q[2], q[1]) - (angle * PI) / 180) >= cos((tolerance * PI) / 180);
  for (const [i, p] of ref.entries()) {
    const q = out[i];
    if (inside(p)) {
      area++;
      intended += C(p);
      actual += C(q);
      if (inside(q)) both++;
    }
    if (inside(q)) detected++;
    if (p[0] < 45 && C(p) < 8) {
      dark++;
      if (C(q) > 17) edge++;
    }
  }
  return {
    size: ref.length,
    area,
    detected,
    both,
    intended: intended / max(1, area),
    actual: actual / max(1, area),
    dark,
    edge,
  };
}
export function paletteDetails(s, art, page, reference, source) {
  const details = {};
  for (const [name, mask] of Object.entries(families[s.id] ?? {})) {
    const box = s.windows[name];
    const scale = 48 / max(box[2], box[3]);
    const ctx = createCanvas(round(box[2] * scale), round(box[3] * scale)).getContext('2d');
    const photo = grid(ctx, source, 0, s, art, box);
    const sample = (c) => capture(photo, grid(ctx, c, art.margin, s, art, box), mask);
    details[name] = { drawing: sample(page), study: sample(reference) };
  }
  return details;
}
