import { createCanvas, loadImage } from '@napi-rs/canvas';
import { readFile, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { calibrated, scanContact } from '../src/engine/contact.ts';
import { encodePen } from '../src/engine/pen-file.ts';
import { samples } from './contact-sources.mjs';

const dir = 'reports/contact/';
const probes = JSON.parse(await readFile(dir + 'measurements.json', 'utf8'));
assert.equal(probes.length, samples.length);
const results = [];
for (const [i, row] of probes.entries()) {
  assert.equal(row.name, samples[i][0]);
  const img = await loadImage(dir + i + '.png');
  const trials = [];
  for (const factor of i < 3 ? [1, 0.8, 0.5, 0.4, 0.3, 0.25, 0.2] : [1]) {
    const w = Math.round(img.width * factor),
      h = Math.round(img.height * factor);
    const ctx = createCanvas(w, h).getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, w, h);
    const ppmm = (row.ppm * w) / img.width;
    const trial = { ppmm, factor };
    try {
      trial.contact = scanContact(ctx.getImageData(0, 0, w, h).data, w, h, ppmm);
      trial.errorMm = trial.contact.widthMm[1] - row.manualMm;
    } catch (err) {
      trial.reason = err.message;
    }
    trials.push(trial);
    if (i < 3 && factor >= 0.3) {
      assert.ok(trial.contact && Math.abs(trial.errorMm) < 0.05, row.name + ' at ' + factor);
      if (factor === 1)
        await writeFile(
          dir + row.name.split(' ').at(-1) + '.json',
          encodePen(calibrated(trial.contact)),
        );
    }
  }
  results.push({ name: row.name, reference: row.manualMm, trials });
  console.log(
    row.name,
    row.manualMm.toFixed(3),
    trials.map((t) => t.contact?.widthMm[1].toFixed(3) ?? 'skip').join(' '),
  );
}
const w = (i) => results[i].trials[0].contact?.widthMm[1];
assert.ok(Math.abs(w(3) - w(4)) < 0.08, 'Scale changed the broad downstroke');
assert.ok(w(0) > w(1) && w(1) > w(2), 'Wrong full-size order');
assert.ok(!w(8) && !w(10), 'Low-resolution fingers should not determine a pen');
await writeFile(dir + 'results.json', JSON.stringify(results, null, 2) + '\n');
