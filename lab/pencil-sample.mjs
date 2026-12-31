// Rebuild only the reviewed CC0 cat. Do not take arbitrary input paths.
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { defaults } from '../src/engine/settings.ts';
import { draw } from '../src/engine/draw.ts';
import { paint } from '../src/engine/render.ts';

const source = await readFile('public/chelsea.png');
if (
  createHash('sha256').update(source).digest('hex') !==
  '596aa1e7cb875eb79f437e310381d26b338a81c2da23439704a73c4651e8c4bb'
)
  throw Error('Expected the reviewed CC0 photo.');
const photo = await loadImage(source);
const { width: w, height: h } = photo;
const canvas = createCanvas(w, h),
  context = canvas.getContext('2d');
context.drawImage(photo, 0, 0);
const art = draw(context.getImageData(0, 0, w, h).data, w, h, {
  ...defaults,
  instrument: 'colored pencil',
});
paint(canvas, art, 1850);
await writeFile('public/pencil.webp', canvas.toBuffer('image/webp', 89));
console.log(art.count + ' strokes', art.subject, art.box);
