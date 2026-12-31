import assert from 'node:assert/strict';
import { join } from 'node:path';
import { writeFile } from 'node:fs/promises';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { matchFolders, identical } from './match.mjs';
import { gestures } from './guide-trials.mjs';
import { featureWindows } from './anchors.mjs';

const dirs = process.argv.slice(2);
const [before, after] = await matchFolders(dirs, ['guidance']);
assert.ok(!before.guidance && after.guidance);

async function image(dir, id, variant) {
  const img = await loadImage(join(dir, id + '-' + variant + '.png'));
  const ctx = createCanvas(img.width, img.height).getContext('2d');
  ctx.drawImage(img, 0, 0);
  return ctx;
}
const results = [];
for (const [i, study] of after.studies.entries()) {
  const {
    id,
    crop: [, , w, h],
    results: [, universal, art],
  } = study;
  const base = before.studies[i].results[2],
    { frame, variant, brush } = art;
  assert.deepEqual(base.layers, art.layers);
  assert.equal(base.count, art.count);
  if (!brush.changed) await identical(dirs, id, variant);
  const prints = await Promise.all(dirs.map((d) => image(d, id, variant)));
  // Compare the rendered pixels of neighboring surfaces at output scale.
  // A stroke might enter a control rectangle even with its center outside.
  function difference([x, y, width, height]) {
    const X = Math.ceil(frame[0] + (frame[2] * x) / w),
      Y = Math.ceil(frame[1] + (frame[3] * y) / h);
    const r = Math.floor(frame[0] + (frame[2] * (x + width)) / w) - X;
    const s = Math.floor(frame[1] + (frame[3] * (y + height)) / h) - Y;
    assert.ok(
      X >= 0 &&
        Y >= 0 &&
        r > 0 &&
        s > 0 &&
        X + r <= prints[0].canvas.width &&
        Y + s <= prints[0].canvas.height,
    );
    const [a, b] = prints.map((ctx) => ctx.getImageData(X, Y, r, s).data);
    let changed = 0,
      peak = 0;
    for (let j = 0; j < a.length; j += 4) {
      const d = Math.max(
        Math.abs(a[j] - b[j]),
        Math.abs(a[j + 1] - b[j + 1]),
        Math.abs(a[j + 2] - b[j + 2]),
      );
      peak = Math.max(peak, d);
      if (d) changed++;
    }
    return { pixels: r * s, changed, peak };
  }
  const neighbor = difference(gestures[id][2]);
  const face = after.expression ? (featureWindows[id] ?? []).map(difference) : [];
  if (after.guidance === 'guide') {
    assert.equal(brush.structure, 0);
    assert.equal(brush.pressure, 0);
    for (const region of face) assert.equal(region.changed, 0, id + ' expression moved');
  }
  const row = {
    id,
    neighbor,
    face,
    ...brush,
    photo: [universal, base, art].map((r) => r.photo.msSSIM),
    directed: [universal, base, art].map((r) => r.detail.msSSIM),
  };
  console.log(
    id,
    brush.changed,
    'strokes,',
    brush.beyond,
    'outside,',
    neighbor.changed,
    'changed pixels of',
    neighbor.pixels,
  );
  results.push(row);
}
await writeFile(join(dirs[1], 'guidance.json'), JSON.stringify(results, null, 2) + '\n');
const sum = (fn) => results.reduce((s, row) => s + fn(row), 0);
console.log({
  changed: sum((x) => x.changed),
  outside: sum((x) => x.beyond),
  structure: sum((x) => x.structure),
  changedPixels: sum((x) => x.neighbor.changed),
  pixels: sum((x) => x.neighbor.pixels),
  meanError: ['before', 'after'].map(
    (k) => sum((x) => x.changed * x[k]) / (sum((x) => x.changed) || 1),
  ),
  photo: [0, 1, 2].map((i) => sum((x) => x.photo[i]) / results.length),
  detail: [0, 1, 2].map((i) => sum((x) => x.directed[i]) / results.length),
});
