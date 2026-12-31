import { createCanvas, loadImage } from '@napi-rs/canvas';
import { mkdir, writeFile } from 'node:fs/promises';
import { inkSet } from './ink-proof.mjs';
import { styles, instruments } from '../src/engine/profiles.ts';
import { draw } from '../src/engine/draw.ts';
import { paint } from '../src/engine/render.ts';
import { dryPen } from '../src/engine/pen.ts';
const img = await loadImage('public/chelsea.png');
const src = createCanvas(img.width, img.height);
src.getContext('2d').drawImage(img, 0, 0);
const pixels = src.getContext('2d').getImageData(0, 0, img.width, img.height).data;
await mkdir('reports', { recursive: true });
const list = [
  ...styles.map((style) => ({ style })),
  ...Object.keys(instruments).map((instrument) => ({ instrument })),
  { instrument: 'ballpoint', color: 'black' },
  ...inkSet.map(([instrument, color]) => ({ instrument, color, natural: true })),
];
const out = createCanvas(4 * 340, Math.ceil(list.length / 4) * 270),
  ctx = out.getContext('2d');
ctx.fillStyle = 'white';
ctx.fillRect(0, 0, out.width, out.height);
ctx.font = '16px sans-serif';
ctx.fillStyle = '#132568';
for (const [i, options] of list.entries()) {
  const art = draw(pixels, img.width, img.height, { scene: true, quality: 'draft', ...options });
  const frame = createCanvas(1, 1);
  paint(frame, art, 1020, options.color);
  const x = (i % 4) * 340,
    y = Math.floor(i / 4) * 270;
  ctx.drawImage(frame, x, y, 340, 235);
  ctx.fillText(
    [options.style || options.instrument, options.color, options.natural ? '· natural' : '']
      .filter(Boolean)
      .join(' '),
    x + 14,
    y + 250,
  );
}
await writeFile('reports/swatches.png', out.toBuffer('image/png'));
const records = [];
for (let i = 0; i < 16; i++) {
  const x = 6 + i * 6;
  records.push(x, 5, x + 2, 14, x - 3, 24, x + 3, 35, 0.57 + 0.034 * i, 0.12 + i * 0.053, 0);
}
for (let i = 0; i < 4; i++)
  records.push(8, 10 + i * 5, 29, 12 + i * 5, 52, 9 + i * 5, 101, 12 + i * 5, 1.21, 0.53, 1);
const proof = dryPen(
  {
    w: 106,
    h: 40,
    margin: 0,
    points: new Float32Array(records),
    layers: [{ name: 'Texture', end: records.length / 11 }],
  },
  928371,
);
for (const zoom of [1, 10]) {
  const page = createCanvas(1, 1);
  paint(page, proof, 106 * zoom);
  await writeFile('reports/pen-' + zoom + '.png', page.toBuffer('image/png'));
}
