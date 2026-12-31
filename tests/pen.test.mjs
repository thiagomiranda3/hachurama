import test from 'node:test';
import assert from 'node:assert/strict';
import { dryPen, continuous, motion } from '../src/engine/pen.ts';
test('dry ink deposits and skips follow a deterministic seed', () => {
  const points = new Float32Array(11 * 800);
  for (let i = 0; i < points.length; i += 11) points.set([0, i, 9, i, 25, i, 40, i, 1, 0.2, 0], i);
  const base = { points, layers: [{ name: 'Texture', end: 800 }] };
  const a = dryPen(base, 52);
  assert.ok(a.count > 800);
  assert.equal(a.count, a.layers[0].end);
  assert.deepEqual(a.points, dryPen(base, 52).points);
  assert.notDeepEqual(a.points, dryPen(base, 48).points);
  assert.ok(motion(0.03, 45, 0.5, 0.5, 0.4).deposit > motion(0.5, 45, 0.5, 0.5, 0.4).deposit);
  assert.ok(a.points.every(Number.isFinite));
});
test('continuous path starts every curve exactly at the previous endpoint', () => {
  const data = new Float32Array(64 * 42).fill(0.45);
  const p = continuous(64, 42, data, data, 937);
  for (let i = 11; i < p.length; i += 11) {
    assert.equal(p[i], p[i - 5]);
    assert.equal(p[i + 1], p[i - 4]);
  }
});

import { svg } from '../src/engine/render.ts';
test('continuous SVG keeps round joins and the original cubic coordinates', () => {
  const points = continuous(32, 32, new Float32Array(1024).fill(0.6), new Float32Array(1024), 11);
  const text = svg(
    { w: 32, h: 32, points, count: points.length / 11, margin: 0, continuous: true },
    'blue',
    true,
  );
  assert.equal(text.match(/stroke-linecap="round"/g).length, points.length / 11);
  assert.ok(text.includes('C' + points[2] + ' ' + points[3] + ' '));
});
