// Render a registered contact strip from an already matched experiment.
// Output stays in the second lab folder until reviewed for publication.
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { join } from 'node:path';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { identical } from './match.mjs';

const [before, after, id, rectangle] = process.argv.slice(2);
if (!before || !after || !id || !/^[a-z0-9-]+$/.test(id))
  throw Error('Supply before and after lab paths, a study ID and an optional x,y,width,height.');
const [a, b] = await Promise.all(
  [before, after].map(async (dir) => {
    const manifest = JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8'));
    const row = manifest.studies.find((s) => s.id === id);
    assert.ok(row, 'Choose a study present in both folders.');
    return row;
  }),
);
for (const key of ['digest', 'crop', 'sourceCrop']) assert.deepEqual(a[key], b[key]);
for (const kind of ['assisted', 'universal']) await identical([before, after], id, kind);
assert.deepEqual(a.results[2].frame, b.results[2].frame);
const bytes = await readFile(b.file);
assert.equal(createHash('sha256').update(bytes).digest('hex'), b.digest);
const [, , w, h] = b.crop;
const [x, y, width, height] = rectangle === undefined ? [0, 0, w, h] : rectangle.split(',').map(Number);
assert.ok(
  [x, y, width, height].every(Number.isInteger) &&
    x >= 0 &&
    y >= 0 &&
    width > 0 &&
    height > 0 &&
    x + width <= w &&
    y + height <= h,
);
const scale = 500 / Math.max(width, height),
  W = Math.round(width * scale),
  H = Math.round(height * scale),
  gap = 12;
const canvas = createCanvas(W * 5 + gap * 4, H),
  ctx = canvas.getContext('2d');
ctx.fillStyle = 'white';
ctx.fillRect(0, 0, canvas.width, H);
ctx.imageSmoothingQuality = 'high';
function place(image, [l, t, r, s], index) {
  ctx.drawImage(
    image,
    l + (x * r) / w,
    t + (y * s) / h,
    (width * r) / w,
    (height * s) / h,
    index * (W + gap),
    0,
    W,
    H,
  );
}
place(await loadImage(bytes), b.sourceCrop ?? b.crop, 0);
const columns = [
  [before, a.results[0]],
  [before, a.results[1]],
  [before, a.results[2]],
  [after, b.results[2]],
];
for (const [i, [dir, result]] of columns.entries()) {
  place(await loadImage(join(dir, id + '-' + result.variant + '.png')), result.frame, i + 1);
}
const file = join(after, id + '-detail.webp');
await writeFile(file, canvas.toBuffer('image/webp', 94));
console.log(file);
