import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { matchFolders, identical, density } from './match.mjs';
import { shoreWindows } from './swell-metrics.mjs';

const dirs = process.argv.slice(2);
const [base, test] = await matchFolders(dirs, ['breakers']);
assert.ok(!base.breakers && test.breakers);
const rows = [];
const fixed = (x) => x.toFixed(4);
for (const [idx, study] of test.studies.entries()) {
  const {
    id,
    subject,
    crop: [, , w, h],
  } = study;
  const prev = base.studies[idx];
  const after = study.results[2],
    before = prev.results[2];
  assert.equal(subject, 'Landscape');
  assert.equal(after.variant, subject);
  assert.equal(after.count, before.count);
  assert.deepEqual(after.layers, before.layers);
  assert.deepEqual(after.seascape, before.seascape);
  assert.deepEqual(prev.windows, study.windows);
  if (study.registeredSubject && study.registeredSubject !== subject)
    assert.equal(after.breakers, undefined, 'False positive in ' + id);
  if (!after.breakers) await identical(dirs, id, subject);
  const ink = await Promise.all(
    ['assisted', 'universal', subject, subject].map((v, i) => density(dirs[+(i === 3)], id, v)),
  );
  const plates = [...prev.results, after];
  const scores = plates.map((s) => ({
    drawing: s.score.msSSIM,
    photo: s.photo.msSSIM,
    detail: s.detail.mae,
    direction: s.transversal,
    crossing: s.transversal && s.transversal.mass * s.transversal.transverse,
  }));
  function inspect([x, y, r, t]) {
    assert.ok(x > 0 && y > 0 && x + r < w && y + t < h);
    let peak = 0,
      delta = 0,
      equal = 0;
    const count = r * t;
    const values = ink.map((a) => {
      let mean = 0,
        mae = 0,
        dx = 0,
        dy = 0;
      for (let v = y; v < y + t; v++) {
        for (let u = x, i = w * v + x; u < x + r; u++, i++) {
          mean += a[i];
          mae += Math.abs(a[i] - ink[0][i]);
          dx += Math.abs(a[i + 1] - a[i - 1]);
          dy += Math.abs(a[i + w] - a[i - w]);
          if (a === ink[3]) {
            const d = Math.abs(a[i] - ink[2][i]);
            peak = Math.max(peak, d);
            equal += Number(!d);
            delta += d;
          }
        }
      }
      return { mean: mean / count, mae: mae / count, variation: dx / (dx + dy || 1) };
    });
    return { delta: delta / count, peak, equal, count, values };
  }
  const windows = Object.fromEntries(
    Object.entries(shoreWindows(study) ?? {}).map(([key, box]) => [key, inspect(box)]),
  );
  rows.push({ id, split: study.split, changed: after.breakers ?? 0, scores, windows });
  console.log(
    id,
    after.breakers ?? 'unchanged',
    windows.breaker ? scores.map((s) => fixed(s.crossing)).join(' ') : '',
    Object.entries(windows)
      .map(([k, v]) => k + ' ' + fixed(v.delta))
      .join(' '),
  );
}
const hits = rows.filter((r) => r.windows.breaker);
function mean(fn) {
  return [0, 1, 2, 3].map((i) => hits.reduce((sum, r) => sum + fn(r, i), 0) / hits.length);
}
function weighted(fn) {
  const total = hits.reduce((sum, r) => sum + r.windows.breaker.count, 0);
  return [0, 1, 2, 3].map(
    (i) => hits.reduce((sum, r) => sum + fn(r, i) * r.windows.breaker.count, 0) / total,
  );
}
const summary = hits.length
  ? {
      cases: hits.length,
      changed: hits.filter((row) => row.changed).length,
      crossing: mean((r, i) => r.scores[i].crossing),
      error: mean((r, i) => Math.abs(r.scores[i].crossing - r.scores[0].crossing)),
      errorByArea: weighted((r, i) => Math.abs(r.scores[i].crossing - r.scores[0].crossing)),
      maeByArea: weighted((r, i) => r.windows.breaker.values[i].mae),
      density: mean((r, i) => r.windows.breaker.values[i].mean),
      mae: mean((r, i) => r.windows.breaker.values[i].mae),
      variation: mean((r, i) => r.windows.breaker.values[i].variation),
      photo: mean((r, i) => r.scores[i].photo),
      drawing: mean((r, i) => r.scores[i].drawing),
    }
  : {};
for (const [label, v] of Object.entries(summary))
  console.log(label, Array.isArray(v) ? v.map(fixed).join(' ') : v);
await writeFile(join(dirs[1], 'breakers.json'), JSON.stringify({ summary, rows }, null, 2));
