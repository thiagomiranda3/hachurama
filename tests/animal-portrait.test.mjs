import test from 'node:test';
import assert from 'node:assert/strict';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { frameCache } from '../src/engine/cache.ts';
import { animalPortrait, furFrame, disputedSides, broadCenter } from '../src/engine/fur-frame.ts';
import { valueGroups } from '../src/engine/value-groups.ts';
import { shadowRelief } from '../src/engine/fur-relief.ts';
import { catchlights } from '../src/engine/fur-features.ts';
import { ridges } from '../src/engine/fur-peaks.ts';
import { draw } from '../src/engine/draw.ts';
import { visibleLayers } from '../src/engine/edits.ts';
import { groups } from '../src/engine/layers.ts';
import { sample } from '../src/engine/focus.ts';
import { resolve } from '../src/engine/profiles.ts';
import { defaults } from '../src/engine/settings.ts';

const animal = { ...defaults, subject: 'animal', quality: 'draft' };
const pencil = { ...animal, instrument: 'colored pencil' };
const source = await loadImage(new URL('../public/spitz.png', import.meta.url).pathname);
const { width: w, height: h } = source;
const c = createCanvas(w, h).getContext('2d');
c.drawImage(source, 0, 0);
const pixels = c.getImageData(0, 0, w, h).data;
const options = (overrides = {}) => resolve(pixels, w, h, { ...pencil, ...overrides });

test('the animal crop keeps both eyes, nose and ball on the reviewed example', () => {
  const cache = frameCache();
  const regular = cache(pixels, w, h, options({ subject: 'universal' }));
  const f = cache(pixels, w, h, options());
  assert.notEqual(f, regular);
  assert.equal(regular.shadow, undefined);
  assert.equal(f.shadow.length, f.w * f.h);
  assert.ok(f.isolated);
  const [x0, y0, x1, y1] = f.box;
  for (const [x, y] of [
    [296, 210],
    [396, 219],
    [382, 253],
    [373, 314],
  ]) {
    const u = (x / w - x0) / (x1 - x0),
      v = (y / h - y0) / (y1 - y0);
    assert.ok(u > 0 && u < 1 && v > 0 && v < 1);
    assert.ok(sample(f.mask, f.w, f.h, f.w * u, f.h * v) > 0.9);
  }
  const ink = cache(pixels.slice(), w, h, options({ instrument: 'ballpoint' }));
  assert.notEqual(ink, f);
  assert.deepEqual(ink.stencil?.box, f.box);
  assert.deepEqual(ink.box, [0, 0, 1, 1]);
  assert.equal(ink, cache(pixels.slice(), w, h, options({ instrument: 'ballpoint' })));
  assert.ok(!ink.isolated);
  assert.deepEqual(ink.raw, regular.raw);
  assert.deepEqual(cache(pixels, w, h, options()).box, f.box);
  const full = cache(pixels, w, h, options({ scene: true }));
  assert.deepEqual(full.box, [0, 0, 1, 1]);
  assert.ok(!full.isolated);
});

test('full photo, other subjects and line styles stay independent of animal framing', () => {
  for (const override of [
    { scene: true },
    { subject: 'person' },
    { subject: 'auto' },
    { instrument: 'graphite' },
    { style: 'technical' },
  ])
    assert.ok(!animalPortrait({ ...pencil, ...override }));
  const focus = { box: [0.1, 0.1, 0.6, 0.8] };
  for (const explicit of [{ cx: 0.3 }, { cy: 0.6 }, { reach: 1.2 }])
    assert.equal(
      furFrame(pixels, w, h, options({ ...explicit, autoFrame: false }), focus, focus),
      focus,
    );
  assert.equal(furFrame(pixels, w, h, options(), focus, focus), focus);
  assert.equal(
    furFrame(new Uint8ClampedArray(16 * 16 * 4), 16, 16, options(), { ...focus, bust: true }, focus),
    null,
  );
});

test('Coat and Accents form reversible ordered passes in both media', () => {
  for (const settings of [animal, pencil]) {
    const a = draw(pixels, w, h, settings);
    const passes = groups(a);
    assert.deepEqual(
      passes.slice(-2).map((x) => x.name),
      ['Coat', 'Accents'],
    );
    assert.equal(a.count, a.toneMix.length);
    assert.equal(a.isolated, true);
    assert.equal(a.stencil, undefined);
    assert.equal(a.shadow, undefined);
    assert.ok(a.box.every((t, j) => Math.abs(t - [0, 0.05769, 0.94652, 0.88462][j]) < 0.003));
    const [x0, y0, x1, y1] = a.box;
    assert.ok(
      Math.abs((a.w - 2 * a.margin) / (a.h - 2 * a.margin) - ((x1 - x0) * w) / ((y1 - y0) * h)) < 0.005,
    );
    assert.equal(a.points.length, a.count * 11);
    const base = visibleLayers(a, ['Coat', 'Accents']);
    assert.equal(base.count, passes.at(-2).start);
    assert.deepEqual(base.points, a.points.slice(0, base.count * 11));
    const b = draw(pixels, w, h, { ...settings, coat: true });
    const stripped = visibleLayers(b, ['Strands', 'Flyaways']);
    assert.deepEqual(stripped.points, a.points);
    assert.deepEqual(stripped.toneMix, a.toneMix);
    for (let j = 0; j < a.points.length; j += 11) {
      assert.ok(a.points[j + 8] > 0 && a.points[j + 9] >= 0 && a.points[j + 9] <= 1);
      assert.ok(a.points[j + 10] >= 0 && a.points[j + 10] <= (settings === animal ? 3 : 24));
    }
    assert.ok(a.points.every(Number.isFinite));
  }
});

