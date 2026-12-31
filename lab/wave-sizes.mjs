// Isolate sensitivity to image sampling from the effect of changing a
// drawing preset. Keep the framing, seed and output geometry fixed.
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { study } from '../src/engine/framing.ts';
import { fronts } from '../src/engine/breakers.ts';
import { draw } from '../src/engine/draw.ts';
import { cases } from './cases.mjs';
import { transversal } from './swell-metrics.mjs';

const render = process.env.RENDER === '1';
const ids = process.argv.slice(2);
if (!ids.length) throw Error('Pass one or more public study IDs.');
for (const id of ids) {
  const item = cases.find((row) => row.id === id && row.split !== 'blind');
  if (!item) throw Error('Unknown or reserved study ' + id);
  const bytes = await readFile(item.file);
  if (createHash('sha256').update(bytes).digest('hex') !== item.digest)
    throw Error('Unexpected source for ' + id);
  const image = await loadImage(bytes);
  const box = item.sourceCrop ?? item.crop;
  const [, , W, H] = box;
  const row = [];
  for (const size of [320, 510, Math.max(...item.crop.slice(2)), 900, 1365, 2048]) {
    const k = size / Math.max(W, H);
    const w = Math.round(k * W),
      h = Math.round(k * H);
    const g = createCanvas(w, h).getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(image, ...box, 0, 0, w, h);
    const data = g.getImageData(0, 0, w, h).data;
    const field = fronts(study(data, w, h, 384));
    const average = field?.strength.reduce((a, b) => a + b, 0);
    row.push(average === undefined ? '-' : (average / field.strength.length).toFixed(3));
    if (render) {
      const setup = { scene: true, subject: 'landscape', seed: 928371 };
      const ink = (art) => {
        const d = transversal(art, item);
        return d ? (d.mass * d.transverse).toFixed(5) : '-';
      };
      const before = draw(data, w, h, setup);
      const after = draw(data, w, h, { ...setup, breakers: true });
      console.log(id, size, after.breakers ?? 0, ink(before), ink(after));
    }
  }
  console.log(id, 'mean front strength', ...row);
}
