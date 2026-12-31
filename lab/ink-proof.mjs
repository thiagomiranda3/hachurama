import { createCanvas } from '@napi-rs/canvas';
import { inkResponse } from '../src/engine/nib.ts';
import { paint } from '../src/engine/render.ts';
import { scan, statistics } from './sections.mjs';

export const inkSet = [
  ['ballpoint', 'blue'],
  ['ballpoint', 'black'],
  ['gel', 'blue'],
  ['fineliner', 'black'],
  ['india ink', 'black'],
  ['fountain', 'black'],
  ['graphite', 'black'],
];
export function sectionsFor(nib, palette) {
  const lines = [];
  const probes = [];
  const w = 105,
    h = 44,
    zoom = 12;
  for (let i = 0; i < 8; i++) {
    const y = 4.17 + 5 * i;
    const row = 4.12 + i * 0.1;
    const pressure = i < 3 ? 1 : (8 - i) / 6;
    const width = i < 3 ? 1 : 0.58 + (i - 3) * 0.15;
    lines.push(row, y, 32, y, 70, y, 100.3, y, width, pressure, 0);
    if (i < 3) probes.push([15 * zoom, y * zoom, 90 * zoom, y * zoom, 21]);
  }
  const points = new Float32Array(lines);
  inkResponse(points, nib);
  const art = {
    w,
    h,
    margin: 0,
    nib,
    count: lines.length / 11,
    points,
    layers: [{ name: 'Lines', end: lines.length / 11 }],
  };
  const page = createCanvas(1, 1);
  paint(page, art, w * zoom, palette);
  const ctx = page.getContext('2d');
  return { page, stats: statistics(probes.map((line) => scan(ctx, line))) };
}

export function contactSheet() {
  const page = createCanvas(1490, inkSet.length * 181);
  const ctx = page.getContext('2d');
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, page.width, page.height);
  ctx.imageSmoothingQuality = 'high';
  for (const [j, [nib, color]] of inkSet.entries()) {
    const { page: proof } = sectionsFor(nib, color);
    ctx.fillStyle = '#182449';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(nib, 30, j * 181 + 61);
    ctx.font = '17px sans-serif';
    ctx.fillText(color, 30, j * 181 + 90);
    ctx.drawImage(proof, 220, 181 * j + 9, 373, 156);
    const marks = [];
    for (let i = 0; i < 15; i++)
      marks.push(
        5 + i * 4,
        4,
        9 + i * 4,
        6,
        4 + i * 4,
        11,
        11 + i * 4,
        15,
        0.78 + 0.02 * i,
        0.15 + 0.06 * i,
        0,
      );
    for (let i = 0; i < 4; i++)
      marks.push(5, 6 + i * 2, 19, 3 + i * 2, 51, 8 + i * 2, 66, 6 + i * 2, 1, 0.27 + i * 0.2, 1);
    const points = new Float32Array(marks);
    inkResponse(points, nib);
    const swatch = createCanvas(1, 1);
    paint(swatch, { w: 71, h: 17, margin: 0, points, nib, count: marks.length / 11 }, 710, color);
    ctx.drawImage(swatch, 657, j * 181 + 2);
    ctx.fillStyle = '#ccd2de';
    ctx.fillRect(0, (j + 1) * 181 - 1, page.width, 1);
  }
  return page;
}

export function specimen(nib) {
  const points = new Float32Array([
    3, 3, 8, 6, 12, 9, 20, 4, 1, 0.91, 0, 14, 3, 12, 10, 16, 22, 12, 24, 1.6, 0.78, 2, 7, 5, 5, 9, 6,
    17, 21, 22, 1.3, 0.84, 1, 13, 11, 14, 12, 15, 13, 17, 14, 0.9, 0.7, 3,
  ]);
  inkResponse(points, nib);
  return {
    nib,
    points,
    w: 26,
    h: 26,
    margin: 0,
    count: 4,
    layers: [
      { name: 'Texture', end: 2 },
      { name: 'Structure', end: 4 },
    ],
  };
}