test('light peaks stay local and a monotone ramp cannot add a catchlight', () => {
  const w = 55,
    h = 43;
  const mask = new Float32Array(w * h).fill(1);
  const raw = mask.map((_, i) => 0.69 + (0.3 * (i % w)) / w);
  const points = () => catchlights({ w, h, mask, raw }, { low: mask, fine: raw }, 1);
  assert.equal(points().length, 0);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      raw[x + w * y] = 0.91 - 0.57 * Math.exp(-(((x - 25.35) / 2.25) ** 2 + ((y - 25) / 1.87) ** 2));
    }
  const p = points();
  assert.ok(p.length > 0);
  for (let i = 0; i < p.length; i += 11) {
    assert.equal(p[i + 10], 3);
    assert.ok(Math.abs(0.5 * (p[i] + p[i + 6]) - 25.35) < 0.26 && Math.abs(p[i + 1] - 25) <= 2);
  }
});
test('a smooth dome does not produce synthetic points on the silhouette', () => {
  const w = 233,
    h = 240;
  const mask = Float32Array.from({ length: w * h }, (_, i) =>
    Number(Math.hypot((i % w) - w / 2, Math.floor(i / w) - 110) < 104),
  );
  assert.deepEqual(ridges({ w, h, mask }).features, []);
});
test('three broad values cannot clip highlights or quantize a flat field', () => {
  const dark = Float32Array.of(0.11, 0.12, 0.14, 0.48, 0.49, 0.52, 0.89, 0.91, 0.93);
  const groups = valueGroups(dark);
  assert.ok(groups && groups.centers.every((x, i) => Math.abs(x - [0.12, 0.5, 0.91][i]) < 0.02));
  assert.equal(groups.guide(0.79, 0.01), 0.01);
  assert.equal(groups.guide(0.21, 0.98), 0.98);
  assert.equal(valueGroups(dark.fill(0.42)), null);
});

test('shadow recovery follows real folds even below the clipped black point', () => {
  const w = 98,
    h = 92,
    mask = new Float32Array(w * h).fill(1);
  const shadow = new Uint8ClampedArray(w * h).fill(24);
  const draw = (pencil) =>
    shadowRelief({ w, h, mask, shadow }, { low: mask, fade: mask }, 1, 928371, pencil);
  assert.equal(draw(true).length, 0);
  for (let i = 0; i < shadow.length; i++)
    if (Math.hypot((i % w) - 42, Math.floor(i / w) - 46) < 19) shadow[i] = 4;
  const a = draw(true),
    b = draw(false);
  assert.ok(a.length > 22);
  assert.deepEqual(a, draw(true));
  assert.equal(a.length, b.length);
  for (let i = 0; i < a.length; i += 11) {
    assert.equal(a[i + 10], 3);
    assert.deepEqual(a.slice(i, i + 9), b.slice(i, i + 9));
    assert.ok(a[i + 9] > 0 && a[i + 9] < b[i + 9]);
    // The center of a lifted stroke must remain on the bright side within
    // the 11-pixel reference radius. A slanted hatch has a longer reach.
    const center = (j) => (a[i + j] + 3 * a[i + j + 2] + 3 * a[i + j + 4] + a[i + j + 6]) / 8;
    const radius = Math.hypot(center(0) - 42, center(1) - 46);
    assert.ok(radius > 19 && radius < 30);
    assert.ok(
      Math.min(Math.hypot(a[i] - 42, a[i + 1] - 46), Math.hypot(a[i + 6] - 42, a[i + 7] - 46)) > 17,
    );
  }
  shadow.fill(24);
  assert.equal(draw(false).length, 0);
});

test('persistent dark flanks on both sides can veto a radial cut', () => {
  const size = 200,
    frame = { box: [0.28, 0.11, 0.72, 0.89] };
  const pixels = new Uint8ClampedArray(size * size * 4).fill(211);
  const band = (a, b, top = 36, end = 168) => {
    for (let y = top; y < end; y++)
      for (let x = a; x < b; x++) pixels.fill(42, 4 * (x + y * size), 4 * (x + y * size) + 3);
  };
  const disputed = () => disputedSides(pixels, size, size, frame);
  assert.equal(disputed(), false);
  band(34, 44);
  assert.equal(disputed(), false);
  band(156, 166, 80, 92);
  assert.equal(disputed(), false);
  band(156, 166);
  assert.ok(disputed());
  pixels.fill(27);
  assert.equal(disputed(), false);
});
test('an uncertain centered portrait preserves its core without fabricating a silhouette', () => {
  const w = 100,
    h = 100;
  const mask = new Float32Array(w * h);
  mask[6] = 1;
  const broad = broadCenter({ w, h, mask, box: [0.3, 0.1, 0.7, 0.9] });
  assert.ok(broad.broad && broad.shaped);
  assert.deepEqual(broad.box, [0, 0, 1, 1]);
  assert.equal(broad.mask[6], 1);
  assert.equal(broad.mask[5021], 1);
  assert.equal(broad.mask[5079], 1);
  assert.ok(broad.mask[5010] > 0.05 && broad.mask[5010] < 0.98);
  assert.equal(broad.mask[0], 0);
  assert.equal(mask[5010], 0);
});
