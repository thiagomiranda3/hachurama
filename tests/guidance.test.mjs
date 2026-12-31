import test from 'node:test';
import assert from 'node:assert/strict';
import { spread, terrainFor } from '../src/engine/guide-field.ts';
import { edit, validMark } from '../src/engine/edits.ts';

function photo(fn = () => [57, 113, 82], w = 192, h = 144) {
  const pixels = new Uint8ClampedArray(w * h * 4);
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i++) pixels.set([...fn(x, y), 255], 4 * i);
  return { pixels, w, h };
}
const art = {
  w: 192,
  h: 144,
  margin: 0,
  box: [0, 0, 1, 1],
  count: 9,
  points: Float32Array.from(
    [42, 63, 85, 108, 140, 55, 66, 56, 66].flatMap((x, i) => {
      const y = i > 6 ? 79 : 72;
      return [x, y - 6, x - 1, y - 2, x + 1, y + 2, x, y + 6, 0.96, 0.55, i === 5 ? 3 : 1];
    }),
  ),
  toneMix: Float32Array.of(1, -1, 1, 1, 1, 0, 0, 1, 1),
  layers: [{ name: 'Texture', end: 9 }],
};
const gesture = {
  tool: 'guide',
  path: [0.2, 0.5, 0.42, 0.5, 0.65, 0.5, 0.85, 0.5],
  radius: 0.2,
  amount: 0.86,
};
const diff = (base, result) =>
  Array.from({ length: base.count }, (_, j) => j).filter((j) =>
    base.points.slice(j * 11, j * 11 + 11).some((v, k) => v !== result.points[j * 11 + k]),
  );
const guided = (source, base = art, mark = gesture) => edit(base, [mark], true, { source });

test('start on one side and stop seeding at a luminance, color or broad soft edge', () => {
  assert.deepEqual(diff(art, guided(photo())), [0, 1, 2, 3, 4, 7, 8]);
  for (const source of [
    photo((x) => (x < 96 ? [24, 24, 24] : [210, 210, 210])),
    photo((x) => (x < 96 ? [210, 29, 88] : [28, 137, 88])),
    photo((x) => Array(3).fill(72 + Math.max(0, Math.min(70, (x - 92) * 9)))),
    photo((x) => [x === 96 ? 250 : 22, 11, 14]),
  ]) {
    const after = guided(source);
    assert.deepEqual(diff(art, after), [0, 1, 2, 7, 8]);
    assert.deepEqual(after.points, edit(art, [gesture], false, { source }).points);
    assert.deepEqual(after.points, guided(source).points);
  }
});
test('full curve containment rejects a returning tip, a control reaching past the radius and a diagonal escape', () => {
  const source = photo((x) => (x < 96 ? [30, 30, 30] : [224, 224, 224]));
  const out = guided(source, art, { ...gesture, amount: 1 });
  assert.ok(!diff(art, out).includes(3));
  const long = { ...art, points: art.points.slice() };
  long.points[0] = 110;
  long.points[2] = 102;
  long.points[11 + 3] = 0;
  assert.ok(!diff(long, guided(source, long)).some((i) => i === 0 || i === 1));
  const cost = new Uint8Array(25).fill(10);
  cost[1] = cost[5] = 255;
  const field = spread({ w: 5, h: 5, cost }, [0.1, 0.1, 1.1, 1.1, 2, 2, 3, 3], 4);
  assert.ok(field);
  assert.equal(field.distance[6], field.cutoff);
});
test('tone, width, immutable geometry and expression safeguards survive protection and release', () => {
  const source = photo();
  const original = art.points.slice();
  const shield = { ...gesture, tool: 'protect', amount: 1, radius: 0.24 };
  const release = { ...shield, tool: 'release' };
  for (const m of [shield, release, gesture]) assert.ok(validMark(m));
  const staged = [];
  const result = edit(art, [shield, release, gesture], true, {
    source,
    changed: (i) => staged.push(i),
  });
  assert.deepEqual(result.points, guided(source).points);
  assert.deepEqual(
    staged.sort((a, b) => a - b),
    diff(art, result),
  );
  assert.deepEqual(edit(art, [shield, gesture], true, { source }).points, original);
  assert.deepEqual(guided(source, { ...art, protectedFace: null }).points, original);
  const face = { left: { x: 54, y: 72 }, right: { x: 84, y: 72 }, mouth: { x: 69, y: 88 } };
  assert.deepEqual(diff(art, guided(source, { ...art, protectedFace: face })), [4]);
  for (let i = 0; i < original.length; i += 11) {
    assert.deepEqual(original.slice(i + 8, i + 11), result.points.slice(i + 8, i + 11));
    assert.ok(
      Math.abs(
        Math.hypot(
          result.points[i + 6] - result.points[i],
          result.points[i + 7] - result.points[i + 1],
        ) - 12,
      ) < 0.00002,
    );
  }
  assert.deepEqual(art.points, original);
});
test('a curve fans into different tangents, and uncertain gestures leave the paper unchanged', () => {
  const source = photo();
  const terrain = terrainFor(source, art);
  const field = spread(terrain, [21, 53, 66, 2, 108, 5, 159, 53], 22);
  const directions = [];
  for (let j = 0; j < field.heading.length; j++)
    if (!field.distance[j]) directions.push(field.heading[j]);
  assert.ok(Math.min(...directions) < -0.6 && Math.max(...directions) > 0.6);
  assert.deepEqual(guided(source, art, { ...gesture, path: Array(8).fill(0.4) }).points, art.points);
  assert.deepEqual(guided(source, { ...art, continuous: true }).points, art.points);
  assert.deepEqual(guided(source, art, { ...gesture, amount: 0 }).points, art.points);
  assert.deepEqual(edit(art, [gesture]).points, art.points);
});
test('crop registration and fresh input references invalidate the terrain cache', () => {
  const source = photo((x) => (x < 96 ? [1, 1, 1] : [222, 222, 222]));
  const first = terrainFor(source, art);
  assert.equal(first, terrainFor(source, art));
  assert.equal(first.cost[96], 255);
  const crop = terrainFor(source, { ...art, box: [0, 0, 0.5, 1] });
  assert.ok(crop.cost.every((v) => v === 10));
  assert.notEqual(first, terrainFor(photo(), art));
});
