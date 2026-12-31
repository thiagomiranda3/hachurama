import assert from 'node:assert/strict';
import test from 'node:test';
import { optimize } from '../lab/geometry.mjs';
function fixture(subject) {
  const w = 90,
    h = 60;
  const strokes = Array.from({ length: 240 }, (_, j) => {
    const x = 7 + (j % 16) * 3,
      y = 5 + 3 * Math.floor(j / 16);
    return [x, y, x + 3, y, x + 6, y, x + 9, y, 1.5, 0.54, 0];
  });
  const art = {
    subject,
    count: strokes.length,
    points: Float32Array.from(strokes.flat()),
    layers: [{ name: 'Texture', end: strokes.length }],
  };
  const fields = {
    w,
    h,
    flow: new Float32Array(w * h),
    edge: new Float32Array(w * h).fill(0.025),
    mask: new Float32Array(w * h).fill(1),
    tone: Float32Array.from({ length: w * h }, (_, i) => (i % w < 45 ? 0.03 : 0.6)),
  };
  return { art, fields };
}
test('candidate edits lower the proxy, are reproducible and retain the original for rollback', () => {
  const { art, fields } = fixture('vehicle');
  const saved = art.points.slice();
  const a = optimize(art, fields);
  assert.deepEqual(a, optimize(art, fields));
  assert.equal(a.rolledBack, false);
  assert.ok(a.errors.at(-1) < a.errors[0]);
  assert.ok(a.accepted.add > 0 && a.accepted.remove > 0);
  assert.equal(a.art.layers.at(-1).end, a.art.count);
  assert.equal(a.art.points.length, a.art.count * 11);
  assert.deepEqual(saved, art.points);
});
test('sensitive subjects permit pressure changes only and reserve strong edges', () => {
  const { art, fields } = fixture('person');
  const result = optimize(art, fields);
  assert.equal(result.art.count, art.count);
  for (let i = 0; i < art.points.length; i++)
    if (i % 11 !== 9) assert.equal(result.art.points[i], art.points[i]);
  fields.edge.fill(0.4);
  assert.deepEqual(optimize(art, fields).art.points, art.points);
});
