import { matchFolders, identical, density } from './match.mjs';
import { anchor, featureWindows } from './anchors.mjs';
import { join } from 'node:path';
import { writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const dirs = process.argv.slice(2);
const [before, after] = await matchFolders(dirs, ['crossing']);
assert.ok(!before.crossing && after.crossing);
const results = [];
const fixed = (n) => n.toFixed(4);
for (const [i, row] of after.studies.entries()) {
  const {
    id,
    results: [assisted, universal, art],
    crop: [left, top, w, h],
    region: [a, b, r, s],
  } = row;
  const base = before.studies[i].results[2],
    cross = art.crossings;
  assert.equal(art.count, base.count);
  assert.deepEqual(art.layers, base.layers);
  const planes = await Promise.all([
    density(dirs[0], id, 'assisted'),
    density(dirs[0], id, 'universal'),
    ...dirs.map((d) => density(d, id, art.variant)),
  ]);
  const paused = after.expression && art.variant === 'Person' && !art.expressionConfidence;
  if (paused) assert.ok(!cross);
  if (!cross?.changed) await identical(dirs, id, art.variant);
  else assert.ok(cross.after < cross.before && cross.total >= cross.changed);
  const motion = (featureWindows[id] ?? []).map((rect) => {
    const [m, x, y] = anchor(planes[2], w, rect),
      [n, u, v] = anchor(planes[3], w, rect);
    return { offset: Math.hypot(x - u, y - v), mass: n / m };
  });
  if (after.expression && art.variant === 'Person')
    for (const { offset, mass } of motion)
      assert.ok(offset < 0.5 && Math.abs(mass - 1) < 0.05, id + ' expression changed');

  // Freeze the darkest fifth of the assisted detail. An independent
  // percentile per rendering would miss ink moving out of the shadow.
  const indexes = [];
  for (let y = b - top; y < b - top + s; y++)
    for (let x = a - left; x < a - left + r; x++) indexes.push(y * w + x);
  assert.ok(indexes.every((j) => j >= 0 && j < w * h));
  indexes.sort((j, k) => planes[0][k] - planes[0][j]);
  const dark = indexes.slice(0, Math.ceil(indexes.length * 0.2));
  const depth = planes.map((p) => dark.reduce((sum, j) => sum + p[j], 0) / dark.length);
  const all = [assisted, universal, base, art],
    paper = all.map((x) => x.detail.paper);
  const diff =
    indexes.reduce((sum, j) => sum + Math.abs(planes[2][j] - planes[3][j]), 0) / indexes.length;
  const item = {
    id,
    split: row.split,
    paused,
    cross,
    motion,
    depth,
    paper,
    diff,
    coherence: all.map((x) => x.detail.coherence),
    orientation: all.map((x) => x.detail.orientation),
    directed: all.map((x) => x.detail.msSSIM),
    photo: all.map((x) => x.photo.msSSIM),
  };
  results.push(item);
  console.log(
    id,
    paused ? 'paused' : (cross?.changed ?? 0) + '/' + (cross?.total ?? 0),
    'blank Δ',
    fixed(paper[3] - paper[2]),
    'shadow Δ',
    fixed(depth[3] - depth[2]),
    'anchor',
    fixed(Math.max(0, ...motion.map((x) => x.offset))),
  );
}
await writeFile(join(dirs[1], 'crossing.json'), JSON.stringify(results, null, 2) + '\n');
const changed = results.reduce((s, r) => s + (r.cross?.changed ?? 0), 0);
const total = results.reduce((s, r) => s + (r.cross?.total ?? 0), 0);
const angle = (k) =>
  fixed(
    results.reduce((s, r) => s + (r.cross?.[k] ?? 0) * (r.cross?.changed ?? 0), 0) / (changed || 1),
  );
console.log(
  changed,
  'out of',
  total,
  'return strokes changed. Mean angle error on changed strokes',
  angle('before'),
  '->',
  angle('after'),
);
for (const k of ['paper', 'depth', 'coherence', 'orientation', 'directed', 'photo']) {
  const average = [0, 1, 2, 3].map((i) =>
    fixed(results.reduce((s, r) => s + r[k][i], 0) / results.length),
  );
  const delta = Math.max(...results.map((r) => Math.abs(r[k][2] - r[k][3])));
  console.log(k, ...average, 'max |Δ|', fixed(delta));
}
