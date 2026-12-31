import test from 'node:test';
import assert from 'node:assert/strict';
import { applyGesture } from '../src/engine/gesture.ts';
import { encodePen, decodePen, maxPenBytes } from '../src/engine/pen-file.ts';
import { features } from '../src/engine/traces.ts';

const basic = { width: 1.25, pressure: 1.2, variation: 0.12, slant: 0.1 };
const profile = {
  ...basic,
  samples: 2,
  stats: Object.fromEntries(features.map((key) => [key, [0.1, 0.2, 0.8]])),
};
const mark = (x, y, layer = 0) => [x, y, x + 2, y + 1, x + 5, y - 1, x + 8, y, 1, 0.5, layer];

test('pen files round-trip both direct and distribution measurements', () => {
  for (const p of [profile, basic]) {
    for (const amount of [0, 46, 100]) {
      const file = encodePen(p, amount);
      assert.ok(Buffer.byteLength(file) < maxPenBytes);
      assert.deepEqual(decodePen(file), { format: 'hachurama-pen', version: 1, amount, gesture: p });
    }
  }
});
test('invalid pen metadata, ranges and measurement fields are rejected', () => {
  const doc = decodePen(encodePen(profile));
  for (const change of [
    { name: 'example.png' },
    { version: 2 },
    { format: 'settings' },
    { gesture: null },
    { gesture: { ...profile, samples: 13 } },
    { gesture: { ...profile, width: 1.41 } },
    { gesture: { ...profile, points: [0, 0, 1, 1] } },
    ...[
      [-1, 0, 1],
      [0, 1, 2],
      [0, 0.4, 0.1],
      [0, 1],
      [0, 1, 1, 1],
      [0, '0.3', 1],
    ].map((x) => ({ gesture: { ...profile, stats: { ...profile.stats, darkness: x } } })),
    ...[-1, 0.5, 101, null, '50', false].map((amount) => ({ amount })),
  ]) {
    assert.throws(() => decodePen(JSON.stringify({ ...doc, ...change })));
  }
  assert.throws(() => decodePen(' '.repeat(maxPenBytes) + encodePen(profile)));
  assert.throws(() => encodePen({ ...profile, source: 'image.jpg' }));
  assert.throws(() => encodePen(profile, NaN));
});
test('pen influence interpolates width and opacity without moving or tinting highlights', () => {
  const points = new Float32Array([...mark(20, 30), ...mark(40, 12, 3)]);
  const ref = points.slice();
  const base = { points };
  assert.equal(applyGesture(base, profile, 0), base);
  const full = applyGesture(base, profile).points,
    half = applyGesture(base, profile, 50).points;
  assert.deepEqual(full, applyGesture(base, profile, 100).points);
  for (let i = 0; i < points.length; i++) {
    if (i === 8 || i === 9) {
      assert.notEqual(points[i], full[i]);
      assert.equal(half[i], Math.fround((ref[i] + full[i]) / 2));
    } else {
      assert.equal(full[i], ref[i]);
      assert.equal(half[i], ref[i]);
    }
  }
  assert.deepEqual(points, ref);
});
test('portrait protection covers long curved strokes and abstains when uncertain', () => {
  const protectedFace = {
    left: { x: 50, y: 50 },
    right: { x: 90, y: 52 },
    mouth: { x: 70, y: 90 },
    confidence: 0.9,
  };
  const points = new Float32Array([
    ...mark(50, 50),
    ...mark(72, 92),
    ...mark(88, 40),
    ...mark(190, 150),
    -80,
    25,
    0,
    22,
    49,
    48,
    40,
    42,
    1,
    0.45,
    0,
  ]);
  const base = { points, protectedFace };
  const safe = applyGesture(base, profile).points;
  assert.notEqual(safe[41], points[41]);
  assert.deepEqual(safe.slice(0, 33), points.slice(0, 33));
  assert.deepEqual(safe.slice(44), points.slice(44));
  const uncertain = { ...base, protectedFace: null };
  assert.equal(applyGesture(uncertain, profile), uncertain);
});
