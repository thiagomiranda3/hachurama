import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { join } from 'node:path';

// Regions measured on the photographs, independent of the algorithm's estimates.
// The engine never sees these boxes. Verify the two eyes separately.
const features = {
  jemison: [
    [138, 293, 77, 60],
    [274, 289, 74, 65],
    [185, 436, 125, 66],
  ],
  fisher: [
    [155, 252, 75, 57],
    [266, 242, 74, 60],
    [205, 349, 103, 63],
  ],
  astronaut: [
    [42, 80, 30, 22],
    [86, 81, 32, 22],
    [49, 122, 58, 28],
  ],
};
const uncertain = ['covered', 'rest', 'spectacles', 'beard', 'crew', 'stage', 'reunion', 'gesture'];
const dir = process.argv[2];
if (!dir) throw Error('Pass an expression comparison folder');
const run = JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8'));
assert.ok(run.expression && !run.geometry && !run.adaptive);
assert.equal(run.quality, 'normal');
function darkness(image) {
  const ctx = createCanvas(image.width, image.height).getContext('2d');
  ctx.drawImage(image, 0, 0);
  const data = ctx.getImageData(0, 0, image.width, image.height).data;
  return Float32Array.from({ length: image.width * image.height }, (_, i) => 1 - data[4 * i + 1] / 255);
}
function anchor(ink, W, [x, y, w, h]) {
  let mass = 0,
    mx = 0,
    my = 0;
  for (let j = y; j < y + h; j++)
    for (let i = x; i < x + w; i++) {
      const v = ink[j * W + i] ** 2;
      mass += v;
      mx += i * v;
      my += j * v;
    }
  assert.ok(mass > 0);
  return [mass, mx / mass, my / mass];
}
for (const id of [...uncertain, ...Object.keys(features)]) {
  const row = run.studies.find((s) => s.id === id);
  assert.ok(row, 'Missing study ' + id);
  const [, base, person] = row.results;
  assert.equal(base.variant, 'universal');
  assert.equal(person.variant, 'Person');
  assert.deepEqual(base.frame, person.frame);
  assert.equal(person.count, base.count);
  const [a, b] = await Promise.all(
    ['universal', 'Person'].map((name) => readFile(join(dir, id + '-' + name + '.png'))),
  );
  if (uncertain.includes(id)) {
    assert.equal(person.expressionConfidence, undefined, id + ' must abstain');
    assert.ok(a.equals(b), id + ' changed on abstention');
    console.log(id, 'unchanged');
    continue;
  }
  assert.ok(person.expressionConfidence > 0.58, id + ' missing response');
  const [left, right] = await Promise.all(
    ['universal', 'Person'].map(async (name) =>
      darkness(await loadImage(join(dir, id + '-' + name + '-aligned.png'))),
    ),
  );
  const shift = features[id].map((rect) => {
    const [A, x, y] = anchor(left, row.crop[2], rect);
    const [B, u, v] = anchor(right, row.crop[2], rect);
    assert.ok(Math.abs(B / A - 1) < 0.05, id + ' changed ink mass by more than 5%');
    return Math.hypot(x - u, y - v);
  });
  assert.ok(Math.max(...shift) < 0.5, id + ' ink center moved half a registered pixel');
  console.log(
    id,
    'maximum ink shift',
    Math.max(...shift).toFixed(4),
    'px',
    'detail MAE',
    base.detail.mae.toFixed(5),
    person.detail.mae.toFixed(5),
  );
}
