// Guides belong to the reference study only. Coordinates are in source pixels.
export const cases = [
  {
    id: 'jemison',
    subject: 'Person',
    file: '.local/Mae_Carol_Jemison.jpg',
    digest: '7f9c8203cbf9e1304e30eedc2577d245818790f74cb817c45b17fecf7f188776',
    source: 'https://commons.wikimedia.org/wiki/File:Mae_Carol_Jemison.jpg',
    license: 'Public domain, NASA',
    date: '2026-12-30',
    group: 'portrait-03',
    split: 'development',
    properties: ['front light', 'short dark hair', 'smile', 'tooth highlights', 'cheek reflections'],
    sourceCrop: [2660, 398, 1920, 2400],
    crop: [0, 0, 480, 600],
    region: [119, 277, 240, 235],
    guides: [
      [135, 312, 153, 295, 177, 296, 210, 307, 1.08, 0.48],
      [277, 305, 298, 300, 321, 292, 343, 306, 1.04, 0.44],
      [146, 337, 165, 322, 196, 318, 210, 344, 1.42, 0.81],
      [150, 337, 161, 346, 196, 339, 207, 342, 0.82, 0.82],
      [276, 341, 287, 315, 326, 318, 341, 334, 1.24, 0.78],
      [278, 341, 296, 335, 319, 344, 336, 331, 0.97, 0.69],
      [182, 330, 183, 329, 184, 332, 184, 334, 2.49, 1, 3],
      [312, 326, 313, 327, 313, 329, 314, 330, 2.3, 1, 3],
      [192, 453, 220, 450, 240, 470, 298, 449, 1.03, 0.51],
      [201, 457, 223, 485, 267, 484, 290, 454, 0.77, 0.56],
      [201, 465, 231, 515, 270, 508, 289, 464, 0.82, 0.31],
      [302, 427, 308, 434, 310, 448, 305, 455, 0.82, 0.37],
      [228, 483, 233, 486, 247, 489, 250, 483, 1.13, 0.68, 3],
      [298, 414, 307, 414, 311, 423, 315, 428, 0.81, 0.34],
    ],
    pressure: (x, y) =>
      1 -
      0.32 * Math.exp(-(((x - 167) / 48) ** 2 + ((y - 369) / 23) ** 2)) -
      0.31 * Math.exp(-(((x - 309) / 47) ** 2 + ((y - 367) / 22) ** 2)) -
      0.15 * Math.exp(-(((x - 216) / 89) ** 2 + ((y - 254) / 50) ** 2)),
  },
  {
    id: 'fisher',
    subject: 'Person',
    file: '.local/Anna_L._Fisher_Portrait.jpg',
    digest: '645e50907521b28e204a41198bebdaaef1890a84edcd23555a2a74770ab76911',
    source: 'https://commons.wikimedia.org/wiki/File:Anna_L._Fisher_Portrait.jpg',
    license: 'Public domain, NASA',
    date: '2026-12-30',
    group: 'portrait-04',
    split: 'validation',
    properties: ['tilted smile', 'catchlights', 'wavy hair', 'cheek folds', 'soft light'],
    sourceCrop: [520, 164, 928, 1160],
    crop: [0, 0, 480, 600],
    region: [133, 235, 222, 185],
    guides: [
      [152, 274, 174, 259, 197, 259, 223, 265, 0.9, 0.37],
      [268, 263, 289, 252, 321, 245, 335, 256, 0.8, 0.41],
      [164, 293, 178, 279, 200, 274, 219, 290, 0.93, 0.64],
      [270, 290, 283, 271, 307, 268, 326, 281, 0.94, 0.59],
      [193, 284, 193, 286, 193, 287, 194, 288, 1.9, 0.99, 3],
      [302, 277, 301, 279, 301, 281, 301, 281, 1.95, 0.99, 3],
      [178, 302, 192, 308, 203, 308, 213, 301, 0.54, 0.31],
      [294, 300, 308, 304, 324, 297, 331, 295, 0.54, 0.35],
      [218, 345, 234, 360, 258, 359, 281, 346, 0.72, 0.29],
      [200, 383, 217, 381, 266, 384, 306, 374, 0.81, 0.56],
      [208, 386, 241, 404, 280, 399, 301, 377, 0.95, 0.57],
      [201, 357, 186, 369, 181, 378, 188, 390, 0.76, 0.41],
      [310, 357, 325, 362, 318, 383, 310, 395, 0.71, 0.43],
      [229, 399, 237, 406, 254, 403, 263, 401, 1.12, 0.58, 3],
      [78, 280, 84, 209, 135, 129, 186, 127, 1.47, 0.29, 3],
      [295, 117, 331, 126, 363, 162, 379, 201, 1.19, 0.28, 3],
    ],
    pressure: (x, y) =>
      1 -
      0.25 * Math.exp(-(((x - 245) / 86) ** 2 + ((y - 226) / 33) ** 2)) -
      0.22 * Math.exp(-(((x - 189) / 36) ** 2 + ((y - 322) / 12) ** 2)) -
      0.14 * Math.exp(-(((x - 305) / 34) ** 2 + ((y - 311) / 16) ** 2)),
  },
  {
    id: 'rocket',
    subject: 'Vehicle',
    file: '.local/rocket.jpg',
    group: 'launch-01',
    split: 'validation',
    digest: 'c2dd0de7c538df8d111e479619b129464d0269d0ae5fd18ca91d33a7fdfea95c',
    source: 'https://scikit-image.org/docs/stable/api/skimage.data.html#skimage.data.rocket',
    license: 'Public domain, SpaceX',
    date: '2026-12-30',
    properties: ['night', 'backlighting', 'metal', 'truss', 'light haze'],
    crop: [0, 0, 640, 427],
    region: [261, 108, 130, 314],
    guides: [
      [310, 187, 311, 225, 311, 322, 311, 406, 0.83, 0.95],
      [333, 187, 333, 237, 333, 350, 332, 405, 0.72, 0.97],
      [311, 184, 311, 158, 308, 134, 322, 126, 1.25, 0.85, 3],
      [322, 126, 333, 129, 335, 161, 334, 182, 0.91, 0.7],
      [319, 183, 319, 225, 318, 327, 321, 399, 1.7, 0.69, 3],
      [317, 194, 315, 240, 315, 289, 316, 343, 1.1, 0.83, 3],
      [267, 406, 311, 406, 339, 406, 364, 406, 1.14, 0.72],
      ...[
        [149, 376],
        [193, 395],
        [365, 395],
        [434, 394],
      ].flatMap(([x, y]) =>
        Array.from({ length: 4 }, (_, i) => {
          const a = (i * Math.PI) / 4,
            u = Math.cos(a),
            v = Math.sin(a);
          return [
            x - 22 * u,
            y - 22 * v,
            x - u,
            y - v,
            x + u,
            y + v,
            x + 22 * u,
            y + 22 * v,
            1.14,
            0.88,
            3,
          ];
        }),
      ),
    ],
    pressure: (x, y) =>
      1 -
      0.58 *
        Math.max(
          0,
          Math.min(
            1,
            (369 - y) / 42,
            (Math.abs(x - 322) - 17) / 21,
            (x - 76) / 28,
            (557 - x) / 32,
            Math.abs(x - 197) / 24,
            Math.abs(x - 448) / 24,
          ),
        ),
  },
  {
    id: 'camera',
    subject: 'Person',
    digest: 'b0793d2adda0fa6ae899c03989482bff9a42d3d5690fc7e3648f2795d730c23a',
    file: '.local/camera.png',
    group: 'portrait-02',
    split: 'validation',
    source: 'https://scikit-image.org/docs/stable/api/skimage.data.html#skimage.data.camera',
    license: 'CC0, Lav Varshney',
    date: '2026-12-30',
    properties: ['daylight', 'profile', 'camera occlusion', 'dark hair', 'monochrome'],
    crop: [111, 48, 239, 213],
    region: [173, 123, 96, 80],
    guides: [
      [223, 141, 229, 141, 239, 146, 247, 143, 0.88, 0.61],
      [227, 145, 231, 144, 238, 149, 242, 147, 0.51, 0.68],
      [248, 149, 248, 155, 256, 164, 253, 168, 0.49, 0.54],
      [238, 169, 243, 168, 245, 174, 251, 170, 0.63, 0.67],
      [228, 181, 233, 178, 239, 183, 244, 180, 0.53, 0.78],
      [233, 185, 236, 187, 240, 187, 241, 185, 0.35, 0.56],
      [181, 146, 174, 130, 186, 122, 195, 132, 0.69, 0.77],
      [264, 146, 271, 144, 315, 139, 324, 141, 0.57, 0.77],
      [273, 184, 280, 187, 303, 185, 313, 185, 1.1, 0.73],
      [311, 147, 314, 154, 312, 171, 311, 179, 0.84, 0.88, 3],
    ],
    pressure: (x, y) =>
      1 -
      0.32 * Math.exp(-(((x - 218) / 14) ** 2 + ((y - 164) / 12) ** 2)) -
      0.29 * Math.max(0, Math.min(1, (x - 302) / 36)),
  },
  {
    id: 'coffee',
    subject: 'Food',
    digest: 'cc02f8ca188b167c775a7101b5d767d1e71792cf762c33d6fa15a4599b5a8de7',
    file: '.local/coffee.png',
    group: 'still-01',
    split: 'development',
    source: 'https://scikit-image.org/docs/stable/api/skimage.data.html#skimage.data.coffee',
    license: 'CC0, Rachel Michetti',
    date: '2026-12-30',
    properties: ['overhead', 'reflections', 'glazed ceramic', 'metal', 'wood grain'],
    crop: [0, 0, 600, 400],
    region: [170, 14, 255, 202],
    guides: [
      [174, 113, 162, -15, 396, -8, 406, 107, 0.76, 0.49],
      [174, 109, 177, 226, 397, 250, 406, 106, 0.76, 0.51],
      [186, 108, 193, 206, 371, 238, 392, 123, 1.78, 0.9, 3],
      [202, 147, 208, 81, 357, 71, 369, 161, 0.97, 0.79],
      [230, 128, 258, 108, 326, 113, 342, 153, 1.32, 0.88, 3],
      [98, 139, 7, 367, 389, 492, 466, 275, 1.35, 0.6],
      [329, 276, 318, 326, 366, 350, 399, 305, 1.24, 0.6],
      [334, 278, 337, 300, 343, 309, 351, 311, 2.08, 0.96, 3],
      [198, 281, 202, 265, 217, 232, 228, 232, 1, 0.73],
      [228, 306, 239, 279, 254, 257, 260, 246, 1.23, 0.72],
    ],
    pressure: (x, y) => 1 - 0.4 * Math.max(0, Math.min(1, (Math.hypot(x - 280, y - 194) - 193) / 62)),
  },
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
