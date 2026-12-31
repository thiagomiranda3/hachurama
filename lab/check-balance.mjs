import assert from 'node:assert/strict';
import { join } from 'node:path';
import { writeFile } from 'node:fs/promises';
import { matchFolders, identical, density } from './match.mjs';
import { anchor, portraitWindows, smileWindows } from './anchors.mjs';

const dirs = process.argv.slice(2);
const [before, after] = await matchFolders(dirs, ['balance']);
assert.ok(!before.balance && after.balance);
const windows = {
  ...portraitWindows,
  brim: smileWindows,
  sidelight: [
    [177, 231, 89, 40],
    [322, 262, 63, 39],
    [208, 365, 128, 46],
  ],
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
  jade: [
    [147, 98, 112, 78],
    [380, 80, 96, 75],
    [291, 246, 85, 93],
  ],
};
const pupil = {
  tension: [
    [197, 143, 15, 11],
    [343, 139, 14, 11],
  ],
  sidelight: [
    [214, 247, 12, 8],
    [342, 277, 10, 10],
  ],
  jade: [
    [196, 125, 6, 18],
    [426, 104, 6, 15],
  ],
};
const glints = {
  jade: [
    [189, 127, 5, 6],
    [412, 108, 5, 6],
  ],
};
const results = [];
for (const [i, row] of after.studies.entries()) {
  const {
    id,
    results: [, universal, art],
    crop: [, , w, h],
  } = row;
  const base = before.studies[i].results[2];
  assert.equal(art.count, base.count);
  assert.deepEqual(art.layers, base.layers);
  const paused = after.expression && art.variant === 'Person' && !art.expressionConfidence;
  if (paused) await identical(dirs, id, 'Person');
  const planes = await Promise.all([
    density(dirs[0], id, 'assisted'),
    density(dirs[0], id, 'universal'),
    ...dirs.map((d) => density(d, id, art.variant)),
  ]);
  const average = (region = [0, 0, w, h]) =>
    planes.map((ink) => {
      let sum = 0;
      const [x, y, r, s] = region;
      for (let j = y; j < y + s; j++) for (let k = x; k < x + r; k++) sum += ink[k + j * w];
      return sum / (r * s);
    });
  const motion = (windows[id] || []).map((rect) => {
    const [m, x, y] = anchor(planes[2], w, rect),
      [n, u, v] = anchor(planes[3], w, rect);
    return { offset: Math.hypot(x - u, y - v), mass: n / m };
  });
  if (after.expression && art.variant === 'Person') {
    for (const { offset, mass } of motion) {
      assert.ok(offset < 0.5 && Math.abs(mass - 1) < 0.05, id + ' expression changed');
    }
  }
  const item = {
    id,
    paused,
    motion,
    catchlights: glints[id]?.map(average),
    dark: pupil[id]?.map(average),
    ink: average(),
    photo: [universal, base, art].map((r) => r.photo.msSSIM),
    assisted: [universal, base, art].map((r) => r.score.msSSIM),
    error: [universal, base, art].map((r) => r.score.mae),
  };
  results.push(item);
  const format = (v) => v.map((x) => x.toFixed(3)).join(' ');
  console.log(
    id,
    paused ? 'paused' : 'active',
    format(item.ink),
    format(item.assisted),
    format(motion.map((t) => t.offset)),
    ...(item.dark || []).map(format),
    ...(item.catchlights || []).map(format),
  );
}
await writeFile(join(dirs[1], 'balance.json'), JSON.stringify(results, null, 2));
