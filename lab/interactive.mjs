import { createCanvas, loadImage } from '@napi-rs/canvas';
import { frameCache } from '../src/engine/cache.ts';
import { draw } from '../src/engine/draw.ts';
import { resolve } from '../src/engine/profiles.ts';
import { edit } from '../src/engine/edits.ts';
import { damage } from '../src/engine/spatial.ts';
import assert from 'node:assert/strict';
const img = await loadImage('public/chelsea.png');
const { width: w, height: h } = img;
const ctx = createCanvas(w, h).getContext('2d');
ctx.drawImage(img, 0, 0);
const pixels = ctx.getImageData(0, 0, w, h).data;
const options = resolve(pixels, w, h, { scene: true });
const frame = frameCache();
function timed(label, job) {
  const start = performance.now(),
    result = job();
  console.log(label, (performance.now() - start).toFixed(2), 'ms');
  return result;
}
const first = timed('Cold frame', () => frame(pixels, w, h, options));
const again = timed('Same image', () => frame(pixels.slice(), w, h, options));
assert.equal(first, again);
const art = draw(pixels, w, h, { scene: true });
const marks = Array.from({ length: 40 }, (_, i) => ({
  tool: ['protect', 'lighten', 'fur', 'direction'][i % 4],
  radius: 0.035,
  amount: 0.65,
  path: [0.12 + i * 0.017, 0.5, 0.35, 0.55, 0.4, 0.5, 0.17 + i * 0.017, 0.53],
}));
const full = timed('Exhaustive', () => edit(art, marks, false));
const indexed = timed('Indexed with setup', () => edit(art, marks));
const prev = timed('Indexed reuse', () => edit(art, marks.slice(0, -1)));
assert.deepEqual(indexed.points, full.points);
const region = timed('Local replay selection', () => damage(prev, indexed));
console.log(region.sketch.count, 'of', art.count, 'strokes');
assert.ok(region.sketch.count < art.count * 0.1);
