import assert from 'node:assert/strict';
import test from 'node:test';
import { disputed } from '../src/engine/projections.ts';
import { partition } from '../src/engine/cut.ts';
import { averagePhoto, separate, quietStrokes, removeEmpty } from '../src/engine/background.ts';
import { draw } from '../src/engine/draw.ts';

test('binary partition agrees with exhaustive search including zero capacities and ties', () => {
  let seed = 934;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 25) % 8;
  for (let j = 0; j < 19; j++) {
    const w = 3,
      h = 3,
      n = w * h;
    const p = Float32Array.from({ length: n }, () => random() - 4);
    const u = Float32Array.from(p, () => random() / 2);
    const v = Float32Array.from(p, () => random() / 2);
    const score = (bits) => {
      let cost = 0;
      for (let i = 0; i < n; i++) {
        cost += bits[i] ? Math.max(0, -p[i]) : Math.max(0, p[i]);
        if (i % w < w - 1 && bits[i] !== bits[i + 1]) cost += u[i];
        if (i < n - w && bits[i] !== bits[i + w]) cost += v[i];
      }
      return cost;
    };
    let min = Infinity;
    for (let k = 0; k < 2 ** n; k++) min = Math.min(min, score(p.map((_, i) => (k >> i) & 1)));
    const chosen = partition(w, h, p, u, v);
    assert.equal(score(chosen), min);
    assert.deepEqual(partition(w, h, p, u, v), chosen);
  }
});

const w = 128,
  h = 108;
function pixels(fn) {
  const p = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const v = fn(i % w, Math.floor(i / w));
    p.set([v, v, v, 255], 4 * i);
  }
  return p;
}
const animal = (light = true, cx = 64) =>
  pixels((x, y) => {
    const head = Math.hypot((x - cx) / 36, (y - 53) / 39) < 1;
    const eyes = Math.hypot(Math.abs(x - cx) - 15, y - 43) < 7;
    return (head && !eyes) === light ? 237 : 32;
  });

test('keeps dark internal holes on pale coats and pale holes on dark coats', () => {
  for (const light of [true, false]) {
    const data = animal(light);
    const a = separate(data, w, h);
    assert.ok(a);
    assert.ok(a.coverage > 0.3 && a.coverage < 0.35);
    assert.equal(a.mask[w * 43 + 49], 1);
    assert.equal(a.mask[w * 43 + 79], 1);
    assert.equal(a.mask[w * 10 + 8], 0);
    assert.ok(a.mask.some((v) => v > 0 && v < 1));
    assert.deepEqual(a, separate(data, w, h));
    assert.deepEqual(data, animal(light));
  }
});
test('separation declines tiny, low-contrast and featureless scenes', () => {
  for (const field of [
    () => 50,
    (x) => 128 + x * 0.47,
    (x, y) => (Math.hypot(x - 64, y - 55) > 31 ? 146 : 149),
  ]) {
    assert.equal(separate(pixels(field), w, h), null);
  }
  assert.equal(separate(new Uint8ClampedArray(12 * 28 * 4), 12, 28), null);
});
test('focus and background taps follow the chosen subject across overlapping shapes', () => {
  const data = pixels((x, y) =>
    Math.hypot(x - 47, y - 53) < 32 || Math.hypot(x - 92, y - 53) < 24 ? 245 : 15,
  );
  const options = { cx: 0.365, cy: 0.5, reach: 1.1 };
  const a = separate(data, w, h, options);
  const b = separate(data, w, h, {
    ...options,
    backgroundHints: [
      [0.715, 0.48, -1],
      [0.27, 0.45, 1],
    ],
  });
  assert.ok(a && b);
  assert.ok(a.coverage > b.coverage);
  assert.equal(b.mask[w * 53 + 47], 1);
  assert.ok(b.mask[w * 53 + 92] < 0.1);
  const c = separate(animal(true, 32), w, h, { cx: 0.23, cy: 0.5, reach: 0.85 });
  assert.equal(c.mask[w * 54 + 31], 1);
  assert.ok(c.mask[w * 54 + 82] < 0.1);
});

