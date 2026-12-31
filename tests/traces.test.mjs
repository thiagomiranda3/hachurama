import { measure, merge, validGesture, applyGesture } from '../src/engine/gesture.ts';
import { features } from '../src/engine/traces.ts';
import test from 'node:test';
import assert from 'node:assert/strict';

function ink(cross = false, shade = false) {
  const n = 288;
  const pixels = new Uint8ClampedArray(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const inside = x > 18 && x < 268 && y > 18 && y < 268;
      const mark = inside && (y % 14 < 2 || (cross && x % 16 < 2));
      const v = Math.round((mark ? 51 : 248) * (shade ? 0.52 + (0.46 * x) / n : 1));
      pixels.set([v, v, v, 255], 4 * (y * n + x));
    }
  return measure(pixels, n, n, true);
}
test('apparent measurements respond to spacing, crossings and illumination', () => {
  const h = ink(),
    grid = ink(true),
    shaded = ink(false, true);
  assert.ok(validGesture(h));
  assert.ok(h.stats.length[1] > 220);
  assert.equal(h.stats.spacing[1], 1);
  assert.ok(h.stats.curve[1] < 0.01);
  assert.ok(h.stats.wobble[1] < 0.01);
  assert.equal(h.stats.crossings[1], 0);
  assert.ok(grid.stats.crossings[1] > 0);
  assert.ok(Math.abs(shaded.stats.darkness[1] - h.stats.darkness[1]) < 0.07);
  assert.ok(grid.stats.length[1] < h.stats.length[1]);
});
test('anonymous summaries preserve geometry and older recipes', () => {
  const g = merge([ink(), ink(true)]);
  assert.ok(validGesture(g));
  assert.deepEqual(Object.keys(g.stats), features);
  assert.equal(g.samples, 2);
  const copy = JSON.parse(JSON.stringify(g));
  const line = { points: new Float32Array([0, 0, 5, 1, 10, 2, 15, 3, 1, 0.5, 0]) };
  const a = applyGesture(line, g);
  assert.deepEqual(a, applyGesture(line, copy));
  assert.deepEqual(a.points.slice(0, 8), line.points.slice(0, 8));
  assert.ok(validGesture({ width: 1, pressure: 1, variation: 0.5, slant: 0 }));
  assert.ok(!validGesture({ ...g, paths: [1, 2] }));
  copy.stats.length[0] = -1;
  assert.ok(!validGesture(copy));
});
