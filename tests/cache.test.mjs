import test from 'node:test';
import assert from 'node:assert/strict';
import { drawings, frameCache } from '../src/engine/cache.ts';
import { resolve } from '../src/engine/profiles.ts';
import { edit, tools } from '../src/engine/edits.ts';
import { damage } from '../src/engine/spatial.ts';

test('frame cache matches pixel content, source dimensions and all crop settings', () => {
  const pixels = new Uint8ClampedArray(40 * 40 * 4).fill(113),
    frame = frameCache();
  const params = resolve(pixels, 40, 40, { scene: true, quality: 'draft' });
  const first = frame(pixels, 40, 40, params);
  assert.equal(frame(pixels.slice(), 40, 40, { ...params, ink: 1.2 }), first);
  pixels[12] = 77;
  const second = frame(pixels, 40, 40, params);
  assert.notEqual(second, first);
  assert.notEqual(frame(pixels, 40, 40, { ...params, cx: 0.3 }), second);
  assert.notEqual(frame(pixels, 80, 20, params), second);
});
test('least recently used results respect the byte budget', () => {
  const cache = drawings(88),
    art = { points: new Float32Array(11) };
  cache.set({ seed: 1 }, art);
  cache.set({ seed: 2 }, art);
  assert.equal(cache.get({ seed: 1 }), art);
  cache.set({ seed: 3 }, art);
  assert.equal(cache.get({ seed: 2 }), undefined);
  cache.set({ seed: 4 }, { points: new Float32Array(30) });
  assert.equal(cache.get({ seed: 4 }), undefined);
  assert.equal(cache.get({ seed: 1 }), art);
});
test('tile queries match exhaustive edits across tools, strokes, clipping, undo and restoration', () => {
  const points = Float32Array.from({ length: 11 * 7000 }, (_, i) =>
    i % 11 === 9
      ? 0.67
      : i % 11 === 10
        ? 0
        : i % 11 === 8
          ? 1
          : Math.sin(Math.floor(i / 11) * 4 + (i % 2) + 0.008 * (i % 11)) * 530 + 470,
  );
  const art = { points, count: 7000, w: 1000, h: 1000, margin: 30, layers: [] };
  const marks = Array.from({ length: 72 }, (_, i) => ({
    tool: tools[(i + 14) % tools.length],
    radius: 0.08,
    amount: 0.6,
    path: [0.13, 0.2, 0.28, 0.35, 0.33, 0.37, 0.44, 0.51],
  }));
  for (const n of [1, 2, 12, 72, 71, 0]) {
    const m = marks.slice(0, n);
    assert.deepEqual(edit(art, m), edit(art, m, false));
  }
});
test('regional replay includes crossing curves, previous bounds and stacked highlights', () => {
  const a = new Float32Array([
    0, 0, 15, 10, 12, 15, 20, 20, 1, 0.5, 1, 80, 80, 85, 85, 95, 95, 99, 99, 1, 0.3, 0, 1, 0, 4, 10, 14,
    15, 18, 20, 1, 0.4, 3,
  ]);
  const before = { w: 100, h: 100, margin: 0, count: 3, points: a };
  const after = { ...before, points: a.slice() };
  after.points[9] = 0.8;
  const region = damage(before, after);
  assert.equal(region.sketch.count, 2);
  assert.equal(region.sketch.points.at(-1), 3);
  assert.deepEqual(damage(after, after).box, []);
  assert.ok(damage(after, before).box[0] < 0);
  after.points[19] = 3;
  assert.equal(damage(before, after), null);
});