test('partial fading preserves light strokes and reaches zero only at full strength', () => {
  const matte = separate(animal(), w, h);
  const p = new Float32Array([
    7, 4, 9, 4, 11, 4, 12, 4, 1, 0.5, 2, 7, 4, 9, 4, 11, 4, 12, 4, 2, 0.6, 3, 56, 49, 61, 52, 68, 56,
    71, 54, 1.6, 0.89, 1,
  ]);
  const orig = p.slice();
  quietStrokes(p, w, h, matte, 0.75);
  assert.equal(p[9], 0.125);
  assert.deepEqual(p.subarray(11), orig.subarray(11));
  quietStrokes(p, w, h, matte, 1);
  const skill = removeEmpty({
    points: p,
    count: 3,
    layers: [
      { name: 'One', end: 1 },
      { name: 'Two', end: 3 },
    ],
  });
  assert.equal(skill.count, 1);
  assert.deepEqual(skill.points, orig.subarray(22));
  assert.deepEqual(
    skill.layers.map((l) => l.end),
    [0, 1],
  );
});
test('complete background fade omits hidden vectors even with seeded skips and custom tips', () => {
  for (const config of [{ instrument: 'dry ballpoint' }, { instrument: 'gel', natural: true }]) {
    const opts = { quality: 'draft', scene: true, subject: 'animal', ...config };
    const source = animal(false);
    const normal = draw(source, w, h, opts);
    const faded = draw(source, w, h, { ...opts, quiet: 1 });
    assert.ok(faded.foreground);
    assert.deepEqual(faded.box, normal.box);
    assert.ok(normal.count > faded.count && faded.count > 0);
    assert.equal(faded.layers.at(-1).end, faded.count);
    assert.equal(faded.points.length, 11 * faded.count);
    for (let i = 9; i < faded.points.length; i += 11) assert.ok(faded.points[i] > 0);
  }
});
test('inactive combinations and an uncertain cut return identical marks', () => {
  for (const [data, options] of [
    [animal(), { subject: 'person' }],
    [animal(), { scene: false }],
    [animal(), { style: 'continuous' }],
    [pixels((x) => 60 + x * 0.45), {}],
  ]) {
    const render = (quiet) =>
      draw(data, w, h, { subject: 'animal', scene: true, quality: 'draft', quiet, ...options });
    assert.deepEqual(render(1), render(0));
  }
});

