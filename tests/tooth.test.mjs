import test from 'node:test';
import assert from 'node:assert/strict';
import { Point, lead, grades } from '../src/engine/lead.ts';
import { fibers } from '../src/engine/fibers.ts';
import { Sheet } from '../src/engine/tooth-map.ts';
import { line, knead, smudge, Stump } from '../src/engine/tooth-tools.ts';
const eps = (a, b, delta = 1e-9) =>
  assert.ok(Math.abs(a - b) < delta * Math.max(1, Math.abs(b)), a + ' versus ' + b);
const crop = (map, w = 109, h = 55, x = -8, y = -2) =>
  Float64Array.from({ length: w * h }, (_, i) => map.darkness(x + (i % w), y + Math.floor(i / w)));
const base = { x: 0, y: 0.38, u: 2.04, v: 0.49, pressure: 0.76 };
const mean = (values) => values.reduce((a, b) => a + b, 0) / values.length;
test('absolute fiber coordinates survive rotation, crop and changes in sample spacing', () => {
  const a = fibers(3),
    b = fibers(3, Math.PI / 2),
    c = fibers(4);
  let along = 0,
    across = 0;
  for (let k = -240; k < 240; k++) {
    const x = k * 0.067,
      y = k * 0.011;
    eps(a(x, y), b(-y, x));
    assert.equal(a(x, y), a(2 * k * 0.0335, 2 * k * 0.0055));
    assert.notEqual(a(x, y), c(x, y));
    along += Math.abs(a(x + 0.07, y) - a(x, y));
    across += Math.abs(a(x, y + 0.07) - a(x, y));
  }
  assert.ok(along < across);
});
test('tile width, construction order and chunked replay do not leave seams', () => {
  function make(tile, reverse = false) {
    const sheet = new Sheet({ tile, seed: 88 });
    assert.equal(sheet.bytes, 0);
    if (reverse) for (let x = 116; x > -20; x--) for (let y = 68; y > -15; y--) sheet.read(x, y);
    function gesture(n) {
      const pencil = new Point('4B', 0.16, 23);
      line(
        sheet,
        pencil,
        { ...base, x: -0.12, y: n * 0.08 + 0.15, v: 0.75 - n * 0.053 },
        { rotate: 1.21, push: true },
      );
    }
    for (let i = 0; i < 4; i++) gesture(i);
    if (reverse) crop(sheet);
    for (let i = 4; i < 9; i++) gesture(i);
    const ink = crop(sheet);
    assert.ok(sheet.bytes > 0 && mean(ink) > 0.12);
    return ink;
  }
  const reference = make(64);
  assert.deepEqual(make(17, true), reference);
  assert.deepEqual(make(143), reference);
  assert.throws(() => new Sheet({ tile: 0 }));
});
test('known hardness, wear, side contact and gradual chip recovery', () => {
  const hard = new Point('4H'),
    soft = new Point('6B');
  assert.equal(lead('6B').hardness, 50);
  assert.equal(lead('HB').origin, 'measured');
  assert.equal(lead('H').origin, 'interpolated');
  assert.equal(lead('9H').origin, 'extrapolated');
  assert.throws(() => lead('7F'));
  assert.equal(grades.length, 20);
  const start = soft.contact(0, 0.2);
  for (const t of [hard, soft]) t.advance(3000, 0.7);
  assert.ok(
    soft.volume > hard.volume * 19 && soft.radius > hard.radius && soft.contact(0, 0.2) > start,
  );
  const small = soft.contact(0, 1.2);
  soft.turn(Math.PI / 2);
  assert.ok(soft.contact(0, 1.2) > small * 1.5);
  const b = soft.radius;
  soft.turn(Math.PI);
  assert.equal(soft.radius, b);
  function stress(s, protect = false, f = 2.4) {
    const point = new Point('5B', 0.094, s);
    return Array.from({ length: 750 }, () => point.continuity(0.08, f, protect));
  }
  const fragmented = stress(394);
  assert.deepEqual(fragmented, stress(394));
  assert.notDeepEqual(fragmented, stress(399));
  assert.ok(fragmented.some((v) => v < 0.5) && fragmented.slice(-93).includes(1));
  assert.ok(stress(394, true).every((v) => v === 1));
  assert.ok(stress(394, false, 0.11).every((v) => v === 1));
});
test('a hard stylus leaves pale grooves, depositing, polishing and erasing retain the relief', () => {
  const tip = lead('HB');
  const ratios = [0.3, 0.38, 0.52, 0.92].map((force) => {
    const paper = new Sheet(),
      plain = new Sheet();
    let well = 0,
      flat = 0;
    for (let y = 0; y < 12; y++)
      for (let x = 0; x < 256; x++) {
        paper.impress(x, y, 0.98);
        well += paper.deposit(x, y, tip, force);
        flat += plain.deposit(x, y, tip, force);
      }
    const before = paper.mass();
    const lifted = knead(paper, 1.7, 0.15, 0.42, 0.92);
    eps(before, paper.mass() + lifted);
    assert.ok(paper.read(68, 6).dent > 0.9);
    return well / flat;
  });
  assert.ok(ratios.every((v, i) => i === 0 || v > ratios[i - 1]));
  assert.ok(ratios[0] < 0.1 && ratios[1] < 0.2 && ratios[3] > 0.85, ratios.join(', '));
});
test('repeated contact consumes capacity and polishing reduces later uptake without darkening', () => {
  const sheet = new Sheet(),
    tip = lead('6B');
  const uptake = [],
    scores = [];
  for (let i = 0; i < 9; i++) {
    let add = 0;
    for (let x = 0; x < 264; x++) add += sheet.deposit(x, 0, tip, 0.87);
    uptake.push(add);
    scores.push(sheet.mass());
  }
  assert.ok(uptake[7] < uptake[1] && scores.every((v, i) => !i || v > scores[i - 1]));
  let lost = 0,
    base = 0;
  const a = new Sheet(),
    b = new Sheet();
  for (let x = 0; x < 128; x++) {
    for (let q = 0; q < 3; q++) b.polish(x, 0, 1);
    eps(b.darkness(x, 0), 0);
    lost += b.deposit(x, 0, tip, 0.72);
    base += a.deposit(x, 0, tip, 0.72);
  }
  assert.ok(lost < base * 0.53);
  const mass = sheet.mass();
  for (let x = 0; x < 264; x++) {
    sheet.polish(x, 0, 1);
    assert.ok(sheet.darkness(x, 0, 1) <= sheet.darkness(x, 0));
  }
  eps(sheet.mass(), mass);
});
test('loose transfer, smudge, stump and dabs close the mass ledger', () => {
  const sheet = new Sheet();
  const point = new Point('5B', 0.21);
  for (let i = 0; i < 5; i++) line(sheet, point, base);
  let before = sheet.mass();
  const info = line(sheet, point, { ...base, y: 0.32, v: 0.5 }, { push: true });
  eps(before + info.deposited, sheet.mass());
  assert.ok(info.displaced > 0);
  before = sheet.mass();
  const original = crop(sheet);
  const changed = smudge(sheet, { x: 0, y: 0.41, u: 2.42, v: 0.52, pressure: 0.79, radius: 0.34 });
  assert.ok(changed > 0);
  eps(before, sheet.mass());
  assert.notDeepEqual(crop(sheet), original);
  const stump = new Stump();
  const first = stump.stroke(sheet, { ...base, radius: 0.28 });
  assert.ok(first.pickup > first.release);
  eps(sheet.mass() + stump.load, before);
  const end = stump.stroke(sheet, { ...base, radius: 0.28, x: 3, u: 5 });
  assert.equal(end.pickup, 0);
  assert.ok(end.release > 0 && end.retained < first.retained);
  eps(sheet.mass() + stump.load, before);
  let waste = 0;
  for (let i = 0; i < 6; i++) {
    const removed = knead(sheet, 0.65, 0.39, 0.4, 0.82);
    assert.ok(removed > 0);
    waste += removed;
    eps(sheet.mass() + stump.load + waste, before);
  }
  assert.ok(crop(sheet).every((x) => x >= 0 && x <= 1));
});

