// Guides belong to the reference study only. Coordinates are in source pixels.
export const cases = [
  {
    id: 'chelsea',
    digest: '596aa1e7cb875eb79f437e310381d26b338a81c2da23439704a73c4651e8c4bb',
    subject: 'Animal',
    file: 'public/chelsea.png',
    group: 'cat-01',
    split: 'development',
    source: 'https://scikit-image.org/docs/stable/api/skimage.data.html#skimage.data.chelsea',
    license: 'CC0, Stefan van der Walt',
    date: '2026-12-30',
    properties: ['warm side light', 'three-quarter turn', 'tight crop', 'striped fur', 'shallow focus'],
    region: [119, 72, 237, 114],
    crop: [0, 0, 451, 300],
    guides: [
      [135, 109, 135, 78, 190, 77, 204, 109, 1.12, 0.8],
      [135, 108, 139, 145, 196, 168, 204, 110, 1.24, 0.9],
      [298, 130, 308, 104, 353, 101, 340, 131, 0.87, 0.7],
      [296, 152, 303, 175, 345, 160, 341, 120, 1.1, 0.83],
      [164, 104, 167, 96, 171, 99, 176, 102, 0.91, 0.92, 3],
      [309, 122, 312, 122, 314, 126, 315, 130, 1.3, 0.85, 3],
      [231, 227, 245, 240, 261, 215, 291, 234, 0.84, 0.54],
      [240, 237, 261, 236, 251, 267, 257, 264, 1.27, 0.89],
      [255, 265, 262, 265, 279, 242, 290, 234, 0.94, 0.7],
      ...Array.from({ length: 11 }, (_, i) => [
        203 - 3 * i,
        241 - i * 1.1,
        162,
        237 - i * 2,
        83,
        257 - i * 6,
        2 + i * 8,
        310 - i * 11,
        0.52,
        0.73,
        3,
      ]),
      ...Array.from({ length: 7 }, (_, i) => [
        305,
        237 + i * 2,
        342,
        219 + i * 6,
        372,
        231 + i * 8,
        410 + i * 3,
        251 + i * 10,
        0.45,
        0.65,
        3,
      ]),
    ],
    // Ease the blurred background and keep fine guard hairs near the eyes.
    pressure: (x, y) =>
      1 - 0.58 * Math.min(1, Math.max(0, (x - 338 + 0.53 * (y - 170)) / 48, (45 - x - 0.1 * y) / 42)),
  },
  {
    id: 'astronaut',
    digest: '88431cd9653ccd539741b555fb0a46b61558b301d4110412b5bc28b5e3ea6cb5',
    subject: 'Person',
    file: '.local/astronaut.png',
    group: 'portrait-01',
    split: 'development',
    source: 'https://scikit-image.org/docs/stable/api/skimage.data.html#skimage.data.astronaut',
    license: 'Public domain, NASA',
    date: '2026-12-30',
    properties: ['frontal light', 'frontal smile', 'head study', 'skin and hair', 'small eyes'],
    crop: [145, 6, 164, 191],
    region: [181, 84, 84, 75],
    guides: [
      [190, 94, 194, 86, 205, 89, 213, 93, 0.53, 0.58],
      [234, 95, 241, 91, 254, 89, 261, 96, 0.58, 0.56],
      [191, 102, 195, 95, 204, 94, 210, 101, 0.45, 0.76],
      [236, 103, 242, 96, 252, 97, 258, 105, 0.47, 0.72],
      [201, 99, 201, 99, 201, 100, 201, 100, 0.75, 1, 3],
      [246, 101, 246, 101, 246, 102, 246, 102, 0.73, 1, 3],
      [199, 133, 201, 136, 202, 137, 205, 139, 0.39, 0.67],
      [205, 139, 215, 143, 233, 144, 242, 140, 0.48, 0.64],
      [205, 140, 215, 151, 233, 153, 242, 140, 0.39, 0.53],
      [241, 140, 245, 139, 246, 137, 246, 135, 0.42, 0.54],
      [212, 129, 215, 127, 216, 128, 218, 130, 0.35, 0.47],
      [226, 130, 228, 129, 230, 128, 231, 130, 0.38, 0.51],
    ],
    pressure: (x, y) => {
      const soft = (cx, cy, w, h) => Math.exp(-(((x - cx) / w) ** 2 + ((y - cy) / h) ** 2));
      return (
        1 -
        0.39 * (soft(198, 116, 13, 10) + soft(247, 118, 14, 10)) -
        0.23 * soft(222, 83, 24, 8) -
        0.26 * soft(225, 158, 20, 9)
      );
    },
  },
];
export function assist(study, base) {
  const points = new Float32Array(base.points.length + 11 * study.guides.length);
  points.set(base.points);
  const [left, top, width] = study.crop,
    k = (base.w - 2 * base.margin) / width;
  for (let i = 0; i < base.points.length; i += 11) {
    const x = left + (points[i] + points[i + 6]) / (2 * k),
      y = top + (points[i + 1] + points[i + 7]) / (2 * k);
    if (points[i + 10] !== 3) points[i + 9] *= study.pressure(x, y);
  }
  let i = base.points.length;
  for (const guide of study.guides) {
    for (let j = 0; j < 8; j++) points[i++] = (guide[j] - (j % 2 ? top : left)) * k;
    points[i++] = guide[8] * k;
    points[i++] = guide[9];
    points[i++] = guide[10] ?? 2;
  }
  return { ...base, points, count: i / 11 };
}
