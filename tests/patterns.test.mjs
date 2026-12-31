import assert from 'node:assert/strict';
import test from 'node:test';
import { draw } from '../src/engine/draw.ts';
import { visibleLayers } from '../src/engine/edits.ts';
import { study } from '../src/engine/framing.ts';
import { patterns } from '../src/engine/pattern.ts';
import { measuredSpokes } from '../src/engine/spokes.ts';
import { decodeLook, lookOf } from '../src/engine/look.ts';
import { defaults, decodeRecipe } from '../src/engine/settings.ts';
import { profileVersion } from '../src/engine/profiles.ts';
import { raySamples } from '../lab/pattern-metrics.mjs';
import { wall, w, h, cx, cy, radius } from './patterns.mjs';

const options = { ...defaults, subject: 'vehicle', quality: 'draft', scene: true, autoFrame: false };
const render = (data, extra = {}) => draw(data, w, h, { ...options, ...extra });
const grid = (kind) => study(wall(kind), w, h, 624);

test('the lab samples inside the specified ray in both directions', () => {
  for (const [x, y, u, v] of [
    [5, 7, 5, 54],
    [120, 140, 57, 32],
    [25, 64, 120, 62],
    [47, 13, 9, 20],
  ]) {
    const d = Math.hypot(u - x, v - y);
    let last = 0;
    for (const [a, b, nx, ny] of raySamples([x, y], [u, v])) {
      const along = Math.hypot(a - x, b - y);
      assert.ok(along > last && along < d - 6);
      assert.ok(Math.abs(along + Math.hypot(u - a, v - b) - d) < 1e-8);
      assert.ok(Math.abs((u - x) * nx + (v - y) * ny) < 1e-8);
      assert.ok(Math.abs(Math.hypot(nx, ny) - 1) < 1e-8);
      last = along;
    }
    assert.ok(last >= d - 7);
  }
});

test('repetition needs an interruption and the object stays clear', () => {
  for (const kind of ['plain', 'empty', 'dots']) assert.ok(!patterns(grid(kind)), kind);
  assert.equal(patterns(study(wall(), w, h, 106)), undefined);
  for (const kind of ['bars', 'wheel']) {
    const { relief } = patterns(grid(kind));
    assert.ok(relief.every((v) => v >= 0 && v <= 1));
    assert.ok(relief[55 * w + 85] > 0.72);
    assert.equal(relief[186 * w + 314], 0);
  }
});

test('bright plaster touching the edge cannot stand in for a foreground object', () => {
  for (const border of [true, false]) {
    const data = wall('empty');
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        if (border ? x < 103 || y < 22 : x > 154 && x < 288 && y > 84 && y < 209)
          data.set([235, 233, 226, 255], 4 * (y * w + x));
      }
    const result = patterns(study(data, w, h, 624));
    if (border) assert.equal(result, undefined);
    else {
      assert.ok(result.relief[45 * w + 66] > 0.65);
      assert.equal(result.relief[134 * w + 215], 0);
    }
  }
});

test('no rim or no strands means no spokes, even when the wall passes', () => {
  for (const kind of ['rim', 'fan', 'wheel']) {
    const f = grid(kind),
      result = patterns(f);
    const p = measuredSpokes(f, result, { w, h, margin: 0 }, 1, 1);
    if (kind !== 'wheel') {
      assert.deepEqual(p, []);
      continue;
    }
    assert.ok(p.length >= 11 * 15);
    for (let i = 0; i < p.length; i += 11)
      for (const j of [0, 6]) {
        const x = p[i + j] - cx - 0.5,
          y = p[i + j + 1] - cy - 0.5,
          d = Math.hypot(x, y);
        assert.ok(d <= radius + 2);
        assert.ok((Math.abs(Math.sin(16 * Math.atan2(y, x) + 0.2)) * d) / 16 < 1.25);
      }
  }
});

