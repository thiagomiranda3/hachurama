import assert from 'node:assert/strict';
import test from 'node:test';
import { createCanvas } from '@napi-rs/canvas';
import { calibrated, measureContact } from '../src/engine/contact.ts';
import { applyGesture, merge } from '../src/engine/gesture.ts';
import { validContact } from '../src/engine/contact.ts';
import { visibleLayers } from '../src/engine/edits.ts';
import { widthOf, correctedSide } from '../src/engine/scale.ts';
import { fullPage } from '../src/engine/sheet.ts';
import { decodePen, encodePen } from '../src/engine/pen-file.ts';
import { paint, svg } from '../src/engine/render.ts';
import { sequence } from '../src/engine/timeline.ts';

function sample(mm, ppm, angle, darkness = 0.75) {
  const n = Math.round(ppm * 14),
    t = (angle * Math.PI) / 180;
  const gray = Float32Array.from({ length: n * n }, (_, i) => {
    const x = i % n,
      y = Math.floor(i / n);
    const distance = Math.abs(Math.sin(t) * (x - n / 2) + Math.cos(t) * (y - n / 2));
    const coverage = Math.min(1, Math.max(0, (mm * ppm) / 2 + 0.5 - distance));
    return (0.95 - (0.15 * x) / n) * (1 - darkness * coverage);
  });
  return measureContact(gray, n, n, ppm);
}

test('width follows physical scale, rotation and a smooth illumination gradient', () => {
  for (const mm of [0.22, 0.36, 0.52, 0.8])
    for (const ppm of [6, 10, 15, 20]) {
      if (mm * ppm < 3) continue;
      for (const angle of [0, 5, 16, 30, 40, 45, 60, 76, 89, 90, 120, 150]) {
        const measured = sample(mm, ppm, angle);
        assert.ok(
          Math.abs(measured.widthMm[1] - mm) < 0.035,
          JSON.stringify({ mm, ppm, angle, measured }),
        );
        assert.ok(validContact(measured));
      }
    }
  const light = sample(0.42, 20, 15, 0.4),
    heavy = sample(0.42, 20, 15, 0.86);
  assert.ok(Math.abs(light.widthMm[1] - heavy.widthMm[1]) < 0.01);
  assert.ok(heavy.depth[1] - light.depth[1] > 0.36);
});

test('unresolved marks, single lighting steps and invalid scale are rejected', () => {
  assert.throws(() => sample(0.2, 5, 0), /fine|longer/);
  assert.throws(() => sample(0.8, 3, 0), /resolution/);
  const edge = Float32Array.from({ length: 20000 }, (_, i) => (i % 200 > 100 ? 0.55 : 0.96));
  assert.throws(() => measureContact(edge, 200, 100, 12), /longer/);
  assert.throws(() => measureContact(edge, 200, 100, NaN));
  assert.throws(() => widthOf({ unit: 'dpi', value: 72 }, 1440));
  assert.throws(() => widthOf({ unit: 'mm', value: NaN }, 1440));
  assert.equal(widthOf({ unit: 'dpi', value: 600 }, 1200), 50.8);
  assert.equal(widthOf({ unit: 'mm', value: 210 }, 1200), 210);
});

test('a perspective crop cannot create resolution at the far edge', () => {
  const sheet = fullPage();
  assert.equal(correctedSide(sheet, 900, 1200, 210), 1200);
  sheet.aspect = 0.75;
  sheet.corners = [
    [0.4, 0.1],
    [0.6, 0.1],
    [0.9, 0.9],
    [0.1, 0.9],
  ];
  assert.ok(correctedSide(sheet, 900, 1200, 210) < 280);
  const normal = fullPage();
  normal.aspect = 1;
  assert.equal(correctedSide(normal, 3200, 3200, 10), 450);
  assert.equal(correctedSide(normal, 3200, 3200, 210), 2400);
});

