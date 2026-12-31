// Supply a local copy of the authors' public table. No fetch at test time.
import { readFile } from 'node:fs/promises';
import { strict as assert } from 'node:assert';
import { delta2000 } from './color-distance.mjs';
const rows = (await readFile(process.argv[2], 'utf8')).trim().split(/\s+/).map(Number);
assert.equal(rows.length, 34 * 7);
let worst = 0;
for (let j = 0; j < rows.length; j += 7) {
  const p = rows.slice(j, j + 3),
    q = rows.slice(j + 3, j + 6);
  for (const [a, b] of [
    [p, q],
    [q, p],
  ]) {
    const err = Math.abs(delta2000(a, b) - rows[j + 6]);
    worst = Math.max(err, worst);
    assert.ok(err < 0.00005, 'Pair ' + (j / 7 + 1) + ' error ' + err);
  }
}
console.log('CIEDE2000, 34 reference pairs in both directions. Largest error', worst);
