import assert from 'node:assert/strict';
import { createCanvas } from '@napi-rs/canvas';

export function darkness(image) {
  const ctx = createCanvas(image.width, image.height).getContext('2d');
  ctx.drawImage(image, 0, 0);
  const data = ctx.getImageData(0, 0, image.width, image.height).data;
  return Float32Array.from({ length: image.width * image.height }, (_, i) => 1 - data[4 * i + 1] / 255);
}
export function anchor(ink, W, [x, y, w, h]) {
  let mass = 0,
    mx = 0,
    my = 0;
  for (let j = y; j < y + h; j++)
    for (let i = x; i < x + w; i++) {
      const v = ink[j * W + i] ** 2;
      mass += v;
      mx += i * v;
      my += j * v;
    }
  assert.ok(mass > 0);
  return [mass, mx / mass, my / mass];
}

export const portraitWindows = {
  jemison: [
    [138, 293, 77, 60],
    [274, 289, 74, 65],
    [185, 436, 125, 66],
  ],
  fisher: [
    [155, 252, 75, 57],
    [266, 242, 74, 60],
    [205, 349, 103, 63],
  ],
  astronaut: [
    [42, 80, 30, 22],
    [86, 81, 32, 22],
    [49, 122, 58, 28],
  ],
};

export const smileWindows = [
  [151, 203, 68, 48],
  [245, 201, 66, 50],
  [170, 282, 120, 60],
];

// Eye and mouth windows shared across experiments, in the aligned crop.
export const featureWindows = {
  ...portraitWindows,
  brim: smileWindows,
  sidelight: [
    [177, 231, 89, 40],
    [322, 262, 63, 39],
    [208, 365, 128, 46],
  ],
  exhale: [
    [141, 117, 42, 32],
    [201, 109, 47, 29],
    [170, 173, 51, 28],
  ],
  tension: [
    [154, 129, 86, 43],
    [310, 125, 95, 47],
    [208, 295, 148, 64],
  ],
  jade: [
    [147, 98, 112, 78],
    [380, 80, 96, 75],
    [291, 246, 85, 93],
  ],
  watkins: [
    [125, 262, 99, 58],
    [255, 261, 100, 61],
    [146, 369, 181, 85],
  ],
  lapel: [
    [187, 114, 65, 70],
    [263, 116, 56, 69],
    [224, 183, 74, 54],
  ],
  denim: [
    [218, 122, 39, 32],
    [263, 121, 38, 31],
    [237, 170, 48, 26],
  ],
};
