import assert from 'node:assert/strict';
import test from 'node:test';
import { timeline, sequence } from '../src/engine/timeline.ts';
import { svg } from '../src/engine/render.ts';
const art = {
  w: 340,
  h: 240,
  margin: 10,
  count: 2,
  layers: [{ name: 'Texture', end: 2 }],
  points: new Float32Array([
    12.47, 3.789, 16.12, 7.94, 22.48, 8.7, 30, 15, 0.88, 0.3567, 0, 23, 98.678, 36, 87.34, 78.77, 87.9,
    130, 99.11, 2, 0.7799, 1,
  ]),
};
test('stroke recording preserves order, estimated timing, pressure and cubic coordinates', async () => {
  const clock = timeline(art);
  assert.equal(clock(0), 0);
  assert.equal(clock(1), art.count);
  assert.equal(clock(0.5), 1);
  const data = JSON.parse(await sequence(art, 'blue').text());
  assert.equal(data.strokes.length, art.count);
  assert.deepEqual(
    data.strokes.flatMap((row) => row.slice(2)),
    [...art.points],
  );
  assert.equal(data.strokes[0][1], data.strokes[1][0]);
  assert.equal(data.order, 'calculation');
  assert.ok(Math.abs(data.seconds - data.strokes.reduce((sum, row) => sum + row[1], 0)) < 1e-10);
});
test('compact SVG coordinates stay within 0.025 units and opacity within 0.0005', () => {
  const values = (exact) =>
    [...svg(art, 'blue', exact).matchAll(/opacity="([^"]+)" d="M([^Z]+)/g)].map((m) => [
      Number(m[1]),
      ...m[2].split(/[ C]/).map((x) => Number(x) * (exact ? 1 : 0.05)),
    ]);
  const a = values(true),
    b = values(false);
  assert.equal(a.length, 2);
  assert.equal(a[0].length, 15);
  assert.ok(
    a.every((row, i) => row.every((v, k) => Math.abs(v - b[i][k]) <= (k ? 0.025 : 0.0005) + 1e-10)),
  );
});
