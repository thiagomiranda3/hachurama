import { sample } from '../src/engine/focus.ts';
import { createCanvas, loadImage } from '@napi-rs/canvas';

// Approximate bands selected on the photo. Find the actual luminance
// transition along each normal before opening any of the drawings.
function line(x, y, u, v) {
  const dx = u - x,
    dy = v - y,
    n = Math.hypot(dx, dy),
    m = Math.ceil(n);
  return Array.from({ length: m }, (_, i) => [x + (dx * i) / m, y + (dy * i) / m, -dy / n, dx / n]);
}
function arc(x, y, r, s, start = 0, end = 2 * Math.PI) {
  const m = Math.ceil((end - start) * Math.max(r, s));
  return Array.from({ length: m }, (_, i) => {
    const t = start + ((end - start) * i) / m,
      a = Math.cos(t),
      b = Math.sin(t);
    return [x + r * a, y + s * b, a, b];
  });
}
export const paths = {
  flight: [
    line(11, 70, 592, 69),
    line(59, 2, 89, 269),
    line(216, 4, 227, 220),
    line(8, 302, 605, 94),
    line(4, 316, 607, 106),
    line(316, 241, 605, 123),
    line(409, 263, 605, 367),
  ],
  corner: [
    line(25, 283, 319, 25),
    line(319, 25, 591, 343),
    line(203, 189, 262, 142),
    line(314, 111, 347, 395),
  ],
  arcade: [
    line(153, 194, 154, 629),
    line(353, 232, 354, 632),
    line(83, 501, 119, 503),
    line(155, 379, 292, 393),
    line(154, 496, 294, 501),
    line(121, 507, 123, 632),
    line(128, 509, 129, 632),
    arc(146, 336, 148, 146, -1.5, -0.03),
  ],
  bicycle: [
    arc(198, 295, 91, 91),
    arc(471, 290, 91, 91),
    line(247, 169, 386, 172),
    line(251, 177, 360, 286),
    line(392, 164, 359, 278),
    line(198, 284, 246, 160),
  ],
  landing: [
    line(81, 402, 219, 52),
    line(354, 54, 458, 406),
    line(366, 8, 440, 205),
    line(93, 118, 171, 10),
    ...[79, 111, 152, 209, 248, 295, 355].map((y) =>
      line(223 - (y - 54) * 0.354, y, 348 + (y - 54) * 0.254, y + 1),
    ),
  ],
  ivy: [
    line(218, 270, 399, 268),
    line(213, 275, 249, 401),
    line(202, 273, 105, 415),
    line(408, 279, 297, 416),
    line(432, 320, 474, 414),
    arc(110, 434, 125, 127, -2.97, -0.16),
    arc(490, 438, 132, 128, -2.91, -0.64),
  ],
  car: [
    arc(83, 259, 25, 30),
    arc(309, 264, 35, 39),
    line(155, 133, 155, 174),
    line(193, 238, 238, 201),
    line(167, 133, 204, 133),
  ],
  window: [line(12, 136, 380, 24), line(408, 44, 463, 317), line(468, 2, 490, 110)],
};
export async function source(row) {
  const [, , w, h] = row.crop,
    ctx = createCanvas(w, h).getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(await loadImage(row.file), ...(row.sourceCrop ?? row.crop), 0, 0, w, h);
  const pixels = ctx.getImageData(0, 0, w, h).data;
  return Float32Array.from(
    { length: w * h },
    (_, i) => 1 - (0.34 * pixels[i * 4] + 0.57 * pixels[i * 4 + 1] + 0.09 * pixels[i * 4 + 2]) / 255,
  );
}

export function measurements(row, photo, planes) {
  const [, , w, h] = row.crop;
  const stats = planes.map(() => ({
    n: 0,
    hits: 0,
    drift: 0,
    gaps: 0,
    tail: 0,
    worst: 0,
    contrast: 0,
  }));
  for (const path of paths[row.id]) {
    for (const s of stats) s.tail = 0;
    for (const [x, y, nx, ny] of path) {
      const light = (p, d) => sample(p, w, h, x + nx * d - 0.5, y + ny * d - 0.5);
      const slope = (p, d) => light(p, d + 0.9) - light(p, d - 0.9);
      let hit = 0,
        amount = 0;
      for (let k = -12; k <= 12; k++) {
        const value = slope(photo, 0.25 * k);
        if (Math.abs(value) > Math.abs(amount)) {
          amount = value;
          hit = 0.25 * k;
        }
      }
      if (Math.abs(amount) < 0.105) {
        for (const s of stats) s.tail = 0;
        continue;
      }
      for (const [i, p] of planes.entries()) {
        let peak = 0,
          delta = 0;
        for (let k = -8; k <= 8; k++) {
          const z = Math.sign(amount) * slope(p, hit + k * 0.25);
          if (z > peak) {
            peak = z;
            delta = Math.abs(k * 0.25);
          }
        }
        const s = stats[i];
        s.n++;
        s.drift += peak > 0.075 ? delta : 2;
        s.contrast += peak;
        if (peak >= 0.23 && delta <= 1.25) {
          s.hits++;
          s.tail = 0;
        } else {
          s.tail++;
          s.worst = Math.max(s.worst, s.tail);
          if (s.tail === 4) s.gaps++;
        }
      }
    }
  }
  return stats.map((s) => ({
    samples: s.n,
    coverage: s.hits / s.n,
    offset: s.drift / s.n,
    gaps: s.gaps,
    longest: s.worst,
    contrast: s.contrast / s.n,
  }));
}
