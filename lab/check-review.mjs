// Audit the fixed P16 matrix and produce registered inspection strips.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { engineVersion, reviewHash, trials } from './review.mjs';
import { reviewStudies } from './review-studies.mjs';
import { anchor } from './anchors.mjs';
import { density } from './match.mjs';

const dir = process.argv[2];
if (!dir) throw Error('Pass the folder of a completed independent review.');
const manifest = JSON.parse(await readFile(join(dir, 'manifest.json')));
assert.deepEqual(manifest.review, { engineVersion, hash: reviewHash });
assert.equal(manifest.quality, 'normal');
assert.deepEqual(manifest.settings, { scene: true, seed: 928371 });
assert.deepEqual(
  manifest.studies.map((e) => e.id),
  reviewStudies.map((e) => e.id),
);

const windows = {
  weather: [
    [181, 208, 50, 30],
    [269, 200, 52, 29],
    [202, 296, 131, 48],
  ],
  daylight: [
    [187, 146, 40, 25],
    [251, 145, 42, 27],
    [203, 201, 74, 44],
  ],
};
const fixed = (x, n = 3) => Number(x.toFixed(n));
const signed = (v) => v.toFixed(4);
for (const [index, study] of manifest.studies.entries()) {
  const { id, subject, results } = study;
  assert.equal(study.split, 'blind');
  for (const name of ['digest', 'sourceCrop', 'crop', 'region', 'subject'])
    assert.deepEqual(study[name], reviewStudies[index][name]);
  assert.deepEqual(study.methods, trials(subject));
  assert.deepEqual(
    results.map((r) => r.variant),
    ['assisted', 'universal', ...Object.keys(trials(subject))],
  );
  const universal = results[1];
  const original = await readFile(join(dir, id + '-universal.png'));
  const ink = await density(dir, id, 'universal');
  console.log('\n' + id, 'Auto chose', results[3].resolved);
  for (const [i, r] of results.entries()) {
    if (!i) continue;
    assert.deepEqual(r.frame, universal.frame);
    const identical = original.equals(await readFile(join(dir, id + '-' + r.variant + '.png')));
    if (r.variant === 'Auto' && r.resolved === 'universal') assert.ok(identical);
    const values = [
      r.photo.msSSIM - universal.photo.msSSIM,
      r.photo.fineEdgeF1 - universal.photo.fineEdgeF1,
      r.photo.recall - universal.photo.recall,
      r.detail.msSSIM - universal.detail.msSSIM,
    ];
    const extra = [];
    if (r.protected !== undefined) extra.push(r.protected ? 'protected' : 'abstained');
    if (r.foreground !== undefined) extra.push('foreground', fixed(r.foreground));
    if (r.seascape) extra.push('horizon', fixed(r.seascape.level));
    if (r.crossings?.changed) extra.push('turned', r.crossings.changed);
    if (windows[id]) {
      const other = await density(dir, id, r.variant);
      const movement = windows[id].map((w) => {
        const [, a, b] = anchor(ink, study.crop[2], w);
        const [, c, d] = anchor(other, study.crop[2], w);
        return fixed(Math.hypot(a - c, b - d));
      });
      extra.push('centers', movement.join('/'));
    }
    if (id === 'alert' && r.variant === 'Tools') {
      // Relate the visible loss to independent local ink mass. These four
      // windows were recorded after inspection and have no role in rendering.
      const other = await density(dir, id, r.variant);
      const mass = (a, x, y, w, h) => {
        let m = 0;
        for (let j = y; j < y + h; j++) for (let k = x; k < x + w; k++) m += a[j * study.crop[2] + k];
        return m;
      };
      const regions = [
        [111, 86, 42, 49],
        [251, 157, 39, 24],
        [335, 148, 15, 15],
        [354, 177, 43, 45],
      ];
      extra.push(
        'ear/near eye/far eye/nose',
        regions.map((box) => fixed(mass(other, ...box) / mass(ink, ...box))).join('/'),
      );
    }
    console.log(
      r.variant.padEnd(13),
      ...values.map(signed),
      'ink',
      fixed(r.score.ink),
      ...(identical ? ['same'] : []),
      ...extra,
    );
  }
  // Read the photo and files directly, never a screenshot. The original
  // is in the left column and every drawn crop uses the same frame.
  const size = 510,
    margin = 9;
  const [x, y, w, h] = study.region;
  const [, , W, H] = study.crop;
  const [l, t, sw, sh] = study.sourceCrop;
  const scale = size / Math.max(w, h);
  const width = Math.round(w * scale),
    height = Math.round(h * scale);
  const stripe = createCanvas(4 * width + margin * 3, height),
    ctx = stripe.getContext('2d');
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, stripe.width, stripe.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    await loadImage(study.file),
    l + (x * sw) / W,
    t + (y * sh) / H,
    (w * sw) / W,
    (h * sh) / H,
    0,
    0,
    width,
    height,
  );
  for (const [col, i] of [0, 1, 4].entries()) {
    const r = results[i];
    const img = await loadImage(join(dir, id + '-' + r.variant + '.png'));
    const [L, T, SW, SH] = r.frame;
    ctx.drawImage(
      img,
      L + (x * SW) / W,
      T + (y * SH) / H,
      (w * SW) / W,
      (h * SH) / H,
      (col + 1) * (width + margin),
      0,
      width,
      height,
    );
  }
  await writeFile(join(dir, id + '-strip.webp'), stripe.toBuffer('image/webp', 93));
}
