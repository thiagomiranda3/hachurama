import assert from 'node:assert/strict';
import test from 'node:test';
import { hatchAngle, crest } from '../src/engine/hatching.ts';
import { draw } from '../src/engine/draw.ts';
import { createCanvas } from '@napi-rs/canvas';
import { paint, svg } from '../src/engine/render.ts';

test('the hatch field wraps without reversing at half a turn', () => {
  const slope = 0.37;
  for (const turn of [-2, -1, 0, 1, 2])
    for (const mix of [0, 0.2, 0.34, 0.5, 0.99, 1]) {
      const a = hatchAngle(slope, slope + Math.PI * turn, mix);
      assert.ok(Math.abs(a - slope) < 1e-12);
    }
  assert.ok(Math.abs(hatchAngle(0.13, 0.27, 0.5) - 0.2) < 1e-12);
});
test('local crests require two flanks at two scales', () => {
  assert.ok(crest(0.5, 0.46, 0.47, 0.39, 0.43) > 0.04);
  assert.equal(crest(0.5, 0.45, 0.55, 0.39, 0.62), 0);
  assert.equal(crest(0.5, 0.46, 0.47, 0.48, 0.51), 0);
  assert.equal(crest(0.5, 0.5, 0.5, 0.5, 0.5), 0);
});
function synthetic() {
  const w = 120,
    h = 48,
    data = new Uint8ClampedArray(w * h * 4).fill(255);
  for (let y = 8; y < 40; y++)
    for (let x = 8; x < w - 8; x++) {
      const dark = x > 44 && x < 78 && y > 11 && y < 30;
      const flash = dark && ((x >= 54 && x < 57) || x === 71) && y > 16 && y < 21;
      const v = flash ? 255 : dark ? 25 : 156 + Math.floor(y * 0.9);
      const i = (y * w + x) * 4;
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
    }
  return { w, h, data };
}
test('fine hatching is deterministic, respects negative space and retains white accents', () => {
  const { w, h, data } = synthetic();
  const options = { style: 'fine hatching', subject: 'person', quality: 'draft', scene: true };
  const art = draw(data, w, h, options);
  assert.deepEqual(art.points, draw(data, w, h, options).points);
  assert.ok(art.points.every(Number.isFinite));
  assert.deepEqual(
    art.layers.map((l) => l.name),
    ['Texture', 'Shadows', 'Structure', 'Finish'],
  );
  assert.equal(art.layers.at(-1).end, art.count);
  assert.ok(art.count > 100);
  assert.ok(art.points.some((v, j) => j % 11 === 10 && v === 3));
  assert.equal(svg(art).match(/<path /g).length, art.count);
  const canvas = createCanvas(1, 1);
  paint(canvas, art, art.w);
  const value = (x, y) =>
    canvas
      .getContext('2d')
      .getImageData(
        Math.round(art.margin + ((art.w - 2 * art.margin) * (x + 0.5)) / w),
        Math.round(art.margin + ((art.h - 2 * art.margin) * (y + 0.5)) / h),
        1,
        1,
      ).data[1];
  assert.ok(value(55, 18) > 245);
  assert.ok(value(71, 18) > value(66, 18) + 70);
  const blank = draw(new Uint8ClampedArray(w * h * 4).fill(255), w, h, options);
  assert.equal(blank.count, 0);
});

test('uncertain fine hatching retains the selected style and Universal pressure', () => {
  const { w, h, data } = synthetic();
  for (let i = 0; i < data.length; i += 4) data[i] = Math.min(255, data[i] + 50);
  const settings = {
    quality: 'draft',
    style: 'fine hatching',
    scene: true,
    instrument: 'graphite',
    adaptive: true,
  };
  const subject = draw(data, w, h, { ...settings, subject: 'person', expression: true });
  assert.equal(subject.expressionConfidence, undefined);
  assert.deepEqual(subject.points, draw(data, w, h, settings).points);
});

import { glintAt } from '../src/engine/glints.ts';
test('a faint glint needs a dark surround in eight directions', () => {
  const w = 47,
    center = 23;
  const field = (fn) =>
    Float32Array.from({ length: w * w }, (_, i) => fn((i % w) - center, Math.floor(i / w) - center));
  const sample = (fn) => glintAt(field(fn), w, center, center);
  assert.equal(
    sample(() => 0.9),
    undefined,
  );
  assert.equal(
    sample((x, y) => 0.89 + 0.002 * x),
    undefined,
  );
  assert.equal(
    sample((x, y) => 0.89 - 0.12 * Math.exp(-0.35 * y * y)),
    undefined,
  );
  assert.equal(
    sample((x, y) => 0.48 - 0.12 * Math.exp(-0.35 * (x * x + y * y))),
    undefined,
  );
  const glow = field((x, y) => 0.95 - 0.07 * Math.exp(-0.21 * (x * x + y * y)));
  assert.ok(glintAt(glow, w, center, center).contrast > 0.05);
  assert.equal(glintAt(glow, w, center - 2, center), undefined);
  assert.equal(glintAt(glow, w, 1, 1), undefined);
});
