import assert from 'node:assert/strict';
import test from 'node:test';
import { lineBalance, neutral, validBalance, classifyInk } from '../src/engine/balance.ts';
import { dryPen } from '../src/engine/pen.ts';
import { removeEmpty } from '../src/engine/background.ts';
import { drawings } from '../src/engine/cache.ts';
import { draw } from '../src/engine/draw.ts';
import { edit, visibleLayers } from '../src/engine/edits.ts';
import { bands, w, h } from './waves.mjs';
const line = { line: 145, hatch: 0, shade: 0 };
function sample() {
  const points = Float32Array.from(
    Array.from([0, 1, -1, 0.5, 0, -0.5], (v, i) => [
      5,
      15 + i,
      20,
      22,
      47,
      17,
      61,
      15 + i,
      2,
      0.5,
      i === 4 ? 3 : 1,
    ]).flat(),
  );
  return {
    points,
    w: 80,
    h: 50,
    margin: 0,
    count: 6,
    toneMix: Float32Array.of(0, 1, -1, 0.5, 0, -0.5),
    layers: [
      { name: 'Texture', end: 3 },
      { name: 'Finish', end: 6 },
    ],
  };
}
const pressure = (art) => Array.from(art.points).filter((_, i) => i % 11 === 9);

test('neutral preserves the original buffer and the three ink controls act on distinct components', () => {
  const base = sample();
  assert.equal(lineBalance(base), base);
  assert.equal(lineBalance(base, { ...neutral }), base);
  assert.equal(lineBalance(base, neutral).points, base.points);
  assert.deepEqual(
    pressure(lineBalance(base, { ...neutral, line: 0 })),
    [0, 0.5, 0.5, 0.25, 0.5, 0.25],
  );
  assert.deepEqual(
    pressure(lineBalance(base, { ...neutral, hatch: 0 })),
    [0.5, 0, 0.5, 0.25, 0.5, 0.5],
  );
  assert.deepEqual(
    pressure(lineBalance(base, { ...neutral, shade: 0 })),
    [0.5, 0.5, 0, 0.5, 0.5, 0.25],
  );
  assert.deepEqual(pressure(base), [0.5, 0.5, 0.5, 0.5, 0.5, 0.5]);
  assert.ok(validBalance(line));
  for (const proposal of [
    null,
    [],
    {},
    1,
    { ...line, shade: 181 },
    { ...line, line: 5.5 },
    { ...neutral, hatch: -1 },
    { ...line, hatch: '40' },
    { ...line, x: 5 },
  ])
    assert.ok(!validBalance(proposal));
});
test('tone roles follow split dry strokes, hidden layers and empty-background removal', () => {
  const base = sample();
  for (let i = 0; i < base.count; i++) for (const k of [1, 3, 5, 7]) base.points[i * 11 + k] = 15 + i;
  let split = 0;
  for (let seed = 0; seed < 180; seed++) {
    const art = dryPen(base, seed);
    assert.equal(art.count, art.toneMix.length);
    if (art.count > base.count) split++;
    for (let j = 0; j < art.count; j++)
      assert.equal(art.toneMix[j], base.toneMix[Math.round(art.points[11 * j + 1] - 15)]);
  }
  assert.ok(split);
  const cut = visibleLayers(base, ['Texture']);
  assert.deepEqual(Array.from(cut.toneMix), [0.5, 0, -0.5]);
  cut.points[9] = 0;
  removeEmpty(cut);
  assert.deepEqual(Array.from(cut.toneMix), [0, -0.5]);
  assert.deepEqual(pressure(lineBalance(cut, line)), [0.5, Math.fround(0.3625)]);
  const cache = drawings(base.points.byteLength);
  cache.set({}, base);
  assert.equal(cache.get({}), undefined);
});
test('compact dark accents use wider contrast while a flat shadow stays tonal', () => {
  const art = sample();
  art.margin = 0;
  art.w = art.h = 400;
  art.layers = [{ name: 'Shadows', end: 6 }];
  const plane = () => new Float32Array(400 * 400).fill(0.31);
  const low = plane(),
    fine = plane();
  for (let y = 0; y < 400; y++)
    for (let x = 0; x < 400; x++)
      if (x > 150 || (x > 24 && x < 43 && y > 9 && y < 26)) low[x + y * 400] = fine[x + y * 400] = 0.99;
  art.points.set([31, 16, 32, 16, 33, 16, 34, 16]);
  art.points.set([231, 16, 232, 16, 233, 16, 234, 16], 11);
  const weights = classifyInk(art, { fine, mid: fine, low, edge: plane() });
  assert.equal(Math.abs(weights[0]), 0);
  assert.equal(weights[1], -1);
});
test('protection covers entire curves, and hand corrections do not inherit the last tone', () => {
  const base = sample(),
    critical = {
      ...base,
      protectedFace: { left: { x: 31, y: 18 }, right: { x: 48, y: 19 }, mouth: { x: 42, y: 30 } },
    };
  const uncertain = { ...base, protectedFace: null };
  assert.equal(lineBalance(uncertain, line), uncertain);
  assert.deepEqual(lineBalance(critical, line).points, base.points);
  const mark = {
    tool: 'contour',
    radius: 0.02,
    amount: 0.9,
    path: [0.1, 0.5, 0.2, 0.6, 0.5, 0.3, 0.7, 0.7],
  };
  const withMark = edit(base, [mark]);
  assert.deepEqual(lineBalance(withMark, line).points.slice(-11), withMark.points.slice(-11));
});
test('lines only retains geometry, layers, negative strokes and chronological order', () => {
  for (const style of ['realistic', 'fine hatching', 'continuous']) {
    const base = draw(bands(), w, h, {
      style,
      quality: 'draft',
      scene: true,
      instrument: 'dry ballpoint',
    });
    const result = lineBalance(base, line);
    assert.equal(result.count, base.count);
    assert.deepEqual(result.layers, base.layers);
    if (!base.continuous) assert.equal(base.toneMix.length, base.count);
    let changed = 0;
    for (let j = 0; j < base.points.length; j++) {
      if (j % 11 === 9 && base.points[j + 1] !== 3) {
        assert.ok(result.points[j] >= 0 && result.points[j] <= 1);
        changed += Number(result.points[j] !== base.points[j]);
      } else assert.equal(result.points[j], base.points[j]);
    }
    assert.ok(changed > 10);
  }
});
