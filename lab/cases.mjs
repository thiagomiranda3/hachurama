import { colorStudies } from './color-studies.mjs';
import { paperStudies } from './paper-studies.mjs';
import { registerShapes } from './shape-windows.mjs';
import { shapeStudies } from './shape-studies.mjs';
import { planStudies } from './plan-studies.mjs';
import { pencilAnimals } from './fur-color.mjs';
import { pencilRefs } from './pencil-refs.mjs';
import { patternStudies } from './pattern-studies.mjs';
import { roadStudies } from './road-studies.mjs';
import { tidalStudies } from './tidal-studies.mjs';
import { coastalChecks } from './shore-checks.mjs';
import { waveStudies } from './shore-review.mjs';
import { shoreStudies } from './shore-studies.mjs';
import { reviewStudies } from './review-studies.mjs';
import { warmStudies } from './warm-studies.mjs';
import { valueStudies } from './value-studies.mjs';
import { mirrorStudies } from './mirror-studies.mjs';
import { scaleStudies } from './scale-studies.mjs';
import { backdropStudies } from './backdrop-studies.mjs';
import { projectionStudies } from './projection-studies.mjs';
import { muzzleStudies } from './muzzle-studies.mjs';
import { guideStudies } from './guide-studies.mjs';
import { crossStudies } from './cross-studies.mjs';
import { edgeStudies } from './edge-studies.mjs';
import { lineStudies } from './line-studies.mjs';
import { coastStudies } from './coast-studies.mjs';
import { lightStudies } from './light-studies.mjs';
import { crownStudies } from './crown-studies.mjs';
import { paleStudies, darkStudies } from './pale-studies.mjs';
import { silhouetteStudies } from './silhouette-studies.mjs';
import { surfaceStudies } from './surface-studies.mjs';
import { coats } from './coat-studies.mjs';
import { heads } from './head-studies.mjs';
import { portraits } from './portraits.mjs';
import { catalog } from './catalog.mjs';
import { scenes } from './scenes.mjs';
// Guides belong to the reference study only. Coordinates are in source pixels.
// Fan out the ends of a lock while keeping a common root.
function tuft(x, y, dx, dy, bend, span, n) {
  return Array.from({ length: n }, (_, i) => {
    const s = ((i + 0.5) / n - 0.5) * span * 1.64,
      k = 0.39 + 0.64 * Math.sin(i * 13.67 + x) ** 2;
    const offset = 0.12 * Math.sin(i * 1.72 + x) - 0.13;
    const q = 1 / Math.hypot(dx, dy),
      u = -dy * q,
      v = dx * q;
    const at = (u0) => {
      const t = u0 + offset;
      return [
        x + t * dx * k + u * (s * (0.66 + 0.55 * t) + (bend + 13 * Math.sin(i + y)) * t * (1 - t)),
        y + t * dy * k + v * (s * (0.66 + 0.55 * t) + (bend + 13 * Math.sin(i + y)) * t * (1 - t)),
      ];
    };
    return [
      ...at(0),
      ...at(0.33),
      ...at(0.67),
      ...at(1),
      0.2 + 0.19 * k,
      0.045 + 0.115 * Math.sin(i * 3.4) ** 2,
    ];
  });
}
const catalogued = catalog([
  ...shapeStudies,
  ...paperStudies,
  ...colorStudies,
  ...planStudies,
  ...scenes,
  ...muzzleStudies,
  ...projectionStudies,
  ...backdropStudies,
  ...scaleStudies,
  ...mirrorStudies,
  ...valueStudies,
  ...warmStudies,
  ...portraits,
  ...heads,
  ...coats,
  ...edgeStudies,
  ...patternStudies,
  ...pencilRefs,
  ...pencilAnimals,
  ...guideStudies,
  ...crossStudies,
  ...lineStudies,
  ...coastStudies,
  ...shoreStudies,
  ...waveStudies,
  ...coastalChecks,
  ...tidalStudies,
  ...roadStudies,
  ...lightStudies,
  ...crownStudies,
  ...paleStudies,
  ...darkStudies,
  ...silhouetteStudies,
  ...surfaceStudies,
  {
    id: 'kitten',
    subject: 'Animal',
    file: '.local/Black_Cat_Nala.jpg',
    digest: '708f84b09516a8573a9bf52f7d4c80a570510efbdca59a0ef538aaf604f2a000',
    source: 'https://commons.wikimedia.org/wiki/File:Black_Cat_Nala.jpg',
    license: 'CC0, mar2194',
    date: '2026-12-30',
    group: 'cat-02',
    split: 'validation',
    properties: ['flash', 'short black fur', 'tilted head', 'head study', 'partly closed eyes'],
    sourceCrop: [72, 8, 340, 340],
    crop: [0, 0, 340, 340],
    region: [104, 138, 172, 121],
    gamma: 0.65,
    relief: 0.55,
    guides: [
      [73, 135, 68, 114, 75, 43, 84, 23, 0.79, 0.78],
      [87, 17, 109, 11, 126, 48, 151, 94, 0.97, 0.65],
      [242, 118, 264, 108, 311, 60, 321, 77, 1.2, 0.79],
      [321, 77, 325, 91, 306, 132, 303, 150, 0.88, 0.69],
      [93, 120, 81, 99, 80, 64, 87, 47, 0.86, 0.42, 3],
      [269, 134, 279, 115, 298, 118, 307, 97, 1.04, 0.63, 3],
      [131, 161, 140, 159, 151, 165, 155, 175, 0.84, 0.81],
      [141, 166, 144, 166, 144, 169, 149, 172, 1.33, 0.92, 3],
      [216, 192, 226, 186, 235, 186, 245, 183, 0.66, 0.86],
      [222, 190, 226, 188, 232, 189, 234, 188, 0.78, 0.78, 3],
      [175, 216, 181, 220, 191, 222, 194, 219, 1.05, 0.63, 3],
      [174, 230, 175, 236, 177, 240, 175, 242, 0.64, 0.72],
      [164, 242, 170, 240, 177, 240, 182, 245, 0.78, 0.72, 3],
      [145, 211, 111, 198, 62, 211, 27, 237, 0.53, 0.48, 3],
      [149, 220, 122, 212, 77, 225, 51, 247, 0.46, 0.41, 3],
      [219, 226, 248, 239, 282, 262, 318, 280, 0.42, 0.71, 3],
      [216, 237, 235, 248, 265, 279, 278, 299, 0.53, 0.48, 3],
    ],
    pressure: (x, y) => 0.48 + 0.49 / (1 + (((x - 192) / 133) ** 2 + ((y - 178) / 127) ** 2) ** 6),
  },
  {
    id: 'spitz',
    subject: 'Animal',
    file: '.local/1Cute-doggy.jpg',
    digest: '1b629bc7e138166073121ce9ef89f4a2b294b07a0793f084ba114b3f82730bf1',
    source: 'https://commons.wikimedia.org/wiki/File:1Cute-doggy.jpg',
    license: 'CC0, X posid',
    date: '2026-12-30',
    group: 'dog-01',
    split: 'validation',
    properties: ['soft daylight', 'long fine fur', 'tilted head', 'head study', 'busy background'],
    crop: [71, 14, 322, 268],
    region: [146, 102, 160, 116],
    guides: [
      [178, 144, 182, 132, 192, 130, 199, 142, 1.04, 0.83],
      [180, 149, 184, 157, 191, 155, 196, 149, 0.64, 0.61],
      [248, 149, 253, 138, 270, 145, 275, 158, 0.95, 0.81],
      [252, 157, 258, 162, 265, 170, 273, 159, 0.5, 0.69],
      [184, 141, 186, 140, 187, 139, 189, 140, 1.2, 0.97, 3],
      [258, 151, 259, 150, 261, 151, 262, 152, 1.13, 0.98, 3],
      [201, 162, 208, 152, 223, 154, 228, 164, 0.75, 0.81],
      [203, 168, 208, 181, 221, 183, 227, 169, 0.74, 0.95],
      [208, 159, 211, 157, 215, 158, 218, 158, 0.65, 0.7, 3],
      [213, 178, 212, 183, 214, 187, 211, 191, 0.62, 0.82],
      [211, 190, 207, 193, 199, 193, 193, 194, 0.67, 0.76],
      [211, 190, 218, 196, 223, 203, 238, 206, 0.83, 0.77],
      [158, 129, 167, 126, 179, 127, 185, 130, 0.56, 0.41],
      [263, 139, 279, 138, 285, 147, 292, 149, 0.43, 0.36],
      [192, 171, 181, 169, 157, 181, 144, 192, 0.36, 0.62],
      [191, 177, 178, 177, 153, 194, 150, 199, 0.41, 0.46],
      [237, 185, 257, 182, 272, 194, 287, 200, 0.38, 0.61],
      [238, 190, 250, 188, 276, 202, 286, 208, 0.33, 0.56],
      ...tuft(155, 109, -28, -19, 14, 24, 12),
      ...tuft(165, 98, -14, -30, -12, 25, 14),
      ...tuft(180, 90, 13, -33, 10, 29, 17),
      ...tuft(205, 82, 22, -32, -13, 26, 13),
      ...tuft(225, 85, 21, -32, -13, 23, 12),
      ...tuft(273, 101, 31, -13, -9, 19, 13),
      ...tuft(308, 108, 57, 10, 14, 24, 18),
      ...tuft(309, 144, 44, 5, 7, 24, 14),
      ...tuft(313, 170, 46, 17, -9, 21, 15),
      ...tuft(129, 175, -36, 41, -29, 24, 12),
      ...tuft(143, 208, -26, 47, 17, 22, 16),
      ...tuft(298, 211, 28, 31, 6, 23, 14),
    ],
    pressure: (x, y) =>
      Math.min(
        1.2,
        0.008 +
          0.992 / (1 + (((x - 230) / 117) ** 2 + ((y - 175) / 111) ** 2) ** 12) +
          0.45 * Math.exp(-(((x - 215) / 13) ** 2 + ((y - 169) / 12) ** 2)),
      ),
  },
  {
    id: 'curls',
    subject: 'Animal',
    file: '.local/Dog_IMG_1057.jpg',
    digest: 'a9eb5123c6af19ed7dfb86408f1684982a83414751beb320b80f0ec901b7a00a',
    source: 'https://commons.wikimedia.org/wiki/File:Dog_IMG_1057.jpg',
    license: 'CC0, JasonAstros123',
    date: '2026-12-30',
    group: 'dog-02',
    split: 'development',
    properties: ['side light', 'dark curls', 'frontal', 'head study', 'occluded eyes'],
    sourceCrop: [840, 240, 1920, 1920],
    crop: [0, 0, 480, 480],
    region: [136, 220, 199, 192],
    gamma: 0.58,
    guides: [
      [184, 353, 192, 328, 247, 326, 257, 355, 0.89, 0.66],
      [189, 358, 198, 346, 215, 350, 206, 370, 1.4, 0.88],
      [228, 364, 229, 351, 245, 349, 250, 362, 1.21, 0.87],
      [194, 375, 202, 387, 235, 397, 249, 371, 1.6, 0.77],
      [213, 345, 218, 343, 222, 347, 226, 347, 1.14, 0.59, 3],
      [240, 347, 243, 346, 246, 352, 248, 352, 1.39, 0.83, 3],
      [195, 367, 196, 371, 197, 371, 199, 372, 1.18, 0.83, 3],
      [230, 372, 233, 375, 237, 373, 240, 373, 1.31, 0.66, 3],
      [168, 320, 143, 328, 127, 390, 155, 421, 0.89, 0.67, 3],
      [147, 353, 136, 368, 149, 408, 132, 435, 0.74, 0.6, 3],
      [257, 287, 277, 278, 338, 315, 325, 349, 0.86, 0.6, 3],
      [298, 332, 319, 349, 319, 388, 296, 422, 1.18, 0.76, 3],
      [311, 237, 313, 254, 324, 266, 316, 297, 1.37, 0.77, 3],
      [213, 216, 188, 238, 201, 239, 187, 253, 1.17, 0.61, 3],
      [141, 282, 143, 261, 183, 247, 193, 255, 0.92, 0.58, 3],
      [173, 187, 205, 181, 209, 157, 218, 161, 0.83, 0.63, 3],
      [261, 215, 284, 199, 297, 232, 297, 236, 1.01, 0.77, 3],
      [273, 162, 298, 154, 318, 177, 329, 198, 0.79, 0.66, 3],
      [223, 135, 241, 124, 229, 114, 226, 105, 0.8, 0.67],
      [286, 129, 274, 104, 303, 93, 291, 68, 0.74, 0.86],
      [127, 179, 109, 196, 109, 203, 103, 218, 0.83, 0.75],
      [389, 206, 401, 220, 421, 219, 417, 245, 0.74, 0.71],
      [428, 313, 462, 329, 405, 351, 442, 362, 0.82, 0.56],
    ],
    pressure: (x, y) =>
      0.42 +
      0.56 / (1 + (((x - 239) / 186) ** 2 + ((y - 323) / 199) ** 2) ** 6) +
      0.7 * Math.exp(-(((x - 217) / 39) ** 2 + ((y - 360) / 24) ** 2)),
  },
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
    properties: ['front light', 'short dark hair', 'frontal smile', 'head study', 'cheek reflections'],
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
    split: 'development',
    properties: ['soft light', 'wavy hair', 'tilted smile', 'head study', 'cheek folds'],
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
    split: 'development',
    digest: 'c2dd0de7c538df8d111e479619b129464d0269d0ae5fd18ca91d33a7fdfea95c',
    source: 'https://scikit-image.org/docs/stable/api/skimage.data.html#skimage.data.rocket',
    license: 'Public domain, SpaceX',
    date: '2026-12-30',
    properties: ['night backlighting', 'metal', 'vertical', 'launch pad', 'truss and haze'],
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
    split: 'development',
    source: 'https://scikit-image.org/docs/stable/api/skimage.data.html#skimage.data.camera',
    license: 'CC0, Lav Varshney',
    date: '2026-12-30',
    properties: ['daylight', 'dark hair', 'profile', 'waist up', 'camera occlusion'],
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
    properties: [
      'indirect light',
      'glazed ceramic',
      'overhead',
      'cup and saucer',
      'reflections and wood grain',
    ],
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
    properties: ['warm side light', 'striped fur', 'three-quarter turn', 'tight crop', 'shallow focus'],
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
    properties: ['frontal light', 'skin and hair', 'frontal smile', 'head study', 'small eyes'],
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
]);
export const cases = registerShapes(catalogued);
// Check the independent photographs before any normal run, including
// proofs. Different crops and names can still reuse the same file.
catalog([...cases, ...reviewStudies]);
export function assist(study, base) {
  const points = new Float32Array(base.points.length + 11 * study.guides.length);
  points.set(base.points);
  const [left, top, width] = study.crop,
    k = (base.w - 2 * base.margin) / width;
  for (let i = 0; i < base.points.length; i += 11) {
    const x = left + (points[i] + points[i + 6]) / (2 * k),
      y = top + (points[i + 1] + points[i + 7]) / (2 * k);
    if (points[i + 10] !== 3) points[i + 9] = Math.min(1, points[i + 9] * study.pressure(x, y));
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