test('only stained and wet tiles allocate the optional channels', () => {
  const sheet = new Sheet({ tile: 19 }),
    pixels = 19 ** 2;
  assert.deepEqual(sheet.reflectance(0, 0), [1, 1, 1]);
  assert.equal(sheet.bytes, 28 * pixels);
  assert.equal(sheet.wet(1, 0, -1), 0);
  assert.equal(sheet.bytes, 28 * pixels);
  const crimson = [1, 0.07, 0.05];
  let a = 0,
    b = 0;
  for (let i = 0; i < 19; i++) a += sheet.stain(i, 0, crimson, 0.8);
  for (let i = 0; i < 19; i++) b += sheet.stain(i, 0, crimson, 0.8);
  assert.ok(a > b && b > 0);
  assert.equal(sheet.bytes, 40 * pixels);
  const before = sheet.reflectance(3, 0);
  assert.ok(before[0] >= before[1] && before[1] >= before[2]);
  assert.equal(sheet.wet(3, 0, 0.5), 0.5);
  assert.equal(sheet.wet(3, 0, 1), 1);
  assert.equal(sheet.wet(3, 0, -0.25), 0.75);
  assert.equal(sheet.read(3, 0).moisture, 0.75);
  assert.deepEqual(sheet.reflectance(3, 0), before);
  assert.equal(sheet.read(19, 0).moisture, 0);
  assert.equal(sheet.bytes, (44 + 28) * pixels);
});

test('a window retains the absolute grain of the sheet across tile boundaries', () => {
  const pitch = 1 / 32;
  const full = new Sheet({ pitch, seed: 37, angle: 0.3 });
  const focus = new Sheet({ pitch, seed: 37, angle: 0.3, tile: 13, origin: [-83 * pitch, 75 * pitch] });
  const pencil = lead('HB');
  for (let y = 0; y < 36; y++)
    for (let x = 0; x < 120; x++) {
      for (const pressure of [0.15, 0.73, 0.8]) {
        assert.equal(
          full.deposit(x - 83, y + 75, pencil, pressure),
          focus.deposit(x, y, pencil, pressure),
        );
      }
      assert.deepEqual(full.read(x - 83, y + 75), focus.read(x, y));
    }
});
