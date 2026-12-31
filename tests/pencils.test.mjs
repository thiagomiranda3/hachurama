import test from 'node:test';
import assert from 'node:assert/strict';
import { createCanvas } from '@napi-rs/canvas';
import { draw } from '../src/engine/draw.ts';
import { paletteFor } from '../src/engine/colors.ts';
import { pencils } from '../src/engine/pigments.ts';
import { accents } from '../src/engine/pencil-accents.ts';
import { pencilMixer } from '../src/engine/pencil-mix.ts';
import { paint, transparent, svg } from '../src/engine/render.ts';
import { sequence } from '../src/engine/timeline.ts';
import { visibleLayers } from '../src/engine/edits.ts';
import { groups } from '../src/engine/layers.ts';
import { seriesState, studioStart } from '../src/engine/series.ts';
import { decodeLook, encodeLook } from '../src/engine/look.ts';

const instrument = 'colored pencil',
  settings = { scene: true, quality: 'draft', instrument };
const w = 160,
  h = 36;
const swatchStrip = () => {
  const c = createCanvas(w, h).getContext('2d');
  for (const [i, color] of ['#ffcc09', '#cb2727', '#348fb8', '#328441', '#ffffff'].entries()) {
    c.fillStyle = color;
    c.fillRect(i * 32, 0, 32, h);
  }
  return c.getImageData(0, 0, w, h).data;
};
const rgb = (hex) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
const picture = () => draw(swatchStrip(), w, h, settings);

test('paper is not a pigment, and mixtures do not depend on sampling order', () => {
  const mix = pencilMixer(),
    reversed = pencilMixer();
  const colors = [
    '#ffe100',
    '#ffffff',
    '#000000',
    '#ce4822',
    '#398da2',
    '#8247bb',
    '#fbd8c1',
    '#fcf9f3',
    '#ce4723',
    '#000003',
  ];
  const results = colors.map((color) => mix(...rgb(color)));
  assert.deepEqual(
    results,
    colors
      .reverse()
      .map((color) => reversed(...rgb(color)))
      .reverse(),
  );
  assert.equal(results[1].base + results[1].coat, 0);
  for (const { base, coat, first, second, line, dominant } of results) {
    assert.ok([base, coat].every((x) => Number.isFinite(x) && x >= 0 && x <= 4));
    assert.ok([first, second, line, dominant].every((x) => x !== 3 && pencils[x]));
  }
  for (let v = 0; v <= 255; v += 5) {
    const { first, second, line } = mix(v, v, v);
    assert.ok([first, second, line].every((k) => [1, 2, 24].includes(k)));
  }
  assert.equal(new Set(paletteFor('blue', instrument)).size, 25);
  assert.throws(() => paletteFor({ ink: '#121b64', paper: 'invalid' }, instrument));
});

test('colored strokes cover bright yellow, respect edges and leave a white reserve', () => {
  const data = swatchStrip(),
    before = data.slice();
  const a = draw(data, w, h, settings),
    b = picture();
  assert.deepEqual(before, data);
  assert.equal(a.nib, instrument);
  assert.deepEqual(a.points, b.points);
  assert.equal(a.count, a.points.length / 11);
  assert.equal(a.toneMix.length, a.count);
  assert.deepEqual(
    groups(a)
      .slice(0, 3)
      .map((x) => x.name),
    ['Base', 'Color', 'Glaze'],
  );
  assert.equal(a.layers.at(-1).end, a.count);
  assert.ok(a.points.every(Number.isFinite));
  for (let i = 0; i < a.points.length; i += 11) {
    const p = a.points;
    assert.ok(p[i + 8] > 0 && p[i + 9] >= 0 && p[i + 9] <= 1 && pencils[p[i + 10]]);
    if (i < 11 * a.layers[2].end) {
      assert.notEqual(p[i + 10], 3);
      const left = Math.min(p[i], p[i + 6]),
        right = Math.max(p[i], p[i + 6]);
      for (const edge of [152, 304, 456, 608]) assert.ok(left >= edge - 1.6 || right <= edge + 1.6);
    }
  }
  const canvas = createCanvas(1, 1);
  paint(canvas, a, a.w);
  const ctx = canvas.getContext('2d');
  function sample(x) {
    const data = ctx.getImageData(x + a.margin - 14, Math.round(a.h / 2) - 15, 28, 30).data;
    return [0, 1, 2].map(
      (k) => (data.filter((_, i) => i % 4 === k).reduce((a, b) => a + b, 0) * 4) / data.length,
    );
  }
  const [yellow, red, blue, green, white] = [0, 1, 2, 3, 4].map((i) => sample(76 + 152 * i));
  assert.ok(yellow[0] > 202 && yellow[1] > 155 && yellow[2] < 110);
  assert.ok(red[0] > red[1] + 75 && red[0] > red[2] + 65);
  assert.ok(blue[2] > blue[0] + 55 && blue[2] > blue[1] + 15);
  assert.ok(green[1] > green[0] + 32 && green[1] > green[2] + 20);
  assert.deepEqual(white, [255, 255, 255]);
  const partial = visibleLayers(a, ['Base', 'Color', 'Glaze']);
  assert.equal(partial.count, a.count - a.layers[2].end);
  assert.deepEqual(partial.toneMix, a.toneMix.slice(a.layers[2].end));
  assert.deepEqual(partial.points, a.points.slice(a.layers[2].end * 11));
});

