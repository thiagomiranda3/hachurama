import { matchFolders, identical, density } from './match.mjs';
import { anchor, portraitWindows, smileWindows } from './anchors.mjs';
import { measurements, paths, source } from './edge-strips.mjs';
import { join } from 'node:path';
import { writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const faces = {
  ...portraitWindows,
  brim: smileWindows,
  exhale: [
    [141, 117, 42, 32],
    [201, 109, 47, 29],
    [170, 173, 51, 28],
  ],
  tension: [
    [154, 129, 86, 43],
    [310, 125, 95, 47],
    [208, 295, 148, 64],
  ],
};
const dirs = process.argv.slice(2);
const [before, after] = await matchFolders(dirs, ['contours']);
assert.ok(after.contours && !before.contours);
const results = [];
const print = (v) => v.map((x) => x.toFixed(3)).join(' ');
for (const [i, row] of after.studies.entries()) {
  const {
    id,
    results: [, universal, art],
    crop: [, , w],
  } = row;
  const initial = before.studies[i].results[2];
  assert.deepEqual(
    art.layers.filter((l) => l.name !== 'Edges'),
    initial.layers,
  );
  if (art.count === initial.count) await identical(dirs, id, art.variant);
  const photo = await source(row);
  const planes = await Promise.all([
    density(dirs[0], id, 'assisted'),
    density(dirs[0], id, 'universal'),
    ...dirs.map((d) => density(d, id, art.variant)),
  ]);
  const item = {
    id,
    added: art.count - initial.count,
    msSSIM: [universal, initial, art].map((r) => r.photo.msSSIM),
    assisted: [universal, initial, art].map((r) => r.score.msSSIM),
    ink: planes.map((p) => p.reduce((v, t) => v + t, 0) / p.length),
  };
  if (paths[id]) {
    item.strips = measurements(row, photo, planes);
    const values = (key) => print(item.strips.map((s) => s[key]));
    console.log(
      id,
      'coverage',
      values('coverage'),
      'offset',
      values('offset'),
      'longest',
      item.strips.map((s) => s.longest).join(' '),
    );
  }
  if (faces[id]) {
    if (after.expression && !art.expressionConfidence) await identical(dirs, id, art.variant);
    item.anchors = faces[id].map((rect) => {
      const [m, x, y] = anchor(planes[2], w, rect),
        [n, u, v] = anchor(planes[3], w, rect);
      const offset = Math.hypot(x - u, y - v);
      if (after.expression)
        assert.ok(offset < 0.5 && Math.abs(n / m - 1) < 0.05, id + ' expression changed');
      return { offset, ratio: n / m };
    });
    console.log(id, 'edges', item.added, 'anchor shifts', print(item.anchors.map((s) => s.offset)));
  }
  results.push(item);
}
const strips = results.filter((r) => r.strips);
if (strips.length)
  for (const key of ['coverage', 'offset', 'gaps', 'longest', 'contrast']) {
    const avg = strips[0].strips.map(
      (_, i) => strips.reduce((v, row) => v + row.strips[i][key], 0) / strips.length,
    );
    console.log(key, print(avg));
  }
await writeFile(join(dirs[1], 'edges.json'), JSON.stringify(results, null, 2));