test('pressure follows the slider while curves and white marks stay fixed', () => {
  const data = wall();
  for (const contours of [true, false]) {
    const setup = { style: contours ? 'fine hatching' : 'realistic', crossing: 45, contours };
    const original = render(data, setup),
      partial = render(data, { ...setup, pattern: 0.3 }),
      full = render(data, { ...setup, pattern: 1 });
    assert.equal(partial.patterned, full.patterned);
    assert.ok(full.patterned > 100);
    assert.deepEqual(full.layers, [...original.layers, { name: 'Spokes', end: full.count }]);
    assert.equal(full.toneMix.length, full.count);
    assert.deepEqual(visibleLayers(full, ['Spokes']).toneMix, original.toneMix);
    assert.deepEqual(full.crossings, original.crossings);
    assert.equal(full.count, partial.count);
    let count = 0,
      white = 0;
    for (let j = 0; j < full.points.length; j += 11) {
      const p = original.points,
        q = partial.points,
        r = full.points;
      for (let k = 0; k < 11; k++) {
        if (k === 9) continue;
        assert.equal(q[j + k], r[j + k]);
        if (j < p.length) assert.equal(r[j + k], p[j + k]);
      }
      assert.ok(r[j + 9] >= 0 && r[j + 9] <= 1);
      if (j >= p.length) {
        assert.ok(Math.abs(q[j + 9] - 0.3 * r[j + 9]) < 1e-6);
        continue;
      }
      if (p[j + 10] === 3) {
        assert.equal(p[j + 9], r[j + 9]);
        white++;
      }
      if (p[j + 9] !== r[j + 9]) count++;
      assert.ok(p[j + 9] >= q[j + 9] && q[j + 9] >= r[j + 9]);
      assert.ok(Math.abs(q[j + 9] - (0.7 * p[j + 9] + 0.3 * r[j + 9])) < 1e-6);
    }
    assert.ok(white > 0);
    assert.equal(count, full.patterned);
  }
});
test('the pass needs an explicit subject, full frame and textured drawing style', () => {
  const d = wall();
  for (const extra of [
    { scene: false },
    { subject: 'auto' },
    { subject: 'person', expression: true },
    { subject: 'animal' },
    { subject: 'landscape' },
    { subject: 'universal' },
    { style: 'technical' },
  ])
    assert.deepEqual(render(d, extra), render(d, { ...extra, pattern: 1 }));
  const plain = wall('empty');
  assert.deepEqual(render(plain), render(plain, { pattern: 1 }));
  for (const subject of ['objects', 'architecture']) {
    const art = render(d, { subject, pattern: 1 });
    assert.ok(art.patterned > 0);
    assert.ok(!art.layers.some((s) => s.name === 'Spokes'));
  }
  const saved = render(d, { pattern: 1, instrument: 'dry ballpoint' });
  assert.equal(saved.toneMix.length, saved.count);
  assert.ok(saved.points.every(Number.isFinite));
  assert.deepEqual(saved, render(d, { pattern: 1, instrument: 'dry ballpoint' }));
});

test('old looks and recipes default to zero, only recipes carry hidden spokes', () => {
  const recipe = {
    version: 3,
    settings: { ...options, profileVersion, color: 'blue', pattern: 0.67 },
    hidden: ['Spokes'],
  };
  const read = () => decodeRecipe(JSON.stringify(recipe));
  const look = lookOf(read());
  const parse = () => decodeLook(JSON.stringify(look));
  assert.deepEqual(read().hidden, ['Spokes']);
  assert.equal(parse().style.pattern, 0.67);
  assert.ok(!('hidden' in parse()));
  delete look.style.pattern;
  delete recipe.settings.pattern;
  assert.equal(parse().style.pattern, 0);
  assert.equal(read().settings.pattern, 0);
  for (const bad of [null, false, '1', -1, 1.02]) {
    look.style.pattern = recipe.settings.pattern = bad;
    assert.throws(read);
    assert.throws(parse);
  }
});

function tintField(kind) {
  const data = wall('empty');
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = 4 * (y * w + x),
        center = x > 119 && x < 299 && y > 63 && y < 249,
        edge = data[i + 1] > 175;
      const mid = data[i + 1] - 11;
      const level = edge ? 0.22 : center && kind === 'same' ? 0.52 : 1;
      if (center && kind === 'cold') data.set([60, 82, 164, 255], i);
      else if (center && kind === 'deep') data.set([24, 13, 3, 255], i);
      else data.set([mid + level * 86, mid, mid - level * 32, 255], i);
    }
  return study(data, w, h, 624);
}

test('a change in saturation alone is insufficient evidence of an object', () => {
  assert.equal(patterns(tintField('same')), undefined);
  assert.ok(patterns(tintField('deep')));
  assert.ok(patterns(tintField('cold')));
});
