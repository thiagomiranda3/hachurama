import { writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { matchFolders, identical, density } from './match.mjs';
import { measurements, paths, source } from './edge-strips.mjs';
import { patternWindows, spokeTest } from './pattern-metrics.mjs';

const dirs = process.argv.slice(2);
const [base, test] = await matchFolders(dirs, ['pattern']);
assert.ok(!base.pattern && test.pattern > 0);
const rows = [];
const fixed = (v) => v.toFixed(3);
for (const [index, item] of test.studies.entries()) {
  const {
    id,
    subject,
    crop: [, , w, h],
  } = item;
  const prev = base.studies[index],
    before = prev.results[2],
    after = item.results[2];
  assert.deepEqual(item.windows, prev.windows);
  assert.equal(after.variant, subject);
  const changed = after.patterned ?? 0,
    added = after.count - before.count;
  if (!changed) await identical(dirs, id, subject);
  if (added) assert.ok(added > 0 && subject === 'Vehicle' && changed);
  assert.deepEqual(
    after.layers,
    added ? [...before.layers, { name: 'Spokes', end: after.count }] : before.layers,
  );
  const planes = await Promise.all(
    ['assisted', 'universal', subject, subject].map((v, i) => density(dirs[+(i === 3)], id, v)),
  );
  const inspect = ([x, y, a, b]) => {
    assert.ok(x >= 0 && x + a <= w && y >= 0 && y + b <= h, id + ' window outside crop');
    const n = a * b;
    let different = 0,
      shift = 0,
      peak = 0;
    const values = planes.map((p, k) => {
      let mean = 0,
        mae = 0;
      for (let v = y; v < y + b; v++)
        for (let u = x; u < x + a; u++) {
          const i = v * w + u;
          mean += p[i];
          mae += Math.abs(p[i] - planes[0][i]);
          if (k === 3) {
            const diff = Math.abs(p[i] - planes[2][i]);
            if (diff) different++;
            shift += diff;
            peak = Math.max(peak, diff);
          }
        }
      return { mean: mean / n, mae: mae / n };
    });
    return { n, different, shift: shift / n, peak, values };
  };
  const windows = Object.fromEntries(
    Object.entries(patternWindows(item) ?? {}).map(([k, v]) => [k, inspect(v)]),
  );
  const scores = [...prev.results, after].map((p) => ({
    mae: p.score.mae,
    detail: p.detail.mae,
    similarity: p.score.msSSIM,
    photo: p.photo.msSSIM,
    elapsed: p.elapsed,
  }));
  const photo = paths[id] ? await source(item) : null;
  const edges = photo ? measurements(item, photo, planes) : undefined;
  const spokes = spokeTest(item, photo, planes);
  rows.push({ id, split: item.split, changed, added, scores, windows, edges, spokes });
  console.log(
    id,
    changed ? changed + ' lighter, ' + added + ' added' : 'unchanged',
    scores.map((v) => fixed(v.mae)).join('/'),
    Object.entries(windows)
      .map(([key, v]) => key + ' ' + fixed(v.shift))
      .join(' '),
  );
  if (spokes)
    console.log(
      'wire hits',
      spokes.map((s) => s.hits),
      'of',
      spokes[0].count,
    );
}
const group = rows.filter((r) => r.windows.field);
const average = (field) =>
  [0, 1, 2, 3].map((i) => group.reduce((sum, r) => sum + field(r, i), 0) / group.length);
const summary = group.length
  ? {
      count: group.length,
      applied: group.filter((r) => r.changed).length,
      field: average((r, i) => r.windows.field.values[i].mean),
      fieldError: average((r, i) => r.windows.field.values[i].mae),
      full: average((r, i) => r.scores[i].mae),
      detail: average((r, i) => r.scores[i].detail),
    }
  : {};
console.log(summary);
await writeFile(join(dirs[1], 'patterns.json'), JSON.stringify({ rows, summary }, null, 2));
