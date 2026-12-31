import test from 'node:test';
import assert from 'node:assert/strict';
import { createCanvas } from '@napi-rs/canvas';
import { pencilBox, pencilSets, pencilTones } from '../src/engine/pencil-box.ts';
import { oklab, srgb, unpack, chromaHex } from '../src/engine/perceptual.ts';
import { mixerFor } from '../src/engine/color-search.ts';
import { draw } from '../src/engine/draw.ts';
import { sequence } from '../src/engine/timeline.ts';
import { paint, transparent, svg } from '../src/engine/render.ts';
import { seriesSettings, seriesState, studioStart } from '../src/engine/series.ts';
import { decodeLook, encodeLook } from '../src/engine/look.ts';
import { decodeRecipe } from '../src/engine/settings.ts';
import { visibleLayers } from '../src/engine/edits.ts';
const { abs, hypot, max, min } = Math;

test('Oklab round trips preserve white and primary colors with controlled chroma', () => {
  const match = (p, q) => p.every((x, i) => abs(x - q[i]) < 2e-6);
  assert.ok(match(oklab(1, 1, 1), [1, 0, 0]));
  assert.ok(match(oklab(1, 0, 0), [0.62795536, 0.22486306, 0.1258463]));
  for (const [, hex] of pencilBox('extended')) {
    const p = unpack(hex),
      lab = oklab(...p);
    assert.ok(match(srgb(...lab), p));
    assert.equal(chromaHex(hex, 1), hex);
    const grey = unpack(chromaHex(hex, 0));
    assert.equal(new Set(grey).size, 1);
    for (const s of [0, 0.5, 1, 1.5]) {
      const [L, a, b] = oklab(...unpack(chromaHex(hex, s)));
      assert.ok(abs(L - lab[0]) < 0.003);
      const c = hypot(a, b);
      assert.ok(c <= hypot(lab[1], lab[2]) * s + 0.004);
    }
  }
});
test('mixtures respect their support, dose, active box, repeatability and paper slot', () => {
  const source = [
    [0, 0, 0],
    [0.84, 0.34, 0.05],
    [0.13, 0.66, 0.85],
    [0.75, 0.64, 0.52],
    [0.3, 0.3, 0.3],
    [1, 1, 1],
  ];
  for (const n of [1, 2, 3, 5])
    for (const pencilSet of pencilSets) {
      const mix = mixerFor(pencilSet, n);
      for (const c of [undefined, 0.375, 1])
        for (const p of source) {
          const out = mix(...p, c);
          assert.ok(out.pigments.length <= n && out.loss >= 0);
          const total = out.pigments.reduce((sum, e) => sum + e.fraction, 0);
          if (c !== undefined) assert.ok(abs(total - 1) < 1e-5);
          else assert.ok(total <= 1.0000001);
          for (const m of out.pigments) {
            assert.ok(pencilBox(pencilSet)[m.id] && m.id !== 3);
            assert.ok(m.fraction > 0 && m.fraction <= 1.000001);
          }
          assert.ok(out.rgb.every((v) => v >= -1e-8 && v <= 1.000001));
          assert.deepEqual(mix(...p, c), out);
        }
    }
});

import { inflateSync } from 'node:zlib';
import { defaultPage } from '../src/engine/page.ts';
import { vectorPDF } from '../src/engine/pdf.ts';
import { paletteFor } from '../src/engine/colors.ts';

const w = 96,
  h = 24;
