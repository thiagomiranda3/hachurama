import assert from 'node:assert/strict';
import test from 'node:test';
import { bands, w, h } from './waves.mjs';
import { draw } from '../src/engine/draw.ts';
import { study } from '../src/engine/framing.ts';
import { horizon } from '../src/engine/coast.ts';

test('the horizon needs smooth sky and broad, repeated, cool movement', () => {
  const grid = study(bands(), w, h);
  const result = horizon(grid);
  assert.ok(result);
  assert.ok(Math.abs(result.level * h - 78) < 4);
  assert.ok(Math.abs(result.bottom * h - 137) < 4);
  for (const kind of ['flat', 'grass']) assert.equal(horizon(study(bands(kind), w, h)), undefined);
  assert.equal(horizon(study(bands(), w, h, 68)), undefined);
});

const input = bands();
const paint = (options) =>
  draw(input, w, h, { quality: 'draft', scene: true, subject: 'landscape', ...options });
test('sea and sky leave structure, highlights and the post intact and limit pressure', () => {
  for (const style of ['realistic', 'fine hatching']) {
    const art = paint({ style, coast: true }),
      base = paint({ style });
    const { air, waves } = art.seascape;
    assert.ok(air > 0 && waves > 0);
    assert.deepEqual(art.layers, base.layers);
    let start = 0,
      n = 0;
    const width = art.w - 2 * art.margin;
    const p = art.points,
      b = base.points;
    for (const { name, end } of art.layers) {
      for (let j = start; j < end * 11; j += 11) {
        assert.ok(p[j + 9] >= 0 && p[j + 9] <= 1);
        const x = ((b[j] + b[j + 6]) * 0.5 * w) / width;
        if (
          name === 'Structure' ||
          b[j + 10] === 3 ||
          (x > 83 &&
            x < 86 &&
            ((b[j + 1] + b[j + 7]) * 0.5 * w) / width > 57 &&
            ((b[j + 1] + b[j + 7]) * 0.5 * w) / width < 98)
        ) {
          for (let k = j; k < j + 11; k++) assert.equal(p[k], b[k]);
        }
        if (p[j] !== b[j] || p[j + 6] !== b[j + 6]) {
          assert.ok(Math.abs(p[j] + p[j + 6] - b[j] - b[j + 6]) < 0.0002);
          assert.ok(Math.abs(p[j + 1] + p[j + 7] - b[j + 1] - b[j + 7]) < 0.0002);
          n++;
        }
      }
      start = end * 11;
    }
    assert.equal(n, air + waves);
  }
});
test('coastal control is deterministic and requires an explicit full landscape', () => {
  const render = paint({ coast: true });
  assert.deepEqual(render, paint({ coast: true }));
  for (const other of [
    { scene: false, autoFrame: true },
    { subject: 'universal' },
    { style: 'technical' },
  ]) {
    const art = paint({ ...other, coast: true });
    assert.ok(!art.seascape);
    assert.ok(Buffer.from(art.points.buffer).equals(Buffer.from(paint(other).points.buffer)));
  }
});
