import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { specimen } from '../lab/ink-proof.mjs';
import { pot } from '../lab/round-targets.mjs';
import { draw } from '../src/engine/draw.ts';
import { impressSketch } from '../src/engine/pencil-paper.ts';
import { paint, svg, transparent } from '../src/engine/render.ts';
import { splitLayers } from '../src/engine/layers.ts';
import { decodeRecipe } from '../src/engine/settings.ts';
import { encodeLook, decodeLook, withLook } from '../src/engine/look.ts';
import { studioStart, seriesSettings, seriesState } from '../src/engine/series.ts';
import { visibleLayers } from '../src/engine/edits.ts';
import { grainLift } from '../src/engine/paper.ts';

const modes = ['open', 'polished'];
const palette = { ink: '#203341', paper: '#f8ebd7' };
const clear = () => createCanvas(1, 1);

test('surface history changes later strokes without adding ink to the unmarked page', () => {
  for (const nib of ['graphite', 'colored pencil']) {
    const line = [1, 6, 10, 6, 16, 6, 23, 6, 2, 0.27, nib === 'graphite' ? 0 : 16];
    const points = new Float32Array(Array.from({ length: 32 }, () => line).flat());
    const art = {
      w: 25,
      h: 12,
      margin: 0,
      nib,
      points,
      count: 32,
      layers: [{ name: 'Shadows', end: 32 }],
    };
    for (const mode of modes) {
      const copy = { ...art, points: points.slice() },
        again = { ...art, points: points.slice() };
      const info = impressSketch(copy, mode, 38, 4.2);
      impressSketch(again, mode, 38, 4.2);
      assert.deepEqual(copy, again);
      assert.ok(info.fraction > 0 && info.adjusted > 0 && info.bytes < 40000);
      const a = copy.points;
      assert.ok(a[9] > a[31 * 11 + 9] && a[31 * 11 + 9] > 0);
      assert.equal(visibleLayers(copy, []).impression.mode, mode);
      assert.ok(grainLift(nib, copy.impression) !== grainLift(nib));
      const page = clear();
      transparent(page, copy, 425, palette);
      assert.equal(page.getContext('2d').getImageData(120, 12, 1, 1).data[3], 0);
    }
  }
});
test('paper keeps the pressure drawing repeatable, including after partial repaint and vector export', async () => {
  for (const nib of ['graphite', 'colored pencil'])
    for (const mode of modes) {
      const art = specimen(nib);
      if (nib === 'colored pencil') art.points[10] = 12;
      const before = art.points.slice();
      impressSketch(art, mode, 521, 4.8);
      for (let i = 0; i < before.length; i++) {
        if (i % 11 < 8 || i % 11 === 10 || i >= 33) assert.equal(art.points[i], before[i]);
      }
      const a = clear(),
        b = clear();
      paint(a, art, 260, 'black');
      paint(b, art, 260, 'black', 0, 1);
      paint(b, art, 260, 'black', 1, 3);
      paint(b, art, 260, 'black', 3, 4);
      assert.deepEqual(a.data(), b.data());
      const doc = svg(art, 'black', true);
      assert.doesNotMatch(doc, /NaN|Infinity|<image|undefined/);
      assert.equal(doc.match(/<pattern /g).length, 2);
      const source = doc.replace('width="26" height="26"', 'width="260" height="260"');
      const rendered = await loadImage(Buffer.from(source));
      b.getContext('2d').resetTransform();
      b.getContext('2d').drawImage(rendered, 0, 0);
      let error = 0,
        mass = 0;
      const aa = a.data(),
        bb = b.data();
      for (let i = 0; i < aa.length; i += 4) {
        error += Math.abs(aa[i] - bb[i]);
        mass += 255 - aa[i];
      }
      assert.ok(mass > 10000 && error / mass < 0.046, nib + ' / ' + mode + ' ' + error / mass);
      const parts = [];
      const separate = clear();
      transparent(separate, art, 260, palette);
      await splitLayers(art, 260, palette, clear(), async (c) =>
        parts.push(await loadImage(c.toBuffer('image/png'))),
      );
      const ca = createCanvas(260, 260),
        cb = createCanvas(260, 260);
      for (const canvas of [ca, cb]) {
        const g = canvas.getContext('2d');
        g.fillStyle = '#693510';
        g.fillRect(0, 0, 260, 260);
      }
      ca.getContext('2d').drawImage(separate, 0, 0);
      for (const part of parts.reverse()) cb.getContext('2d').drawImage(part, 0, 0);
      const ad = ca.data(),
        bd = cb.data();
      let sum = 0,
        peak = 0;
      for (let i = 0; i < ad.length; i++) {
        const d = Math.abs(ad[i] - bd[i]);
        sum += d;
        peak = Math.max(peak, d);
      }
      assert.ok(
        sum / ad.length < 0.13 && peak <= 5,
        nib + ' / ' + mode + ' ' + [peak, sum / ad.length],
      );
    }
});
test('the worker leaves guarded expressions, non-pencil media and old styles unchanged', () => {
  const { data, w, h } = pot();
  const base = { scene: true, subject: 'universal', quality: 'draft', seed: 582384 };
  const art = (opts, pencilSurface = 'off') => draw(data, w, h, { ...base, ...opts, pencilSurface });
  for (const opts of [
    { instrument: 'graphite', natural: false },
    { instrument: 'ballpoint', natural: true },
    { instrument: 'colored pencil', expression: true, subject: 'person' },
    { instrument: 'colored pencil', style: 'stipple' },
  ]) {
    const control = art(opts);
    assert.deepEqual(art(opts, 'polished'), control);
  }
  for (const opts of [{ instrument: 'graphite', natural: true }, { instrument: 'colored pencil' }]) {
    const made = art(opts, 'open');
    assert.equal(made.impression.mode, 'open');
    assert.ok(made.impression.adjusted > 500);
  }
});
test('pencil surface is portable across looks, recipes and a series and optional on import', () => {
  const state = studioStart();
  Object.assign(state.settings, { instrument: 'colored pencil', pencilSurface: 'polished' });
  const recipe = JSON.parse(seriesSettings(state)),
    look = JSON.parse(encodeLook(state));
  assert.equal(decodeRecipe(JSON.stringify(recipe)).settings.pencilSurface, 'polished');
  assert.equal(
    withLook(studioStart(), decodeLook(JSON.stringify(look))).settings.pencilSurface,
    'polished',
  );
  assert.equal(
    seriesState(state, {
      frame: 'full',
      subject: 'universal',
      quality: 'normal',
      includePen: false,
      expression: false,
    }).settings.pencilSurface,
    'polished',
  );
  for (const value of [true, 'closed', 0, null, {}, '']) {
    recipe.settings.pencilSurface = look.style.pencilSurface = value;
    assert.throws(() => decodeLook(JSON.stringify(look)));
    assert.throws(() => decodeRecipe(JSON.stringify(recipe)));
  }
  delete recipe.settings.pencilSurface;
  delete look.style.pencilSurface;
  assert.equal(decodeRecipe(JSON.stringify(recipe)).settings.pencilSurface, 'off');
  assert.equal(decodeLook(JSON.stringify(look)).style.pencilSurface, 'off');
});
import { delta2000, fromBytes } from '../lab/color-distance.mjs';
test('color errors preserve the neutral axis, symmetry and the short turn across red', () => {
  for (let n = 0; n < 256; n += 5) {
    const p = fromBytes(n, n, n);
    assert.ok(Math.hypot(...p.slice(1)) < 1e-6);
    assert.ok(delta2000(p, p) < 1e-12);
  }
  const u = [65, 21, -0.01],
    v = [65, 21, 0.01],
    w = [65, -21, 0.01];
  assert.ok(delta2000(u, v) < 0.1);
  assert.ok(delta2000(u, w) > 25);
  for (const p of [u, v, w, [60, 0, 0], fromBytes(0, 20, 255)]) {
    for (const q of [u, v, w, [69, 0, 0], fromBytes(255, 128, 0)]) {
      assert.ok(Math.abs(delta2000(p, q) - delta2000(q, p)) < 1e-9);
    }
  }
  assert.ok(Math.abs(delta2000([0, 0, 0], [100, 0, 0]) - 100) < 1e-12);
});
test('subpixel pencil fibers use filled contours on white paper too', async () => {
  for (const nib of ['colored pencil', 'graphite']) {
    const art = specimen(nib);
    impressSketch(art, 'open', 38, 4);
    const data = svg(art, 'black');
    assert.equal(data.match(/<pattern /g).length, 2);
    assert.doesNotMatch(data, /stroke-width=|undefined|NaN|Infinity/);
    for (const side of [48, 101]) {
      const picture = await loadImage(
        Buffer.from(
          data.replace('width="26" height="26"', 'width="' + side + '" height="' + side + '"'),
        ),
      );
      const v = createCanvas(side, side),
        p = clear();
      v.getContext('2d').drawImage(picture, 0, 0);
      paint(p, art, side, 'black');
      const mass = (c) => c.data().reduce((sum, x, i) => sum + (i % 4 === 1 ? 255 - x : 0), 0);
      assert.ok(Math.abs(mass(v) / mass(p) - 1) < 0.095);
    }
  }
});
