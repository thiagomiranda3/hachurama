import { anchor, darkness, portraitWindows as features } from './anchors.mjs';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { loadImage } from '@napi-rs/canvas';
import { join } from 'node:path';

// Regions measured on the photographs, independent of the algorithm's estimates.
// The engine never sees these boxes. Verify the two eyes separately.
const uncertain = ['covered', 'rest', 'spectacles', 'beard', 'crew', 'stage', 'reunion', 'gesture'];
const dir = process.argv[2];
if (!dir) throw Error('Pass an expression comparison folder');
const run = JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8'));
assert.ok(run.expression && !run.geometry && !run.adaptive);
assert.equal(run.quality, 'normal');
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
