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
