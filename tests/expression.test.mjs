import test from 'node:test';
import assert from 'node:assert/strict';
import { locate, preserve, importance } from '../src/engine/expression.ts';
test('ignore low contrast and reject one-sided occlusion', () => {
  const w = 160,
    h = 160,
    data = new Float32Array(w * h).fill(0.25);
  assert.equal(locate(data, w, h), null);
  for (let y = 56; y < 62; y++) data.fill(0.87, y * w + 38, y * w + 61);
  assert.equal(locate(data, w, h), null);
  for (let y = 56; y < 62; y++) data.fill(0.87, y * w + 98, y * w + 121);
  for (let y = 105; y < 112; y++) data.fill(0.85, y * w + 60, y * w + 100);
  const face = locate(data, w, h);
  assert.ok(face);
  assert.ok(Math.abs(face.left.x - 50) < 12);
  assert.ok(Math.abs(face.right.x - 110) < 12);
  assert.ok(importance(face, face.left.x, face.left.y) > 0.99);
  assert.ok(importance(face, face.mouth.x, face.mouth.y) >= 0.95);
});
test('preservation changes pressure only and keeps paper glints', () => {
  const w = 100,
    h = 100,
    face = {
      left: { x: 30, y: 30 },
      right: { x: 70, y: 30 },
      mouth: { x: 50, y: 62 },
      confidence: 0.9,
    };
  const p = new Float32Array([
    25, 38, 27, 38, 33, 38, 35, 38, 1, 0.6, 0, 27, 30, 28, 30, 31, 30, 33, 30, 1, 0.82, 3,
  ]);
  const original = p.slice(),
    values = new Float32Array(w * h).fill(0.35);
  preserve(p, new Float32Array([0.6, 0.82]), face, w, h, new Float32Array(w * h), values, values);
  assert.ok(p[9] < original[9]);
  for (let j = 0; j < p.length; j++) if (j !== 9) assert.equal(p[j], original[j]);
});

test('priorities stay continuous at the eight regional anchors', () => {
  const face = {
    left: { x: 50, y: 100 },
    right: { x: 150, y: 100 },
    mouth: { x: 100, y: 186 },
    confidence: 1,
  };
  for (const [x, y, priority] of [
    [50, 100, 1],
    [100, 186, 0.95],
    [50, 76, 0.9],
    [100, 147, 0.85],
    [203, 108, 0.8],
    [100, 18, 0.5],
    [100, 265, 0.3],
    [400, 400, 0.15],
  ]) {
    assert.ok(Math.abs(importance(face, x, y) - priority) < 1e-6);
  }
  const continuous = new Set(
    Array.from({ length: 100 }, (_, i) => importance(face, 50 + i * 0.1, 100)),
  );
  assert.equal(continuous.size, 100);
});
