import test from 'node:test';
import assert from 'node:assert/strict';
import { lightTones } from '../src/engine/light-tones.ts';
import { defaults, decodeRecipe } from '../src/engine/settings.ts';
import { decodeLook, lookOf } from '../src/engine/look.ts';
import { resolve, profileVersion } from '../src/engine/profiles.ts';
import { frameData, analyze } from '../src/engine/analysis.ts';
import { draw } from '../src/engine/draw.ts';
import { visibleLayers } from '../src/engine/edits.ts';
import { lineBalance, neutral } from '../src/engine/balance.ts';
import { w, h, swatch } from './warm-band.mjs';

const options = { ...defaults, quality: 'draft', subject: 'person', scene: true, autoFrame: false };
function probe(p = {}, opts = options) {
  const { width = w, height = h } = p,
    rgba = swatch(p);
  const o = resolve(rgba, width, height, opts),
    f = frameData(rgba, width, height, o);
  return { points: lightTones(rgba, width, height, f, analyze(f, o), o), f };
}
test('a warm band needs one coherent area of color and a local change in light', () => {
  for (const p of [
    { plain: true },
    { copies: 2 },
    { copies: 3 },
    { round: true },
    { hue: [172, 172, 172] },
    { hue: [190, 112, 51] },
    { hue: [249, 234, 235] },
    { hue: [243, 18, 11] },
    { width: 34, height: 35 },
  ])
    assert.deepEqual(probe(p).points, []);
});
test('tonal hatching follows a rotated swatch, leaves the reflection clear and replays exactly', () => {
  for (const tilt of [0, 0.7, 1.54, -0.5]) {
    const { points: p, f } = probe({ tilt });
    assert.ok(p.length > 11 * 500 && p.length < 11 * 2000);
    assert.ok(p.every(Number.isFinite));
    assert.deepEqual(probe({ tilt }).points, p);
    for (let k = 0; k < p.length; k += 11) {
      assert.ok(p[k + 9] > 0 && p[k + 9] < 1);
      assert.ok(p[k + 10] === 0 || p[k + 10] === 1);
      for (let j = 0; j <= 24; j++) {
        const t = j / 24,
          s = 1 - t;
        const at = (i) =>
          p[k + i] * s * s * s +
          3 * p[k + i + 2] * s * s * t +
          3 * p[k + i + 4] * s * t * t +
          p[k + i + 6] * t * t * t;
        const X = (at(0) / f.w) * w - w / 2,
          Y = (at(1) / f.h) * h - h * 0.52;
        const a = Math.abs(Math.cos(tilt) * X + Math.sin(tilt) * Y),
          b = Math.abs(Math.cos(tilt) * Y - Math.sin(tilt) * X);
        assert.ok(a > 2 || b > 1, 'reflection core');
        assert.ok((a / 34) ** 2 + (b / 6.5) ** 2 < 1.1, 'warm band');
      }
    }
  }
});
test('the additional pass leaves every earlier coordinate and pressure intact', () => {
  const rgba = swatch();
  for (const extra of [
    { natural: true, contours: true, crossing: 60 },
    { style: 'fine hatching', instrument: 'dry ballpoint', adaptive: true },
  ]) {
    const setup = { ...options, ...extra };
    const base = draw(rgba, w, h, setup);
    const trial = draw(rgba, w, h, { ...setup, lightTones: true });
    assert.ok(trial.count > base.count);
    assert.deepEqual(trial.layers, [...base.layers, { name: 'Midtones', end: trial.count }]);
    const hidden = visibleLayers(trial, ['Midtones']);
    for (const k of ['count', 'points', 'layers', 'toneMix', 'tipPressure'])
      assert.deepEqual(hidden[k], base[k], k);
    const noHatch = lineBalance(trial, { ...neutral, hatch: 0 });
    for (let k = base.count; k < trial.count; k++) {
      assert.equal(trial.toneMix[k], 1);
      assert.equal(noHatch.points[k * 11 + 9], 0);
    }
  }
});
test('other subjects, non-hatched styles and protected portraits do not receive color shading', () => {
  for (const extra of [
    { expression: true },
    { style: 'sketch' },
    { subject: 'universal' },
    { subject: 'animal' },
  ]) {
    const result = draw(swatch(), w, h, { ...options, ...extra, lightTones: true });
    assert.ok(!result.layers.some((l) => l.name === 'Midtones'));
  }
});
test('looks and recipes keep the choice, accept earlier files and reject non-boolean switches', () => {
  assert.equal(defaults.lightTones, false);
  const recipe = {
    version: 3,
    settings: { ...options, profileVersion, color: 'blue', lightTones: true },
    hidden: ['Midtones'],
  };
  const restored = decodeRecipe(JSON.stringify(recipe));
  assert.equal(restored.settings.lightTones, true);
  assert.deepEqual(restored.hidden, ['Midtones']);
  const look = lookOf(restored);
  assert.equal(decodeLook(JSON.stringify(look)).style.lightTones, true);
  delete look.style.lightTones;
  delete recipe.settings.lightTones;
  assert.equal(decodeLook(JSON.stringify(look)).style.lightTones, false);
  assert.equal(decodeRecipe(JSON.stringify(recipe)).settings.lightTones, false);
  for (const v of [1, 'false', null, []]) {
    look.style.lightTones = v;
    recipe.settings.lightTones = v;
    assert.throws(() => decodeLook(JSON.stringify(look)));
    assert.throws(() => decodeRecipe(JSON.stringify(recipe)));
  }
});
