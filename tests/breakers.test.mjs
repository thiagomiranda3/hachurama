import assert from 'node:assert/strict';
import test from 'node:test';
import { draw } from '../src/engine/draw.ts';
import { study } from '../src/engine/framing.ts';
import { fronts } from '../src/engine/breakers.ts';
import { decodeLook, lookOf } from '../src/engine/look.ts';
import { profileVersion } from '../src/engine/profiles.ts';
import { defaults, decodeRecipe } from '../src/engine/settings.ts';
import { height as h, width as w, surf } from './breakers.mjs';

const options = { ...defaults, quality: 'draft', subject: 'landscape', scene: true, autoFrame: false };
const render = (input, extra = {}) => draw(input, w, h, { ...options, ...extra });

test('broken water needs both repeated detail and light next to shadow', () => {
  for (const kind of ['dry', 'still', 'railings', 'frozen', 'ridge'])
    assert.ok(!fronts(study(surf(kind), w, h, 384)), kind);
  assert.ok(!fronts(study(surf(), w, h, 63)));
  for (const kind of ['foam', 'close']) {
    const field = fronts(study(surf(kind), w, h, 384));
    assert.ok(field?.strength.some((v) => v > 0.4));
    assert.ok(field.strength.every((v) => v >= 0 && v <= 1));
  }
});

for (const style of ['realistic', 'fine hatching']) {
  test(style + ' shortens crossings while keeping the coast, post, highlights and structure', () => {
    let across;
    for (const [kind, both] of [
      ['foam', false],
      ['foam', true],
      ['close', false],
    ]) {
      const d = surf(kind);
      const setup = { style, coast: both, contours: kind === 'foam', crossing: 45 };
      const a = render(d, setup),
        b = render(d, { ...setup, breakers: true });
      assert.equal(!!b.seascape, both);
      assert.deepEqual(a.seascape, b.seascape);
      assert.deepEqual(a.crossings, b.crossings);
      assert.deepEqual(a.layers, b.layers);
      assert.deepEqual(a.toneMix, b.toneMix);
      assert.equal(a.count, b.count);
      const p = a.points,
        q = b.points;
      const sx = w / (a.w - 2 * a.margin),
        sy = h / (a.h - 2 * a.margin);
      let start = 0,
        changes = 0;
      for (const layer of a.layers) {
        for (let j = start; j < layer.end * 11; j += 11) {
          let changed = false;
          for (let k = 0; k < 11; k++) if (p[j + k] !== q[j + k]) changed = true;
          if (!changed) continue;
          const x = 0.5 * (p[j] + p[j + 6]),
            y = 0.5 * (p[j + 1] + p[j + 7]);
          assert.ok(['Texture', 'Shadows', 'Finish'].includes(layer.name));
          assert.notEqual(p[j + 10], 3);
          assert.equal(p[j + 8], q[j + 8]);
          assert.equal(p[j + 10], q[j + 10]);
          assert.ok(q[j + 9] >= 0 && q[j + 9] <= 1);
          assert.ok(Math.abs(0.5 * (q[j] + q[j + 6]) - x) < 0.00015);
          assert.ok(Math.abs(0.5 * (q[j + 1] + q[j + 7]) - y) < 0.00015);
          assert.ok(
            Math.hypot(q[j] - q[j + 6], q[j + 1] - q[j + 7]) <
              Math.hypot(p[j] - p[j + 6], p[j + 1] - p[j + 7]),
          );
          assert.ok(kind === 'close' || y * sy > 68);
          assert.ok(y * sy < 177);
          assert.ok(!(x * sx > 81 && x * sx < 88 && y * sy > 41 && y * sy < 154));
          changes++;
        }
        start = layer.end * 11;
      }
      if (both) {
        // Sea and sky has already aligned many long marks in this scene.
        assert.ok(changes > 0 && changes < across, [style, changes, across].join(' '));
      } else {
        assert.ok(changes > 40, [style, kind, changes].join(' '));
        across = changes;
      }
      assert.equal(changes, b.breakers);
    }
  });
}

test('the switch requires an explicit hatched landscape and a full frame', () => {
  const d = surf('close');
  const apply = { breakers: true };
  assert.deepEqual(render(d, apply), render(d, apply));
  for (const extra of [
    { subject: 'auto' },
    { subject: 'person' },
    { subject: 'universal' },
    { style: 'technical' },
    { scene: false, autoFrame: true },
  ]) {
    const b = render(d, { ...extra, ...apply });
    assert.equal(b.breakers, undefined);
    assert.deepEqual(b, render(d, extra));
  }
  const dry = surf('dry');
  assert.deepEqual(render(dry, apply), render(dry));
});

test('Breaking waves survives settings and look round trips independently of Sea and sky', () => {
  const recipe = {
    version: 3,
    settings: { ...options, profileVersion, color: 'blue', breakers: true },
  };
  const read = () => decodeRecipe(JSON.stringify(recipe));
  assert.ok(read().settings.breakers && !read().settings.coast);
  const look = lookOf(read());
  const parse = () => decodeLook(JSON.stringify(look));
  assert.ok(parse().style.breakers && !parse().style.coast);
  delete look.style.breakers;
  delete look.style.lightTones;
  delete recipe.settings.breakers;
  assert.equal(parse().style.breakers, false);
  assert.equal(parse().style.lightTones, false);
  assert.equal(read().settings.breakers, false);
  for (const bad of [1, null, 'true', []]) {
    recipe.settings.breakers = bad;
    look.style.breakers = bad;
    assert.throws(read);
    assert.throws(parse);
  }
});