function strip(neutral = false) {
  const data = new Uint8ClampedArray(4 * w * h);
  const colors = [
    '#000000',
    '#ff2015',
    '#d8a687',
    '#faff00',
    '#03ffe9',
    '#0123a9',
    '#22aa66',
    '#ffffff',
  ];
  for (let i = 0; i < w * h; i++) {
    const x = i % w;
    const rgb = neutral
      ? Array(3).fill((255 * x) / (w - 1))
      : unpack(colors[Math.floor(x / 12)]).map((v) => v * 255);
    data.set([...rgb, 255], 4 * i);
  }
  return data;
}
const options = { quality: 'draft', scene: true, instrument: 'colored pencil' };
const artFor = (extra = {}, data = strip()) => draw(data, w, h, { ...options, ...extra });
function samePressure(a, b, set) {
  assert.deepEqual(a.layers, b.layers);
  assert.equal(a.count, b.count);
  assert.deepEqual(a.toneMix, b.toneMix);
  assert.equal(a.points.length, b.points.length);
  const count = pencilBox(set).length;
  assert.ok(
    b.points.every((v, i) =>
      i % 11 === 10
        ? Number.isInteger(v) && v >= 0 && v < count && (v === 3) === (a.points[i] === 3)
        : v === a.points[i],
    ),
  );
}
test('box changes preserve geometry, pressure and paper on layered and single-pass drawings', () => {
  const art = artFor();
  assert.deepEqual(artFor({ pencilSet: 'original', colorIntensity: 1 }).points, art.points);
  for (const [set, n] of [
    ['compact', 12],
    ['studio', 24],
    ['extended', 48],
  ]) {
    const box = pencilBox(set);
    assert.equal(box.length, n + 1);
    assert.equal(box[3][0], 'Paper');
    assert.equal(new Set(box.map((e) => e[0])).size, n + 1);
    const b = artFor({ pencilSet: set });
    assert.equal(b.pencilSet, set);
    samePressure(art, b, set);
    assert.deepEqual(artFor({ pencilSet: set, colorIntensity: 1.38 }).points, b.points);
    assert.notDeepEqual(b.points, art.points);
    if (n === 48) assert.ok(b.points.some((v, i) => i % 11 === 10 && v > 24));
  }
  for (const style of ['continuous', 'stipple']) {
    const a = artFor({ style }),
      b = artFor({ style, pencilSet: 'extended' });
    samePressure(a, b, 'extended');
    assert.ok(b.points.some((v, i) => i % 11 === 10 && v > 24));
  }
  const ink = artFor({ instrument: 'ballpoint' });
  const spare = artFor({ instrument: 'ballpoint', pencilSet: 'extended', colorIntensity: 0 });
  assert.deepEqual(spare.points, ink.points);
  assert.deepEqual(paletteFor('blue', spare.nib, spare), paletteFor('blue'));
});
test('a neutral strip avoids saturated pencils, and zero intensity leaves only greys', () => {
  for (const set of ['compact', 'studio', 'extended']) {
    const tones = pencilTones('#fff1d4', { pencilSet: set });
    const neutral = artFor({ pencilSet: set }, strip(true));
    const ids = new Set(neutral.points.filter((_, i) => i % 11 === 10));
    ids.delete(3);
    for (const i of ids) {
      const [, a, b] = oklab(...unpack(tones[i]));
      assert.ok(hypot(a, b) < 0.06, tones[i]);
    }
    const surface = createCanvas(1, 1);
    const art = artFor({ pencilSet: set, colorIntensity: 0 });
    paint(surface, art, 760);
    const pixels = surface.data();
    assert.ok(pixels.every((p, i) => i % 4 > 1 || p === pixels[i + 1]));
    const clear = createCanvas(1, 1);
    transparent(clear, art, 760);
    assert.equal(clear.data()[3], 0);
    assert.deepEqual(visibleLayers(art, ['Color']).pencilSet, set);
    assert.equal(visibleLayers(art, ['Glaze']).colorIntensity, 0);
  }
});
test('wide indices and chroma survive sequence, vector and transparent paths', async () => {
  const art = artFor({ pencilSet: 'extended', colorIntensity: 0.48 });
  const k = art.points.findIndex((v, i) => i % 11 === 10 && v > 24 && v < 46);
  assert.ok(k > 0);
  const id = art.points[k],
    paper = '#fff1d4',
    color = { paper, ink: '#113355' };
  const tones = pencilTones(paper, art);
  assert.notEqual(tones[id], pencilBox('extended')[id][1]);
  const s = {
    ...art,
    points: art.points.slice(k - 10, k + 1),
    count: 1,
    layers: [{ name: 'Base', end: 1 }],
  };
  assert.equal(tones[3], paper);
  assert.deepEqual(JSON.parse(await sequence(s, color).text()).palette, tones);
  for (const exact of [true, false]) {
    const vector = svg(s, color, exact);
    assert.ok(vector.includes(tones[id]) && vector.includes(paper));
    assert.doesNotMatch(vector, /undefined|NaN|Infinity/);
  }
  const data = Buffer.from(await (await vectorPDF(s, color, defaultPage, () => {})).arrayBuffer());
  const raw = data.toString('latin1');
  const m = raw.match(/\/Length (\d+)[^]*?stream\n/);
  const start = m.index + m[0].length;
  const bytes = data.subarray(start, start + Number(m[1]));
  const stream = (
    m[0].includes('FlateDecode') || raw.slice(0, start).includes('/FlateDecode')
      ? inflateSync(bytes)
      : bytes
  ).toString('ascii');
  for (const tone of [tones[id], paper]) {
    const rgb = unpack(tone)
      .map((v) => Math.round(v * 1e8) / 1e8)
      .join(' ');
    assert.ok(stream.includes(rgb + ' '), tone);
  }
});
test('looks, recipes and series keep the box while old files keep the original output', () => {
  const base = studioStart();
  const controls = { pencilSet: 'extended', colorIntensity: 1.17 };
  Object.assign(base.settings, options, controls);
  const recipe = JSON.parse(seriesSettings(base)),
    look = JSON.parse(encodeLook(base));
  const series = seriesState(base, {
    frame: 'full',
    quality: 'draft',
    subject: 'universal',
    includePen: false,
    expression: false,
  });
  for (const s of [
    decodeRecipe(JSON.stringify(recipe)).settings,
    decodeLook(JSON.stringify(look)).style,
    series.settings,
  ]) {
    assert.deepEqual({ pencilSet: s.pencilSet, colorIntensity: s.colorIntensity }, controls);
  }
  for (const [file, key, decode] of [
    [recipe, 'settings', decodeRecipe],
    [look, 'style', decodeLook],
  ]) {
    delete file[key].colorIntensity;
    delete file[key].pencilSet;
    const old = decode(JSON.stringify(file))[key];
    assert.equal(old.pencilSet, 'original');
    assert.equal(old.colorIntensity, 1);
    for (const invalid of [
      { pencilSet: 'missing' },
      { pencilSet: null },
      { colorIntensity: '0.5' },
      { colorIntensity: -0.01 },
      { colorIntensity: 1.51 },
    ]) {
      assert.throws(() => decode(JSON.stringify({ ...file, [key]: { ...file[key], ...invalid } })));
    }
  }
});