// A deliberately simple profile with a high-contrast internal boundary
// and a low-contrast projection. A first cut can mistake the former for
// the silhouette. A separate patch of the same color must stay outside.
function profile(mirror, gradient) {
  const w = 178,
    h = 146;
  const data = new Uint8ClampedArray(w * h * 4);
  const flip = (x) => (mirror ? w - 1 - x : x);
  for (let i = 0; i < w * h; i++) {
    const x = flip(i % w),
      y = Math.floor(i / w);
    const head = Math.hypot((x - 76) / 45, (y - 68) / 47) < 1;
    const ear = Math.hypot((x - 58) / 15, (y - 25) / 23) < 1;
    const neck = x <= 82 && x >= 33 && y >= 65;
    const jaw = Math.hypot((x - 125) / 33, (y - 78) / 19) < 1;
    const tip = Math.hypot((x - 153) / 14, (y - 71) / 13) < 1 || Math.hypot(x - 157, y - 21) < 7;
    const eye = Math.hypot(x - 97, y - 54) < 7;
    const detail = 14 * (Math.sin(2.75 * x + 0.4 * y) + 0.62 * Math.cos(1.8 * y));
    const paper = gradient ? 72 + Math.sin(y * 0.082) * 12 + Math.sin(x * 0.04) * 11 : 20;
    const val = eye ? 18 : tip ? 30 + 0.6 * detail : head || ear || jaw || neck ? 198 + detail : paper;
    data.set([val + (tip ? 9 : 0), val, val + (tip ? -5 : 0), 255], 4 * i);
  }
  return { w, h, data, index: (x, y) => y * w + flip(x) };
}
test('keeps an attached dark projection on either side of a pale shape', () => {
  for (const mirror of [false, true])
    for (const gradient of [false, true]) {
      const { w, h, data, index } = profile(mirror, gradient);
      const source = data.slice();
      const matte = separate(data, w, h);
      assert.ok(matte);
      assert.equal(matte.mask[index(152, 71)], 1);
      assert.equal(matte.mask[index(97, 54)], 1);
      assert.equal(matte.mask[index(58, 14)], 1);
      assert.equal(matte.mask[index(157, 21)], 0);
      assert.ok(matte.mask.every((x) => x >= 0 && x <= 1));
      assert.deepEqual(data, source);
    }
});
test('an explicit exclusion wins over an automatic projection', () => {
  const { w, h, data, index } = profile(false, true);
  const a = separate(data, w, h, { backgroundHints: [[153 / w, 71 / h, -1]] });
  assert.ok(a);
  assert.equal(a.mask[index(152, 71)], 0);
  assert.equal(a.mask[index(97, 54)], 1);
});

test('long rails attached to a central shape do not justify an automatic fade', () => {
  const rails = pixels((x, y) => {
    const slat = y % 13 < 5 && x > 6 && x < w - 5;
    const subject = (x - 62) ** 2 + (y - 48) ** 2 < 400;
    return (slat || subject ? 215 : 19) + 9 * Math.sin(1.2 * y + 0.5 * x);
  });
  assert.equal(separate(rails, w, h), null);
  const directed = separate(rails, w, h, { cx: 62 / w, cy: 48 / h });
  assert.ok(directed);
  assert.equal(directed.mask[w * 48 + 62], 1);
});

test('the cross-check distrusts a missing ear but tolerates hair and shadows near the bottom', () => {
  const w = 208,
    h = 172;
  const spot = (x, y, radius) =>
    Float32Array.from(
      { length: w * h },
      (_, i) => +(Math.hypot((i % w) - x, Math.floor(i / w) - y) < radius),
    );
  assert.ok(disputed(spot(34, 44, 20), w, h));
  assert.ok(disputed(spot(176, 47, 21), w, h));
  assert.ok(!disputed(spot(34, 44, 2), w, h));
  assert.ok(!disputed(spot(22, 161, 18), w, h));
});

test('sampling a larger photo preserves an attached dark nose and respects local taps', () => {
  const { w, h, data, index } = profile(false, true);
  const W = 3 * w,
    H = 3 * h;
  const larger = new Uint8ClampedArray(4 * W * H);
  for (let j = 0; j < W * H; j++) {
    const i = index(Math.floor((j % W) / 3), Math.floor(j / (3 * W)));
    larger.set(data.subarray(i * 4, i * 4 + 4), j * 4);
  }
  const nose = (m) => m.mask[Math.floor((71 * m.h) / h) * m.w + Math.floor((152 * m.w) / w)];
  const a = separate(larger, W, H);
  assert.ok(a && nose(a) > 0.97);
  assert.deepEqual(a, separate(larger, W, H));
  const b = separate(larger, W, H, { backgroundHints: [[153 / w, 71 / h, -1]] });
  assert.ok(b && nose(b) < 0.04);
});

