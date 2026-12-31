// Use only the reviewed CC0 crop. Reproduce the browser drawing without
// reading an assisted drawing, matte or lab control points.
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { defaults } from '../src/engine/settings.ts';
import { draw } from '../src/engine/draw.ts';
import { paint } from '../src/engine/render.ts';

const original = await readFile('.local/Happy_white_pomeranian.jpg');
if (
  createHash('sha256').update(original).digest('hex') !==
  '46195e429579dd6631c52f9d53b5e5969ee85210f8d2f08d59525a02dbbaaabb'
)
  throw Error('Expected the reviewed photo.');
const w = 546,
  h = 606,
  canvas = createCanvas(w, h),
  ctx = canvas.getContext('2d');
ctx.imageSmoothingQuality = 'high';
ctx.drawImage(await loadImage(original), 4900, 440, 4550, 5050, 0, 0, w, h);
await writeFile('public/spitz.png', canvas.toBuffer('image/png'));
const pixels = ctx.getImageData(0, 0, w, h).data;
for (const instrument of ['colored pencil', 'ballpoint']) {
  const art = draw(pixels, w, h, { ...defaults, instrument, subject: 'animal' });
  const name = instrument === 'ballpoint' ? 'ink' : 'pencil';
  paint(canvas, art, 1850);
  await writeFile('public/spitz-' + name + '.webp', canvas.toBuffer('image/webp', 89));
  console.log(name, art.count, art.box, art.layers.at(-1).name);
}
