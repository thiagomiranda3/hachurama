import assert from 'node:assert/strict';
import test from 'node:test';
import { partition } from '../src/engine/cut.ts';
import { separate, quietStrokes, removeEmpty } from '../src/engine/background.ts';
import { draw } from '../src/engine/draw.ts';

test('binary partition agrees with exhaustive search including zero capacities and ties', () => {
  let seed = 934;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 25) % 8;
  for (let j = 0; j < 19; j++) {
    const w = 3,
      h = 3,
      n = w * h;
    const p = Float32Array.from({ length: n }, () => random() - 4);
    const u = Float32Array.from(p, () => random() / 2);
    const v = Float32Array.from(p, () => random() / 2);
    const score = (bits) => {
      let cost = 0;
      for (let i = 0; i < n; i++) {
        cost += bits[i] ? Math.max(0, -p[i]) : Math.max(0, p[i]);
        if (i % w < w - 1 && bits[i] !== bits[i + 1]) cost += u[i];
        if (i < n - w && bits[i] !== bits[i + w]) cost += v[i];
      }
      return cost;
    };
    let min = Infinity;
    for (let k = 0; k < 2 ** n; k++) min = Math.min(min, score(p.map((_, i) => (k >> i) & 1)));
    const chosen = partition(w, h, p, u, v);
    assert.equal(score(chosen), min);
    assert.deepEqual(partition(w, h, p, u, v), chosen);
  }
});

const w = 128,
  h = 108;
function pixels(fn) {
  const p = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const v = fn(i % w, Math.floor(i / w));
    p.set([v, v, v, 255], 4 * i);
  }
  return p;
}
const animal = (light = true, cx = 64) =>
  pixels((x, y) => {
    const head = Math.hypot((x - cx) / 36, (y - 53) / 39) < 1;
    const eyes = Math.hypot(Math.abs(x - cx) - 15, y - 43) < 7;
    return (head && !eyes) === light ? 237 : 32;
  });

test('keeps dark internal holes on pale coats and pale holes on dark coats', () => {
  for (const light of [true, false]) {
    const data = animal(light);
    const a = separate(data, w, h);
    assert.ok(a);
    assert.ok(a.coverage > 0.3 && a.coverage < 0.35);
    assert.equal(a.mask[w * 43 + 49], 1);
    assert.equal(a.mask[w * 43 + 79], 1);
    assert.equal(a.mask[w * 10 + 8], 0);
    assert.ok(a.mask.some((v) => v > 0 && v < 1));
    assert.deepEqual(a, separate(data, w, h));
    assert.deepEqual(data, animal(light));
  }
});
test('separation declines tiny, low-contrast and featureless scenes', () => {
  for (const field of [
    () => 50,
    (x) => 128 + x * 0.47,
    (x, y) => (Math.hypot(x - 64, y - 55) > 31 ? 146 : 149),
  ]) {
    assert.equal(separate(pixels(field), w, h), null);
  }
  assert.equal(separate(new Uint8ClampedArray(12 * 28 * 4), 12, 28), null);
});
test('focus and background taps follow the chosen subject across overlapping shapes', () => {
  const data = pixels((x, y) =>
    Math.hypot(x - 47, y - 53) < 32 || Math.hypot(x - 92, y - 53) < 24 ? 245 : 15,
  );
  const options = { cx: 0.365, cy: 0.5, reach: 1.1 };
  const a = separate(data, w, h, options);
  const b = separate(data, w, h, {
    ...options,
    backgroundHints: [
      [0.715, 0.48, -1],
      [0.27, 0.45, 1],
    ],
  });
  assert.ok(a && b);
  assert.ok(a.coverage > b.coverage);
  assert.equal(b.mask[w * 53 + 47], 1);
  assert.ok(b.mask[w * 53 + 92] < 0.1);
  const c = separate(animal(true, 32), w, h, { cx: 0.23, cy: 0.5, reach: 0.85 });
  assert.equal(c.mask[w * 54 + 31], 1);
  assert.ok(c.mask[w * 54 + 82] < 0.1);
});

test('partial fading preserves light strokes and reaches zero only at full strength', () => {
  const matte = separate(animal(), w, h);
  const p = new Float32Array([
    7, 4, 9, 4, 11, 4, 12, 4, 1, 0.5, 2, 7, 4, 9, 4, 11, 4, 12, 4, 2, 0.6, 3, 56, 49, 61, 52, 68, 56,
    71, 54, 1.6, 0.89, 1,
  ]);
  const orig = p.slice();
  quietStrokes(p, w, h, matte, 0.75);
  assert.equal(p[9], 0.125);
  assert.deepEqual(p.subarray(11), orig.subarray(11));
  quietStrokes(p, w, h, matte, 1);
  const skill = removeEmpty({
    points: p,
    count: 3,
    layers: [
      { name: 'One', end: 1 },
      { name: 'Two', end: 3 },
    ],
  });
  assert.equal(skill.count, 1);
  assert.deepEqual(skill.points, orig.subarray(22));
  assert.deepEqual(
    skill.layers.map((l) => l.end),
    [0, 1],
  );
});
test('complete background fade omits hidden vectors even with seeded skips and custom tips', () => {
  for (const config of [{ instrument: 'dry ballpoint' }, { instrument: 'gel', natural: true }]) {
    const opts = { quality: 'draft', scene: true, subject: 'animal', ...config };
    const source = animal(false);
    const normal = draw(source, w, h, opts);
    const faded = draw(source, w, h, { ...opts, quiet: 1 });
    assert.ok(faded.foreground);
    assert.deepEqual(faded.box, normal.box);
    assert.ok(normal.count > faded.count && faded.count > 0);
    assert.equal(faded.layers.at(-1).end, faded.count);
    assert.equal(faded.points.length, 11 * faded.count);
    for (let i = 9; i < faded.points.length; i += 11) assert.ok(faded.points[i] > 0);
  }
});
test('inactive combinations and an uncertain cut return identical marks', () => {
  for (const [data, options] of [
    [animal(), { subject: 'person' }],
    [animal(), { scene: false }],
    [animal(), { style: 'continuous' }],
    [pixels((x) => 60 + x * 0.45), {}],
  ]) {
    const render = (quiet) =>
      draw(data, w, h, { subject: 'animal', scene: true, quality: 'draft', quiet, ...options });
    assert.deepEqual(render(1), render(0));
  }
});
