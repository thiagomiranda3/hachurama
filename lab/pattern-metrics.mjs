import { sample } from '../src/engine/focus.ts';

// The first two names denote fields chosen for lightening. All other
// rectangles are diagnostics on the subject or an unrelated texture.
const earlier = {
  bicycle: {
    field: [19, 22, 592, 84],
    field2: [14, 124, 81, 185],
    bar: [250, 169, 132, 19],
    seat: [356, 134, 77, 28],
    fork: [192, 185, 56, 106],
    frame: [329, 271, 156, 43],
    wheel: [126, 218, 144, 150],
    rim: [272, 260, 28, 78],
  },
  flight: {
    field: [21, 16, 179, 174],
    field2: [312, 9, 147, 53],
    sign: [250, 138, 92, 57],
    seam: [130, 128, 229, 12],
    stairs: [402, 231, 196, 134],
    rail: [392, 131, 128, 81],
  },
  ivy: { wheel: [27, 313, 179, 95], frame: [216, 261, 199, 20], foliage: [484, 31, 101, 192] },
  corner: { subject: [112, 118, 356, 252] },
  arcade: { subject: [54, 112, 315, 439] },
  landing: { rails: [106, 30, 335, 314] },
};
export const patternWindows = (item) =>
  earlier[item.id] ?? (item.group?.startsWith('pattern-') ? item.windows : undefined);

// Sample actual spokes between the hub and the rim. Coordinates were
// measured on a larger source crop (the tires are outside the samples).
// A joint that is light on one side only is a poor match to a dark wire.
const wires = [
  [48, 196, 264, 250],
  [66, 151, 257, 260],
  [96, 110, 260, 274],
  [134, 77, 286, 238],
  [177, 49, 286, 238],
  [224, 31, 266, 252],
  [273, 23, 267, 251],
  [324, 25, 319, 180],
  [458, 82, 348, 196],
  [494, 118, 339, 264],
  [520, 162, 328, 280],
  [530, 211, 324, 254],
  [544, 307, 323, 302],
  [535, 357, 316, 305],
  [515, 403, 326, 280],
  [489, 446, 323, 275],
  [445, 475, 291, 329],
  [406, 510, 287, 325],
  [358, 525, 322, 304],
  [309, 530, 309, 315],
  [257, 531, 272, 321],
  [209, 521, 260, 304],
  [162, 502, 286, 321],
  [119, 474, 271, 317],
  [86, 436, 265, 284],
  [60, 393, 254, 272],
  [40, 344, 256, 303],
  [32, 297, 255, 299],
  [34, 247, 250, 256],
];
// Parameterize by forward distance. The perpendicular offset belongs
// only to the intensity profile, never to the step along the segment.
export function raySamples([x, y], [u, v]) {
  const length = Math.hypot(u - x, v - y);
  const dx = (u - x) / length,
    dy = (v - y) / length;
  const points = [];
  for (let k = 4; k < length - 6; k++) points.push([x + k * dx, y + k * dy, dy, -dx]);
  return points;
}
export function spokeTest(item, photo, planes) {
  if (item.id !== 'bicycle') return;
  const [, , w, h] = item.crop,
    [W, H] = item.sourceCrop.slice(2);
  const project = (x, y) => [
    ((908 + (x * 1416) / 577) * w) / W - 0.5,
    ((1709 + (y * 1384) / 561) * h) / H - 0.5,
  ];
  const samples = [];
  for (const [a, b, c, d] of wires) {
    for (const [px, py, X, Y] of raySamples(project(a, b), project(c, d))) {
      function profile(p, offset) {
        const at = (t) => sample(p, w, h, px + t * X, py + t * Y);
        return at(offset) - Math.max(at(offset - 1.9), at(offset + 1.9));
      }
      let offset = 0,
        strength = 0;
      for (let i = -4; i <= 4; i++) {
        const f = profile(photo, i / 4);
        if (f > strength) {
          strength = f;
          offset = i / 4;
        }
      }
      if (strength < 0.085) continue;
      samples.push(
        planes.map((p) =>
          Math.max(profile(p, offset - 0.5), profile(p, offset), profile(p, offset + 0.5)),
        ),
      );
    }
  }
  if (!samples.length) throw Error('Missing eligible spoke samples.');
  return planes.map((_, i) => ({
    count: samples.length,
    contrast: samples.reduce((sum, v) => sum + v[i], 0) / samples.length,
    hits: samples.filter((v) => v[i] > 0.125).length,
    weak: samples.filter((v) => v[i] < 0.04).length,
  }));
}
