import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fullPage, rectify, creaseFor, mapping, aspectOf } from '../src/engine/sheet.ts';
import { normalizePage, inspectSheet } from '../src/engine/scan.ts';
import { validGesture } from '../src/engine/gesture.ts';

const quad = [
  [0.18, 0.03],
  [0.83, 0.14],
  [0.96, 0.9],
  [0.04, 0.95],
];
const midpoints = [
  [0.51, 0.05],
  [0.42, 0.79],
];
const mapped = (map, x, y) => map(x, y, [0, 0]);
const close = (a, b) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-7, JSON.stringify([a, b]));

test('four handles define a stable page and reject crossed or collapsed panels', () => {
  const sheet = fullPage();
  assert.equal(aspectOf(sheet, 400, 600), 2 / 3);
  assert.deepEqual(creaseFor(sheet.corners, 'horizontal'), [
    [0, 0.5],
    [1, 0.5],
  ]);
  const flat = mapping({ ...sheet, corners: quad });
  for (const [i, [u, v]] of sheet.corners.entries()) close(mapped(flat, u, v), quad[i]);
  assert.throws(() => mapping({ ...sheet, corners: [quad[0], quad[2], quad[1], quad[3]] }), /corners/);
  assert.throws(() =>
    mapping({
      ...sheet,
      fold: 'vertical',
      crease: [
        [0.9, 0.1],
        [0.1, 0.05],
      ],
    }),
  );
  assert.throws(() => mapping({ ...sheet, fold: 'horizontal', fraction: NaN }));
  assert.throws(() => rectify(new Uint8ClampedArray(), 12, 12, sheet), /larger/);
});

test('both perspective panels meet along every point of a crease', () => {
  for (const fold of ['vertical', 'horizontal']) {
    const sheet = {
      ...fullPage(),
      fold,
      corners: quad,
      crease:
        fold === 'vertical'
          ? midpoints
          : [
              [0.08, 0.48],
              [0.85, 0.69],
            ],
      fraction: 0.46,
    };
    const map = mapping(sheet);
    for (const [i, [u, v]] of fullPage().corners.entries()) close(mapped(map, u, v), quad[i]);
    const at = (u, v) => (fold === 'vertical' ? mapped(map, u, v) : mapped(map, v, u));
    close(at(0.46, 0), sheet.crease[0]);
    close(at(0.46, 1), sheet.crease[1]);
    for (let i = 0; i <= 100; i++) close(at(0.46 - 1e-9, i / 100), at(0.46 + 1e-9, i / 100));
  }
});

test('identity rectification keeps the sampled centers of every line', () => {
  const w = 312,
    h = 240,
    pixels = new Uint8ClampedArray(w * h * 4).fill(255);
  for (let i = 0; i < w * h; i++) pixels.fill(i % 256, 4 * i, 4 * i + 3);
  for (const fold of ['flat', 'horizontal', 'vertical']) {
    const sheet = { ...fullPage(), fold, crease: creaseFor(fullPage().corners, fold) };
    const corrected = rectify(pixels, w, h, sheet, w);
    assert.equal(corrected.w, w);
    assert.equal(corrected.h, h);
    assert.ok(corrected.gray.every((v, i) => Math.abs(v - pixels[4 * i] / 255) < 1e-6));
  }
});

test('independent white points suppress a fold shadow without breaking a stroke', () => {
  const w = 384,
    h = 270,
    sheet = { ...fullPage(), fold: 'horizontal' };
  const paper = Float32Array.from(
    { length: w * h },
    (_, i) =>
      (i % w > 162 && i % w < 165 ? 0.24 : 1) *
      (0.79 + (0.21 * (i % w)) / w) *
      (i < (w * h) / 2 ? 0.57 : 0.94),
  );
  const raw = normalizePage(paper, w, h, fullPage()).strength;
  const clean = normalizePage(paper, w, h, sheet).strength;
  assert.ok(raw[(h / 2 - 1) * w + 42] > 0.17);
  assert.ok(
    clean.every((v, i) => (i % w === 163 || i % w === 164 ? Math.abs(v - 0.76) < 0.02 : v < 0.01)),
  );
});

test('the preview can diagnose an empty sheet without returning a pen', () => {
  const blank = new Uint8ClampedArray(160 * 200 * 4).fill(255);
  const result = inspectSheet(blank, 160, 200, fullPage());
  assert.ok(result.error && !result.pen);
  assert.ok(result.proof.every((v) => v === 255));
  for (let y = 20; y < 186; y += 11)
    for (let x = 10; x < 150; x++) blank.fill(22, 4 * (y * 160 + x), 4 * (y * 160 + x) + 3);
  const sample = inspectSheet(blank, 160, 200, fullPage());
  assert.ok(validGesture(sample.pen));
});
