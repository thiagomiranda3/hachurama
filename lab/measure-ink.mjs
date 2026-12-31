import { inkSet, sectionsFor, contactSheet } from './ink-proof.mjs';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { marks } from './mark-sources.mjs';
import { scan, statistics } from './sections.mjs';
const sheet = createCanvas(1300, 8 * 122 + 66),
  view = sheet.getContext('2d');
view.fillStyle = 'white';
view.fillRect(0, 0, sheet.width, sheet.height);
view.fillStyle = '#12204a';
view.font = 'bold 21px sans-serif';
view.fillText('Real marks · local scale', 260, 37);
view.fillText('Natural tips · 12 pixels per unit', 780, 37);
view.font = '19px sans-serif';
const physical = [];
for (const { file, id, dpi, samples, digest } of marks) {
  const raw = await readFile(file);
  if (createHash('sha256').update(raw).digest('hex') !== digest)
    throw Error('Unexpected reference ' + id);
  const img = await loadImage(raw),
    ctx = createCanvas(img.width, img.height).getContext('2d');
  ctx.drawImage(img, 0, 0);
  for (const [instrument, segments] of Object.entries(samples)) {
    const sets = segments.map((line) => scan(ctx, line));
    const result = statistics(sets);
    if (sets.some((s) => s.coverage < 0.78))
      console.warn(
        id,
        sets.map((s) => [s.coverage, statistics([s]).widths]),
      );
    const center = 120 + 122 * physical.length;
    const [x, y, x2, y2] = segments[0];
    const zoom = Math.min(17, 24 / result.widths[1]);
    view.fillText(instrument, 20, center - 6);
    view.fillText(id, 20, center + 18);
    view.save();
    view.beginPath();
    view.rect(254, center - 50, 484, 100);
    view.clip();
    view.translate(496, center);
    view.rotate(-Math.atan2(y2 - y, x2 - x));
    view.scale(zoom, zoom);
    view.drawImage(img, -(x + x2) / 2, -(y + y2) / 2);
    view.restore();
    const [nib, color] = inkSet.find(
      ([name, palette]) => name === instrument || palette + ' ' + name === instrument,
    );
    const { page } = sectionsFor(nib, color);
    view.drawImage(page, 210, 25, 355, 51, 780, center - 38, 490, 74);
    physical.push({ id, instrument, dpi, ...result });
    console.log(id, instrument, JSON.stringify(result));
  }
}
await mkdir('reports', { recursive: true });
await writeFile('reports/ink-comparison.png', sheet.toBuffer('image/png'));
await writeFile('reports/physical-ink.json', JSON.stringify(physical, null, 2) + '\n');

const digital = [];
for (const [nib, color] of inkSet) {
  const { stats } = sectionsFor(nib, color);
  digital.push({ nib, color, ...stats });
  console.log(nib, color, stats.widths, stats.depths);
}
await writeFile('reports/digital-ink.json', JSON.stringify(digital, null, 2) + '\n');
await writeFile('reports/ink-lines.png', contactSheet().toBuffer('image/png'));