test('a mirrored photograph produces exactly the reflected automatic mask', () => {
  for (const gradient of [true, false]) {
    const profileA = profile(false, gradient),
      profileB = profile(true, gradient);
    const { w, h } = profileA;
    const a = separate(profileA.data, w, h);
    const alternate = new Uint8ClampedArray(1 + 4 * w * h).subarray(1);
    alternate.set(profileB.data);
    const b = separate(alternate, w, h);
    assert.ok(a && b);
    assert.equal(a.coverage, b.coverage);
    assert.equal(a.contrast, b.contrast);
    const reflected = b.mask.map((_, i) => b.mask[i + w - 1 - 2 * (i % w)]);
    assert.deepEqual(a.mask, reflected);
    assert.deepEqual(alternate, profileB.data);
  }
});
test('repeating pixels outside a partial window do not inflate disagreement', () => {
  const delta = new Float32Array(170 * 130);
  for (let y = 0; y < 130; y++) delta[y * 170] = 1;
  assert.ok(!disputed(delta, 170, 130));
});

test('area averaging distributes boundary pixels and conserves a uniform field', () => {
  const data = new Uint8ClampedArray([10, 17, 0, 255, 40, 17, 75, 255, 160, 17, 150, 255]);
  assert.deepEqual(Array.from(averagePhoto(data, 3, 1, 2, 1)), [20, 17, 25, 255, 120, 17, 125, 255]);
  const patch = new Uint8ClampedArray(4 * 11 * 9);
  patch.fill(122);
  const result = averagePhoto(patch, 11, 9, 7, 4);
  assert.ok(result.every((v, i) => v === (i % 4 === 3 ? 255 : 122)));
});
test('overlapping bins at a corner contribute to all four neighbors', () => {
  const data = new Uint8ClampedArray(3 * 3 * 4);
  data[16] = 252;
  const r = averagePhoto(data, 3, 3, 2, 2);
  assert.deepEqual([r[0], r[4], r[8], r[12]], [28, 28, 28, 28]);
});

// A bright head, a dark folded ear, and a grainy middle gray backdrop.
function foldedEar({ amplitude = 23, dark = 38, light = 224, gray = 126, size = 1 } = {}) {
  const w = 256 * size,
    h = 224 * size;
  const p = new Uint8ClampedArray(4 * w * h);

  let seed = 87192;
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      const x = i / size,
        y = j / size;
      const head = Math.hypot((x - 127) / 63, (y - 100) / 67) < 1;
      const chest = y > 99 && x > 90 && x < 173;
      const ear = x < 105 && Math.hypot((x - 66) / 47, (y - 56) / 29) < 1;
      const flap = Math.hypot((x - 42) / 20, (y - 71) / 39) < 1;
      const odd = ear || flap;
      const eye = Math.hypot(Math.abs(x - 124) - 28, y - 89) < 9;
      const nose = Math.hypot((x - 128) / 21, (y - 127) / 14) < 1;
      const body = head || chest || odd;
      const grain = 2 * (seed / 0xffffffff - 0.5);
      const v = body
        ? (odd || eye || nose ? dark : light) + 12 * grain
        : gray + amplitude * grain + 9 * Math.sin(x / 41) * Math.cos(y / 30);
      const k = i + w * j;
      p.set([v + (body ? 6 : 0), v, v - (body ? 1 : 0), 255], k * 4);
    }
  return { p, w, h };
}
test('a grainy floor does not justify cutting along the inside of a dark fold', () => {
  for (const [size, amplitude, dark] of [
    [2, 26, 96],
    [2, 59, 82],
    [4, 73, 85],
    [2, 28, 38],
  ]) {
    const { p, w, h } = foldedEar({ size, amplitude, dark });
    const cut = separate(p, w, h);
    if (dark === 38) assert.ok(cut);
    if (!cut) continue;
    const at = (x, y) =>
      cut.mask[Math.floor((y * cut.h) / 224) * cut.w + Math.floor((x * cut.w) / 256)];
    assert.ok(at(42, 80) > 0.95);
    assert.ok(at(62, 44) > 0.95);
    assert.ok(at(110, 105) > 0.99);
    assert.ok(at(225, 44) < 0.05);
  }
});
