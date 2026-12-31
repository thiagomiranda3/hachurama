import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sampleLight, decompose } from '../src/engine/illumination.ts';
import { crossSections } from '../src/engine/round-form.ts';
import { castEdge } from '../src/engine/bending.ts';
import { surface, trace } from '../src/engine/surface.ts';
import { plate, characterize, stripes } from '../lab/round-targets.mjs';

test('light and paint separate on colored stripes across a hard cast shadow', () => {
  const { w, h, data } = stripes(171, 103);
  const layers = decompose(data, w, h);
  assert.deepEqual(layers.light, sampleLight(data, w, h).light);
  const grid = surface(layers);
  let err = 0;
  for (let i = 0; i < w * h; i++) {
    assert.ok(Math.abs(Math.log(layers.reflectance[i]) + layers.shading[i] - layers.light[i]) < 1e-5);
    const expected = i < w * Math.ceil(h / 2) ? Math.log(2) : -Math.log(2);
    err += Math.abs(layers.shading[i] - expected);
    assert.ok(Math.abs(Math.hypot(grid.nx[i], grid.ny[i], grid.nz[i]) - 1) < 1e-5);
  }
  assert.ok(err / (w * h) < 0.022);
  assert.ok(castEdge(layers, 26, 51.5, 0, 1) > 0.92);
  assert.ok(castEdge(layers, 51.5, 30, 1, 0) < 0.001);
  // The crossing itself has competing evidence. Refuse an edge decision.
  assert.ok(castEdge(layers, 51.5, 51.5, 0, 1) < 0.001);
  assert.equal(trace(grid, 'isophote', 26, 51, 17), null);
  assert.equal(trace(grid, 'principal', 51, 30, 17), null);
});
test('normal projection and major bends rotate with a cylinder under three lights', () => {
  for (const [lamp, spin] of [
    [0, 0],
    [-29, 65],
    [32, 26],
  ]) {
    const m = characterize('cylinder', lamp, spin);
    assert.ok(m.trust > 0.53 && m.normal < 22 && m.axis < 1.25);
    assert.ok(m.bend > 0.71 && m.principal < 1.6);
    assert.ok(m.pass > 140 && m.peak < 0.002);
  }
});
test('a plane or a near-spherical patch has no preferred principal direction', () => {
  for (const kind of ['flat', 'plane', 'sphere']) {
    const result = characterize(kind);
    assert.ok(result.bend < 0.045);
    if (kind === 'flat') assert.equal(result.pass, 0);
  }
  const { data, w, h } = plate('flat');
  const layers = decompose(data, w, h),
    grid = surface(layers);
  assert.equal(trace(grid, 'principal', 63, 45, 13), null);
  assert.equal(trace(grid, 'isophote', 63, 45, 13), null);
  assert.equal(crossSections(layers), null);
  assert.ok(layers.shading.every((v) => v === 0));
});
test('small and narrow light fields stay finite and reject unsupported steps', () => {
  for (const [w, h] of [
    [1, 3],
    [73, 3],
    [2, 110],
    [13, 13],
  ]) {
    const data = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < data.length; i++) data[i] = (i * 35 + 7) % 255;
    const layers = decompose(data, w, h),
      field = surface(layers);
    for (const a of Object.values(field))
      if (a instanceof Float32Array) assert.ok(a.every(Number.isFinite));
    assert.equal(trace(field, 'normal', -1, 1, 18), null);
    assert.equal(crossSections(layers), null);
  }
});

import { pot } from '../lab/round-targets.mjs';
import { draw } from '../src/engine/draw.ts';
import { decodeRecipe } from '../src/engine/settings.ts';
import { encodeLook, decodeLook, withLook } from '../src/engine/look.ts';
import { studioStart, seriesSettings, seriesState } from '../src/engine/series.ts';
import { loadMap } from '../src/engine/load-map.ts';

