// Merge batches only when engine, studies, seed and controls agree.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { digest, original, settings } from './matching.mjs';
import { cases } from './cases.mjs';
import { average, compact } from './registration.mjs';

const folders = process.argv.slice(2);
if (!folders.length) throw Error('Name the folders containing plans.json.');
let key;
const rows = [],
  controls = new Map(),
  names = new Set();
for (const directory of folders) {
  const run = JSON.parse(await readFile(directory + '/plans.json', 'utf8'));
  assert.equal(run.original, original);
  assert.deepEqual(run.settings, { ...settings, instrument: run.settings.instrument });
  assert.ok(['ballpoint', 'colored pencil'].includes(run.settings.instrument));
  key ??= run.sourceDigest;
  assert.equal(key, run.sourceDigest, 'Mixed code versions');
  for (const entry of run.studies) {
    const { id, split, group, digest: hash, windows, crop } = entry;
    const spec = cases.find((x) => x.id === id);
    assert.deepEqual(
      { id, split, group, digest: hash, windows, crop },
      {
        id: spec.id,
        split: spec.split,
        group: spec.group,
        digest: spec.digest,
        windows: spec.windows,
        crop: spec.crop,
      },
    );
    const controlKey = run.settings.instrument + '/' + id;
    const universal = entry.results.find((r) => r.name === 'Universal');
    const record = [entry.proofDigest, universal.sha256, entry.count, split];
    const repeated = controls.has(controlKey);
    if (repeated) assert.deepEqual(record, controls.get(controlKey), 'Different target or baseline');
    controls.set(controlKey, record);
    for (const r of entry.results) {
      const term = controlKey + '/' + r.name;
      assert.equal(r.file, id + '-' + r.name + '.png');
      assert.equal(digest(await readFile(directory + '/' + r.file)), r.sha256);
      assert.equal(r.count, entry.count);
      if (repeated && r.name === 'Universal') continue;
      assert.ok(!names.has(term), 'Duplicate result ' + term);
      names.add(term);
      const q = r.regions;
      rows.push({
        id,
        group,
        split,
        instrument: run.settings.instrument,
        variant: r.name,
        marks: r.count,
        thumbnail: q.thumbnail.mae,
        features: r.portrait,
        shift: r.displacement,
        missing: r.missing,
        foliage: q.foliage.mae,
        jaw: q.jaw.mae,
        hair: q.hair.mae,
        reserve: q.reserve.mae,
        eyes: (q.left.mae + q.right.mae) / 2,
        smile: q.smile.mae,
        nose: q.nose.mae,
        darkest: Math.max(q.left.black, q.right.black),
        extra: q.thumbnail.extra,
        highlights: (q.left.white + q.right.white) / 2,
        layerMass: r.route.load,
        turns: r.turns?.rate,
        observed: r.marks?.rate,
        contact: r.route.contacts,
        lifts: r.route.lifts,
        travel: r.route.travel,
        changes: r.route.changes,
        replay: r.replay,
        darkened: r.overlap?.darkerFraction,
        difference: r.overlap?.meanChange,
        relocated: r.stats?.moved,
        rotated: r.stats?.tilted,
        preserved: r.stats?.protectedCount,
        gain: r.stats?.axis ? 1 - r.stats.axis.energy / r.stats.axis.initial : undefined,
        residual: r.stats?.axis?.residual,
        faded: r.stats?.faded,
        accents: r.stats?.accented,
        grouped: r.stats?.adjusted,
        drawing: r.totalDrawMs,
        stage: r.planMs,
        painting: r.paintMs,
        bytes: r.svgBytes,
        export: r.svgMs,
        peak: r.peakKiB,
      });
    }
  }
}
const buckets = new Map();
for (const row of rows)
  for (const slice of ['all', row.split]) {
    const name = [row.instrument, slice, row.variant].join('/');
    if (!buckets.has(name)) buckets.set(name, []);
    buckets.get(name).push(row);
  }
const summary = [];
for (const [name, group] of buckets) {
  const worst = group.reduce((a, b) => (a.features > b.features ? a : b));
  const means = {};
  for (const field of Object.keys(group[0])) {
    const data = group.map((r) => r[field]).filter(Number.isFinite);
    if (data.length) means[field] = field === 'peak' ? Math.max(...data) : average(data);
  }
  summary.push({
    name,
    n: group.length,
    worst: worst.id,
    worstError: worst.features,
    exports: group.filter((r) => Number.isFinite(r.bytes)).length,
    ...means,
  });
}
console.log(JSON.stringify(compact({ sourceDigest: key, summary, rows }), null, 2));