const contact = { widthMm: [0.35, 0.52, 0.64], depth: [0.42, 0.8, 0.94], stiffness: 47, deposit: 108 };
const profile = calibrated(contact);
test('calibrated pens keep only summaries and combine with equal weight per scan', () => {
  const combined = merge([profile, calibrated({ ...contact, stiffness: 53, deposit: 122 })]);
  assert.equal(combined.samples, 2);
  assert.equal(combined.contact.stiffness, 50);
  assert.equal(combined.contact.deposit, 115);
  const file = encodePen(combined, 73);
  const parsed = decodePen(file);
  assert.equal(parsed.version, 2);
  assert.deepEqual(parsed.gesture, combined);
  assert.doesNotMatch(file, /dpi|corners|origin|\.jpg|pixels|file|path|ppi|source|name/i);
  assert.throws(() => decodePen(JSON.stringify({ ...parsed, version: 1 })));
  for (const bad of [
    { stiffness: -1 },
    { deposit: 0 },
    { depth: [1, 0, 0] },
    { widthMm: [0.2, 0.4, 5] },
    { name: 'page' },
  ]) {
    assert.throws(() => encodePen({ ...profile, contact: { ...contact, ...bad } }));
  }
  assert.throws(() => merge([profile, { width: 1, pressure: 1, variation: 0, slant: 0 }]));
});

function stroke(y, pressure, width = 1.5, color = 0, len = 60) {
  return [8, y, 8 + 0.3 * len, y + 3, 8 + 0.65 * len, y - 2, 8 + len, y, width, pressure, color];
}
const art = {
  w: 80,
  h: 80,
  margin: 0,
  count: 6,
  layers: [
    { name: 'Texture', end: 2 },
    { name: 'Structure', end: 6 },
  ],
  points: new Float32Array([
    ...stroke(10, 0.44),
    ...stroke(20, 0.6),
    ...stroke(30, 0.7, 0.63),
    ...stroke(40, 0.8, 2, 3),
    ...stroke(50, 0.1),
    ...stroke(60, 0.8, 1, 1, 2),
  ]),
};
const pathData = (s) => svg(s, 'blue', true).match(/ d="[^"]+"/g);

test('stiffness only changes width, deposit only changes coverage, and fine marks never grow', async () => {
  for (const kind of [{}, { dry: true }, { nib: 'graphite' }, { continuous: true }]) {
    const base = { ...art, ...kind };
    const normal = applyGesture(base, profile);
    const stiff = applyGesture(base, calibrated({ ...contact, stiffness: 100 }));
    const ink = applyGesture(base, calibrated({ ...contact, deposit: 50 }));
    assert.notEqual(normal.points[8], stiff.points[8]);
    assert.notEqual(normal.points[9], ink.points[9]);
    for (let i = 0; i < normal.points.length; i++) {
      if (i % 11 !== 8) assert.equal(normal.points[i], stiff.points[i]);
      if (i % 11 !== 9) assert.equal(normal.points[i], ink.points[i]);
      if (i >= 22 || (i % 11 !== 8 && i % 11 !== 9)) assert.equal(normal.points[i], base.points[i]);
    }
    assert.deepEqual(pathData(normal), pathData(ink));
    const c = createCanvas(1, 1),
      d = createCanvas(1, 1);
    paint(c, normal, 350);
    for (let i = 0; i < 6; i++) paint(d, normal, 350, 'blue', i, i + 1);
    assert.ok(c.data().equals(d.data()));
    if (normal.dry) {
      const fragment = visibleLayers(normal, ['Texture']);
      assert.deepEqual(
        [...fragment.tipPressure],
        [3, 4, 5, 6].map((i) => base.points[(i - 1) * 11 + 9]),
      );
      const result = JSON.parse(await sequence(fragment, 'blue').text());
      assert.equal(result.version, 3);
      assert.equal(result.columns.at(-1), 'tipPressure');
      assert.deepEqual(
        result.strokes.map((s) => s.at(-1)),
        [...fragment.tipPressure],
      );
    }
  }
  const uncertain = { ...art, protectedFace: null };
  assert.equal(applyGesture(uncertain, profile), uncertain);
  assert.equal(applyGesture(art, profile, 0), art);
  const protectedArt = {
    ...art,
    protectedFace: { left: { x: 12, y: 10 }, right: { x: 56, y: 10 }, mouth: { x: 40, y: 25 } },
  };
  assert.deepEqual(applyGesture(protectedArt, profile).points, art.points);
});
