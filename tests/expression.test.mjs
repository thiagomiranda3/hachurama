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

import { draw } from '../src/engine/draw.ts';
import { edit } from '../src/engine/edits.ts';
test('when expression detection abstains, the entire drawing retains Universal pressure', () => {
  const pixels = new Uint8ClampedArray(64 * 64 * 4);
  for (let i = 0; i < 64 * 64; i++) pixels.fill((i % 64) * 4, i * 4, i * 4 + 4);
  const settings = { quality: 'draft', scene: true };
  const a = draw(pixels, 64, 64, settings);
  const b = draw(pixels, 64, 64, { ...settings, subject: 'person', expression: true });
  assert.equal(b.expressionConfidence, undefined);
  assert.deepEqual(a.points, b.points);
});
test('brow and beard strokes follow the gesture and respect earlier protection', () => {
  const p = new Float32Array([
    480, 500, 490, 500, 510, 500, 520, 500, 1, 0.4, 1, 480, 500, 490, 500, 510, 500, 520, 500, 1, 0.91,
    2, 480, 500, 490, 500, 510, 500, 520, 500, 1, 0.4, 3,
  ]);
  const base = { points: p, w: 1000, h: 1000, count: 3, margin: 0 };
  const drag = { amount: 1, radius: 0.06, path: [0.5, 0.45, 0.5, 0.48, 0.5, 0.52, 0.5, 0.55] };
  for (const tool of ['brow', 'beard']) {
    const brush = { ...drag, tool };
    const out = edit(base, [brush]);
    assert.equal(out.points[0], out.points[6]);
    assert.ok(Math.abs(out.points[7] - out.points[1]) <= (tool === 'beard' ? 9 : 16));
    assert.deepEqual(out.points.slice(11), p.slice(11));
    assert.deepEqual(edit(base, [{ ...drag, tool: 'protect' }, brush]).points, p);
  }
});

import { finishStrokes, resolve } from '../src/engine/profiles.ts';
test('protecting pressure retains the chosen medium, glints, folds and brow geometry', () => {
  const w = 100,
    h = 100;
  const face = {
    left: { x: 30, y: 41 },
    right: { x: 70, y: 41 },
    mouth: { x: 52, y: 75 },
    confidence: 1,
  };
  const positions = [
    [30, 41, 3],
    [31, 41, 0],
    [70, 41, 2],
    [30, 31, 1],
    [52, 75, 2],
    [50, 19, 1],
    [30, 49, 0],
    [70, 49, 0],
  ];
  const base = Float32Array.from(
    positions.flatMap(([x, y, c]) => [x - 4, y, x - 3, y + 1, x + 3, y + 1, x + 4, y, 1.1, 0.4, c]),
  );
  const data = new Uint8ClampedArray(w * h * 4);
  const edge = new Float32Array(w * h);
  edge[70 + 49 * w] = 0.3;
  const v = new Float32Array(w * h).fill(0.35);
  const fields = { edge, fine: v, mid: v, low: v, flow: v };
  for (const instrument of ['ballpoint', 'graphite', 'gel', 'fineliner', 'fountain']) {
    const a = base.slice(),
      b = base.slice(),
      pressure = new Float32Array(positions.length);
    finishStrokes(a, w, h, fields, v, resolve(data, w, h, { instrument, subject: 'universal' }));
    finishStrokes(b, w, h, fields, v, resolve(data, w, h, { instrument, subject: 'person' }), pressure);
    preserve(b, pressure, face, w, h, edge, v, v);
    for (let i = 0; i < a.length; i++) {
      if (i === 11 * 5 + 9 || i === 11 * 6 + 9) assert.ok(b[i] < a[i]);
      else assert.equal(b[i], a[i], instrument + ' field ' + i);
    }
  }
});
