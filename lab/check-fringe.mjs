import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { matchFolders, identical, density } from './match.mjs';
import { cases } from './cases.mjs';
import { blur } from '../src/engine/focus.ts';

// Columns across the crown, and windows to inspect for unintended eye changes.
// All measurements are defined on registered photographs, never in the studio.
const regions = {
  ribbon: [
    [91, 403, 163],
    [149, 185, 56, 42],
    [261, 186, 62, 52],
  ],
  rocks: [
    [95, 384, 165],
    [169, 261, 64, 36],
    [269, 249, 65, 45],
  ],
  gate: [
    [128, 438, 212],
    [168, 231, 42, 48],
    [264, 262, 52, 51],
  ],
  market: [
    [145, 405, 210],
    [162, 232, 21, 23],
    [226, 234, 50, 28],
  ],
  pearl: [
    [163, 354, 149],
    [274, 153, 47, 46],
    [350, 162, 23, 29],
  ],
  terrace: [
    [127, 328, 244],
    [167, 280, 50, 41],
    [246, 280, 45, 36],
  ],
  woodland: [
    [123, 382, 149],
    [209, 190, 46, 40],
    [315, 185, 42, 35],
  ],
  dusk: [
    [81, 442, 203],
    [133, 310, 41, 40],
    [212, 285, 107, 82],
  ],
  tilt: [null, [193, 157, 62, 58], [338, 223, 58, 49]],
  charcoal: [null, [208, 188, 46, 30], [317, 186, 39, 36]],
  wool: [null, [149, 141, 155, 83]],
};
const dirs = process.argv.slice(2);
const [previous, current] = await matchFolders(dirs, ['fringe']);
assert.ok(!previous.fringe && current.fringe);
assert.ok(current.coat && current.quiet === 1);
const table = [];
for (const [index, trial] of current.studies.entries()) {
  if (trial.split === 'blind') continue;
  const {
    id,
    crop: [, , w, h],
  } = trial;
  const study = cases.find((t) => t.id === id);
  const a = previous.studies[index].results[2],
    b = trial.results[2];
  assert.equal(b.foreground, a.foreground);
  await identical(dirs, id, 'undercoat');
  if (!b.foreground || ['dusk', 'charcoal', 'wool', 'velvet', 'tilt'].includes(id))
    await identical(dirs, id, 'Animal');
  const [reference, old, now] = await Promise.all([
    density(dirs[0], id, 'assisted'),
    ...dirs.map((d) => density(d, id, 'Animal')),
  ]);
  const [crown, ...checks] = regions[id] ?? [];
  const row = { id, added: b.count - a.count, before: a.score.mae, after: b.score.mae };
  let pixels = 0,
    changed = 0;
  for (const [x, y, s, t] of checks)
    for (let j = y; j < y + t; j++)
      for (let i = x; i < x + s; i++) {
        pixels++;
        if (old[i + w * j] !== now[i + w * j]) changed++;
      }
  if (pixels) {
    Object.assign(row, { pixels, changed });
    assert.equal(changed, 0, id + ' changed inside the eye windows');
  }
  if (crown) {
    const [from, to, bottom] = crown,
      columns = [];
    for (let x = from; x <= to; x++) {
      let y = 0;
      while (y < bottom && study.paper(x, y) < 0.5) y++;
      if (y >= bottom || y < 8) continue;
      columns.push(x + w * y);
    }
    assert.ok(columns.length > 50);
    // Estimate ink in a narrow band 4 px outside to 24 px inside the
    // directed crown. Count readable columns and visually check for rings.
    function ink(map) {
      const light = blur(map, w, h, 2);
      let blank = 0,
        sum = 0;
      for (const i of columns) {
        let peak = 0;
        for (let dy = -4; dy <= 24; dy++) {
          const q = light[i + dy * w];
          sum += q;
          peak = Math.max(peak, q);
        }
        if (peak < 0.038) blank++;
      }
      return { blank: blank / columns.length, mass: sum / (29 * columns.length) };
    }
    const target = ink(reference),
      start = ink(old),
      end = ink(now);
    Object.assign(row, {
      target: target.mass,
      oldMass: start.mass,
      mass: end.mass,
      blankBefore: start.blank,
      blank: end.blank,
    });
  }
  table.push(row);
}
console.table(
  table.map((r) =>
    Object.fromEntries(
      Object.entries(r).map(([k, v]) => [k, typeof v === 'number' ? +v.toFixed(4) : v]),
    ),
  ),
);
await writeFile(join(dirs[1], 'fringe.json'), JSON.stringify(table, null, 2) + '\n');