test('a hand pass can only reduce pressure, an upright vessel exchanges existing strokes', () => {
  const { data, w, h } = pot();
  const input = { quality: 'draft', subject: 'universal', scene: true, seed: 92183 };
  const make = (options = {}) => draw(data, w, h, { ...input, ...options });
  const base = make(),
    hands = make({ form: 'hands' }),
    cup = make({ form: 'vessels' });
  assert.deepEqual(make({ form: 'off' }), base);
  assert.deepEqual(make({ form: 'vessels' }), cup);
  assert.ok(cup.formPass.relocated > 0 && hands.formPass.adjusted > 0);
  assert.equal(hands.formPass.relocated, 0);
  for (const art of [hands, cup]) {
    assert.equal(art.count, base.count);
    assert.deepEqual(art.box, base.box);
    assert.deepEqual(art.layers, base.layers);
    assert.ok(art.points.every(Number.isFinite));
  }
  let displaced = 0,
    softened = 0;
  for (let i = 0; i < base.points.length; i += 11) {
    const q = base.points,
      changed = hands.points;
    for (let k = 0; k < 11; k++) if (k !== 9 || q[i + 10] === 3) assert.equal(q[i + k], changed[i + k]);
    assert.ok(changed[i + 9] <= q[i + 9]);
    softened += Number(changed[i + 9] < q[i + 9]);
    const p = cup.points;
    if (q[i + 10] === 3) for (let k = 0; k < 11; k++) assert.equal(q[i + k], p[i + k]);
    if (p[i] !== q[i]) {
      displaced++;
      for (let k = 0; k < 8; k++)
        assert.ok(p[i + k] >= 0 && p[i + k] < (k % 2 ? cup.h : cup.w) - 2 * cup.margin);
      assert.ok(p[i + 9] >= 0 && p[i + 9] <= 1);
      assert.equal(q[i + 10] === 3, false);
    }
  }
  assert.equal(softened, hands.formPass.adjusted);
  assert.equal(displaced, cup.formPass.relocated);
  assert.ok(displaced <= 0.064 * base.count);
  const field = loadMap(cup, 98, 81);
  assert.ok(field.every((v) => v >= 0 && v <= 1) && field.some((v) => v > 0.4));
});
test('frame, instrument, style and portrait protection take precedence over form shading', () => {
  const { data, w, h } = pot();
  const opts = { quality: 'draft', scene: true, subject: 'universal' };
  for (const alt of [
    { scene: false, autoFrame: false },
    { style: 'technical' },
    { instrument: 'colored pencil' },
    { subject: 'person', expression: true },
  ]) {
    const make = (form) => draw(data, w, h, { ...opts, ...alt, form });
    const base = make('off');
    for (const mode of ['vessels', 'hands']) assert.deepEqual(make(mode), base);
  }
  const flat = plate('flat', 0, 0, 112, 96);
  const a = draw(flat.data, flat.w, flat.h, { ...opts, form: 'vessels' });
  assert.equal(a.formPass.adjusted + a.formPass.relocated, 0);
});
test('form choices survive style, recipe and series round trips and default off for old settings', () => {
  const state = studioStart();
  Object.assign(state.settings, { form: 'hands', scene: true, autoFrame: false });
  const recipe = JSON.parse(seriesSettings(state)),
    look = JSON.parse(encodeLook(state));
  assert.equal(decodeRecipe(JSON.stringify(recipe)).settings.form, 'hands');
  assert.equal(withLook(studioStart(), decodeLook(JSON.stringify(look))).settings.form, 'hands');
  assert.equal(
    seriesState(state, {
      frame: 'full',
      subject: 'universal',
      quality: 'draft',
      includePen: false,
      expression: false,
    }).settings.form,
    'hands',
  );
  for (const value of ['TRUE', 'vase', null, {}, 0]) {
    recipe.settings.form = look.style.form = value;
    assert.throws(() => decodeLook(JSON.stringify(look)));
    assert.throws(() => decodeRecipe(JSON.stringify(recipe)));
  }
  delete recipe.settings.form;
  delete look.style.form;
  assert.equal(decodeRecipe(JSON.stringify(recipe)).settings.form, 'off');
  assert.equal(decodeLook(JSON.stringify(look)).style.form, 'off');
});

test('one lip on one side cannot describe a pair of upright surfaces', () => {
  const { data, w, h } = pot();
  // Continue the other pale surface beyond the top border. Keep the foot.
  for (let y = 0; y < Math.floor(0.46 * h); y++) {
    for (let x = 0; x < Math.floor(0.56 * w); x++) {
      const src = 4 * (x + w * Math.floor(0.46 * h));
      data.copyWithin(4 * (x + y * w), src, src + 4);
    }
  }
  const view = sampleLight(data, w, h);
  const parts = crossSections(view);
  assert.ok(parts && parts.area > 0.105 && parts.score > 0.12);
  const opts = { quality: 'draft', scene: true, subject: 'universal' };
  const control = draw(data, w, h, opts),
    candidate = draw(data, w, h, { ...opts, form: 'vessels' });
  assert.equal(candidate.formPass.adjusted + candidate.formPass.relocated, 0);
  assert.deepEqual(candidate.points, control.points);
});

test('a sustained internal silhouette between two pale walls vetoes a shared arc', () => {
  const { data, w, h } = pot();
  for (let y = Math.floor(0.34 * h); y < Math.floor(0.82 * h); y++)
    for (let x = Math.floor(0.45 * w); x < Math.floor(0.53 * w); x++)
      data.set([83, 97, 124, 255], 4 * (x + w * y));
  const opts = { quality: 'draft', scene: true, subject: 'universal' };
  const sheet = draw(data, w, h, { ...opts, form: 'vessels' });
  assert.deepEqual(sheet.points, draw(data, w, h, opts).points);
  assert.equal(sheet.formPass.relocated, 0);
});