test('line and dot styles retain their original geometry and continuous lines stay connected', async () => {
  const input = swatchStrip();
  for (const style of ['continuous', 'stipple', 'minimal', 'technical']) {
    const ink = draw(input, w, h, { ...settings, style, instrument: 'ballpoint' });
    const color = draw(input, w, h, { ...settings, style });
    assert.equal(color.count, ink.count);
    assert.deepEqual(color.layers, ink.layers);
    for (let i = 0; i < ink.points.length; i += 11)
      for (let k = i; k < i + 9; k++) assert.equal(color.points[k], ink.points[k]);
    if (style === 'continuous') {
      const data = JSON.parse(await sequence(color, 'blue').text());
      assert.equal(data.mark, 'round');
      assert.equal(data.nib, instrument);
    }
  }
});

test('an uncertain protected portrait has exactly the Universal pencil marks', () => {
  const source = swatchStrip(),
    options = { ...settings, expression: true, subject: 'person' };
  const guarded = draw(source, w, h, options);
  assert.equal(guarded.protectedFace, null);
  assert.deepEqual(guarded.points, picture().points);
});

test('paper, replay, vector output and portable recipes share the same pencils', async () => {
  const art = picture(),
    state = studioStart();
  state.settings = { ...state.settings, ...settings };
  const paper = '#fff1d4',
    color = { paper, ink: '#225533' };
  state.color = color;
  const original = art.points.slice();
  const look = decodeLook(encodeLook(state));
  assert.equal(look.style.instrument, instrument);
  const batch = seriesState(state, {
    frame: 'full',
    quality: 'draft',
    subject: 'universal',
    includePen: false,
    expression: false,
  });
  assert.equal(batch.settings.instrument, instrument);
  assert.deepEqual(batch.color, color);
  const a = createCanvas(1, 1),
    b = createCanvas(1, 1);
  paint(a, art, 760, color);
  let start = 0;
  for (const { end } of art.layers) {
    if (end > start) paint(b, art, 760, color, start, end);
    start = end;
  }
  assert.ok(a.data().equals(b.data()));
  transparent(b, art, 760, color);
  assert.equal(b.data()[3], 0);
  const small = {
    ...art,
    points: art.points.slice(0, 11 * 36),
    count: 36,
    layers: [{ name: 'Base', end: 36 }],
  };
  const out = JSON.parse(await sequence(small, color).text()),
    vector = svg(small, color);
  assert.equal(out.palette[3], paper);
  assert.equal(out.palette.length, 25);
  assert.equal(out.nib, instrument);
  assert.deepEqual(
    out.strokes.flatMap((row) => row.slice(2)),
    [...small.points],
  );
  assert.doesNotMatch(vector, /undefined|<image|data:image|NaN|Infinity|#225533/);
  assert.ok(vector.includes(paper));
  for (let j = 10; j < small.points.length; j += 11)
    assert.ok(vector.includes(out.palette[small.points[j]]));
  assert.deepEqual(art.points, original);
});

test('a sharpened pencil slightly separates two lights and skips a plain edge', () => {
  const w = 56,
    h = 32;
  const mask = new Float32Array(w * h).fill(1);
  const angle = new Float32Array(w * h).fill(Math.PI / 2);
  const at = (x, y) => 3 * (Math.round(x) + w * Math.round(y));
  const mark = (tone) => {
    const light = new Uint8ClampedArray(w * h * 3);
    for (let i = 0; i < w * h; i++) light.fill(tone(i % w, Math.floor(i / w)), i * 3, i * 3 + 3);
    return accents(
      w,
      h,
      mask,
      angle,
      light,
      at,
      () => 24,
      1,
      1,
      () => 0.5,
    );
  };
  const split = mark((x) => (x >= 26 && x <= 28 ? 167 : 244));
  assert.ok(split.length > 0);
  for (let i = 0; i < split.length; i += 11) {
    assert.ok(Math.abs(split[i] - 27) < 1.6 && Math.abs(split[i + 6] - 27) < 1.6);
    assert.ok(split[i + 9] > 0 && split[i + 9] < 0.6);
  }
  assert.deepEqual(
    mark((x) => (x <= 28 ? 167 : 244)),
    [],
  );
  assert.deepEqual(
    mark((x, y) => (x === 27 && y === 14 ? 167 : 244)),
    [],
  );
  assert.deepEqual(
    mark(() => 219),
    [],
  );
  mask.fill(0);
  assert.deepEqual(
    mark((x) => (x >= 26 && x <= 28 ? 167 : 244)),
    [],
  );
});
