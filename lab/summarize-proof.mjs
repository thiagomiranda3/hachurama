// Aggregate runs from proof-suite. Keep raw window names separate. A
// thumbnail is a page observation and must not receive a vote as a detail.
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { digest, original, settings } from './matching.mjs';
import { cases } from './cases.mjs';
import { average, compact } from './registration.mjs';

const dirs = process.argv.slice(2);
if (!dirs.length) throw Error('Supply trial folders containing comparisons.json.');
const controls = new Map(),
  unique = new Set(),
  rows = [];
let source;
for (const dir of dirs) {
  const run = JSON.parse(await readFile(dir + '/comparisons.json'));
  source ??= run.sourceDigest;
  assert.equal(run.sourceDigest, source);
  assert.equal(run.original, original);
  const medium = run.settings.instrument;
  assert.ok(['ballpoint', 'colored pencil', 'graphite'].includes(medium));
  assert.deepEqual(run.settings, {
    subject: 'universal',
    quality: 'normal',
    style: 'realistic',
    scene: true,
    seed: settings.seed,
    instrument: medium,
    ...(medium === 'graphite' ? { natural: true } : {}),
  });
  for (const study of run.studies) {
    const spec = cases.find((s) => s.id === study.id);
    assert.ok(spec);
    for (const key of ['windows', 'crop', 'digest', 'split', 'group'])
      assert.deepEqual(study[key], spec[key]);
    const id = study.id,
      key = medium + '/' + id;
    const base = study.results[0];
    assert.equal(base.name, 'Universal');
    const control = [study.count, base.sha256, study.proofDigest];
    if (controls.has(key)) assert.deepEqual(controls.get(key), control);
    controls.set(key, control);
    for (const q of study.results) {
      assert.equal(q.file, id + '-' + q.name + '.png');
      assert.equal(digest(await readFile(dir + '/' + q.file)), q.sha256);
      assert.equal(q.count, study.count);
      const index = key + '/' + q.name;
      if (unique.has(index)) {
        assert.equal(q.name, 'Universal', 'Repeated candidate');
        continue;
      }
      unique.add(index);
      const metrics = {};
      for (const [k, r] of Object.entries(q.regions)) {
        metrics[k] = {
          ...r,
          delta: r.mae - base.regions[k].mae,
          bias: r.value - study.target[k].value,
          contrastDelta: r.contrast - study.target[k].contrast,
          reserveDelta: r.white - study.target[k].white,
        };
      }
      rows.push({
        id,
        medium,
        split: spec.split,
        name: q.name,
        marks: q.count,
        unchanged: Number(q.sha256 === base.sha256),
        page: q.regions.thumbnail.mae,
        detail: q.detail,
        bias: metrics.thumbnail.bias,
        contrast: metrics.thumbnail.contrastDelta,
        pageDelta: metrics.thumbnail.delta,
        detailDelta: q.detail - base.detail,
        baseMs: study.baseMs,
        preparation: study.prepMs,
        plan: q.planMs,
        paint: q.paintMs,
        svg: q.svgBytes,
        write: q.svgMs,
        peak: q.peakKiB,
        studio: q.measurements?.studioMs,
        turns: q.measurements?.turns?.rate,
        metrics,
        stats: q.stats,
        measurements: q.measurements,
      });
    }
  }
}
const bins = new Map();
for (const r of rows) {
  for (const stage of [r.split, 'all']) {
    const key = [r.medium, stage, r.name].join('/');
    if (!bins.has(key)) bins.set(key, []);
    bins.get(key).push(r);
  }
}
const summary = [];
for (const [name, group] of bins) {
  const high = group.reduce((u, v) => (u.detail > v.detail ? u : v));
  const regression = group.reduce((u, v) => (u.detailDelta > v.detailDelta ? u : v));
  const result = {
    name,
    n: group.length,
    worst: high.id,
    worstDetail: high.detail,
    harm: regression.id,
    largestDelta: regression.detailDelta,
    improved: group.filter((r) => r.detailDelta < 0).length,
    exports: group.filter((r) => r.svg).length,
  };
  for (const key of Object.keys(group[0])) {
    const a = group.map((r) => r[key]).filter(Number.isFinite);
    if (a.length)
      result[key] =
        key === 'peak'
          ? Math.max(...a)
          : key === 'unchanged'
            ? a.reduce((a, b) => a + b, 0)
            : average(a);
  }
  summary.push(result);
}
console.log(JSON.stringify(compact({ source, summary, rows }), null, 2));
