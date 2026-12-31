import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { matchFolders, identical, density } from './match.mjs';

// Observation windows in the registered study, from the directed drawing.
// The last windows contain land, swimmers, surf, rocks and the paddleboard.
const zones = {
  surf: [99, [27, 103, 173, 37], [257, 140, 66, 14], [107, 196, 126, 38]],
  paddle: [244, [364, 266, 268, 71], [222, 168, 34, 80], [214, 247, 65, 10]],
  footprints: [101, [23, 108, 221, 33], [45, 267, 196, 61], [54, 172, 87, 18]],
  headlands: [188, [212, 205, 190, 56], [73, 213, 42, 45], [424, 210, 64, 23], [73, 391, 13, 22]],
  squall: [257, [27, 260, 305, 22], [352, 269, 11, 7], [512, 272, 20, 6], [65, 291, 100, 21]],
  waikiki: [143, [348, 211, 324, 63], [435, 163, 11, 12], [507, 160, 20, 9], [75, 253, 81, 35]],
};
const dirs = process.argv.slice(2);
const [base, proposal] = await matchFolders(dirs, ['coast']);
assert.ok(!base.coast && proposal.coast);
const rows = [];
for (const item of proposal.studies) {
  const {
    id,
    crop: [, , w, h],
  } = item;
  const art = item.results[2];
  const prev = base.studies.find((t) => t.id === id).results[2];
  assert.equal(art.variant, 'Landscape');
  assert.deepEqual(art.layers, prev.layers);
  assert.equal(art.count, prev.count);
  if (!zones[id]) {
    assert.ok(!art.seascape, id);
    await identical(dirs, id, art.variant);
    console.log(id, 'unchanged');
    continue;
  }
  const [level, water, ...landmarks] = zones[id];
  assert.ok(art.seascape, id);
  const offset = art.seascape.level - level / h;
  assert.ok(Math.abs(offset) < 0.04, id);
  const [study, universal, before, after] = await Promise.all([
    density(dirs[0], id, 'assisted'),
    density(dirs[0], id, 'universal'),
    density(dirs[0], id, art.variant),
    density(dirs[1], id, art.variant),
  ]);
  const window = (rect, fn) => {
    const [x0, y0, width, height] = rect;
    assert.ok(x0 > 0 && y0 > 0 && x0 + width < w && y0 + height < h);
    for (let y = y0; y < y0 + height; y++) for (let x = x0; x < x0 + width; x++) fn(x + y * w);
  };
  // Horizontal variation as a fraction of total variation. Closer to
  // zero for stacked horizontal lines. Includes untouched structure ink.
  function fraction(a) {
    let dx = 0,
      dy = 0;
    window(water, (i) => {
      dx += Math.abs(a[i + 1] - a[i - 1]);
      dy += Math.abs(a[i + w] - a[i - w]);
    });
    return dx / (dx + dy || 1);
  }
  const shape = [study, universal, before, after].map(fraction);
  const checks = landmarks.map((rect) => {
    let n = 0,
      diff = 0,
      max = 0,
      equal = 0;
    window(rect, (i) => {
      const d = Math.abs(before[i] - after[i]);
      equal += Number(!d);
      n++;
      diff += d;
      max = Math.max(max, d);
    });
    return { rect, n, equal, mae: diff / n, max };
  });
  const scores = [item.results[1], prev, art].map((record) => ({
    photo: record.photo.msSSIM,
    study: record.score.msSSIM,
    error: record.score.mae,
  }));
  rows.push({ id, offset, shape, checks, scores, ...art.seascape });
  console.log(
    id,
    offset.toFixed(4),
    shape.map((a) => a.toFixed(3)).join(' '),
    checks.map((q) => q.mae.toFixed(4)).join(' '),
    scores.map((q) => q.study.toFixed(3)).join(' '),
  );
}
assert.equal(rows.length, Object.keys(zones).length);
const avg = (fn) => rows.reduce((n, t) => n + fn(t), 0) / rows.length;
const summary = {
  variations: rows[0].shape.map((_, i) => avg((t) => t.shape[i])),
  scores: rows[0].scores.map((_, i) =>
    Object.fromEntries(['photo', 'study', 'error'].map((k) => [k, avg((t) => t.scores[i][k])])),
  ),
  offset: avg((t) => Math.abs(t.offset)),
};
console.log(summary);
await writeFile(join(dirs[1], 'coast.json'), JSON.stringify({ summary, rows }, null, 2));
