// Compare the shipped automatic cut with unchanged full-frame Animal and
// Universal. Hand outlines and eye coordinates are for evaluation only.
import assert from 'node:assert/strict';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { cases } from './cases.mjs';
import { separate } from '../src/engine/background.ts';

const dirs = process.argv.slice(2);
if (dirs.length !== 2) throw Error('Supply the original and quiet Animal lab folders.');
const [base, proposal] = await Promise.all(
  dirs.map(async (d) => JSON.parse(await readFile(join(d, 'manifest.json')))),
);
for (const key of [
  'settings',
  'baseline',
  'quality',
  'expression',
  'coat',
  'fringe',
  'style',
  'adaptive',
  'surfaceLines',
  'geometry',
  'fibers',
])
  assert.deepEqual(proposal[key], base[key], key);
assert.equal(base.quiet, 0);
assert.equal(proposal.quiet, 1);
assert.deepEqual(
  base.studies.map((s) => s.id),
  proposal.studies.map((s) => s.id),
);
const eyes = {
  gate: [
    [188, 255, 13],
    [290, 287, 19],
  ],
  market: [
    [173, 245, 9],
    [251, 250, 12],
  ],
  tilt: [
    [230, 187, 17],
    [365, 246, 14],
  ],
  charcoal: [
    [228, 203, 10],
    [338, 202, 8],
  ],
  pearl: [
    [301, 177, 7],
    [362, 177, 4],
  ],
  terrace: [
    [194, 299, 8],
    [272, 298, 7],
  ],
};
async function data(name, w, h, box) {
  const img = await loadImage(name);
  const ctx = createCanvas(w, h).getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, ...(box ?? [0, 0, img.width, img.height]), 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h).data;
}
const rows = [];
for (const trial of proposal.studies) {
  const { id, digest, crop, split } = trial;
  if (split === 'blind' && process.env.BLIND !== '1') continue;
  const study = cases.find((x) => x.id === id);
  const previous = base.studies.find((x) => x.id === id);
  assert.equal(study.digest, digest);
  for (const key of ['digest', 'crop', 'sourceCrop', 'region', 'split', 'group'])
    assert.deepEqual(trial[key], previous[key]);
  const [, universal, after] = trial.results,
    before = previous.results[2];
  assert.equal(before.variant, 'Animal');
  assert.equal(after.variant, 'Animal');
  assert.deepEqual(before.frame, after.frame);
  const assertSame = async (name) => {
    const files = await Promise.all(dirs.map((d) => readFile(join(d, id + '-' + name + '.png'))));
    assert.ok(files[0].equals(files[1]), id + ' ' + name + ' changed');
  };
  await assertSame('assisted');
  await assertSame('universal');
  const [left, top, w, h] = crop;
  const row = {
    id,
    split,
    coverage: after.foreground ?? null,
    universal: universal.score.mae,
    original: before.score.mae,
    quiet: after.score.mae,
    detailBefore: before.detail.mae,
    detailAfter: after.detail.mae,
  };
  rows.push(row);
  if (!after.foreground) {
    await assertSame('Animal');
    continue;
  }
  if (!study.paper) continue;
  const matte = separate(await data(study.file, w, h, study.sourceCrop ?? crop), w, h);
  assert.equal(matte.coverage, after.foreground);
  const [a, b] = await Promise.all(dirs.map((d) => data(join(d, id + '-Animal-aligned.png'), w, h)));
  const shade = (p, i) => 1 - (0.34 * p[4 * i] + 0.57 * p[4 * i + 1] + 0.09 * p[4 * i + 2]) / 255;
  let eye = 0,
    drift = 0,
    changed = 0,
    outA = 0,
    outB = 0,
    inA = 0,
    inB = 0,
    overlap = 0,
    union = 0;
  for (let i = 0; i < w * h; i++) {
    const x = i % w,
      y = Math.floor(i / w);
    const ref = study.paper(x + left, y + top);
    const coverage =
      matte.mask[
        Math.floor(((y + 0.5) * matte.h) / h) * matte.w + Math.floor(((x + 0.5) * matte.w) / w)
      ];
    overlap += Number(coverage >= 0.5 && ref >= 0.5);
    union += Number(coverage >= 0.5 || ref >= 0.5);
    const p = shade(a, i),
      q = shade(b, i);
    if (ref <= 0.025) {
      outA += p;
      outB += q;
    }
    if (ref >= 0.975) {
      inA += p;
      inB += q;
    }
    if (eyes[id]?.some(([cx, cy, r]) => (x + left - cx) ** 2 + (y + top - cy) ** 2 <= r * r)) {
      eye++;
      drift += Math.abs(p - q);
      changed += Number(p !== q);
    }
  }
  Object.assign(row, {
    intersectionOverUnion: overlap / union,
    surroundRemoved: 1 - outB / outA,
    insideRetained: inB / inA,
    eyeSamples: eye,
    eyePixelsChanged: changed,
    eyeMeanDifference: eye ? drift / eye : null,
  });
}
console.table(
  rows.map((r) =>
    Object.fromEntries(
      Object.entries(r).map(([k, v]) => [k, typeof v === 'number' ? +v.toFixed(5) : v]),
    ),
  ),
);
await writeFile(join(dirs[1], 'backgrounds.json'), JSON.stringify(rows, null, 2) + '\n');
