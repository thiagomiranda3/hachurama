import assert from 'node:assert/strict';
import { test } from 'node:test';
import { adaptStroke, surfaceStrokes } from '../src/engine/surface-strokes.ts';
import { media, response, surfaceField } from '../src/engine/surface-field.ts';

const neutral = Object.fromEntries(media.map((key) => [key, 0]));
const mark = () => new Float32Array([42, 40, 49, 44, 54, 49, 60, 61, 1, 0.34, 0]);

test('the nine material responses preserve path count and have different signatures', () => {
  const signatures = new Set();
  for (const key of media) {
    const p = mark();
    const before = p.slice();
    const w = { ...neutral, [key]: 1 };
    if (key === 'metal') p[10] = 3;
    adaptStroke(p, 0, w, -0.7, 0.21, 1);
    assert.equal(p.length, 11);
    assert.ok(p.every(Number.isFinite));
    assert.ok(p[8] > 0 && p[9] >= 0 && p[9] <= 1);
    if (key === 'skin' || key === 'glass') assert.ok(p[9] < before[9]);
    if (key === 'metal') assert.ok(p[9] > before[9]);
    if (key === 'wood' || key === 'fur') assert.notDeepEqual(p.slice(0, 8), before.slice(0, 8));
    if (key === 'stone' || key === 'leaves')
      assert.ok(Math.abs(p[0] - p[6]) < Math.abs(before[0] - before[6]));
    signatures.add(p.join());
    const locked = mark();
    adaptStroke(locked, 0, w, -0.7, 0.21, 0);
    assert.deepEqual(locked, mark());
  }
  assert.equal(signatures.size, 9);
});

test('flat paper remains neutral, sparse evidence fades, competing influences stay bounded', () => {
  const flat = new Float32Array(81).fill(0.45);
  assert.deepEqual(response(flat, 147, 120, 107, 'person'), neutral);
  const ripples = Float32Array.from(flat, (_, i) => 0.6 + 0.063 * Math.sin(Math.floor(i / 9) * 1.5));
  const mix = response(ripples, 97, 157, 202, 'landscape');
  assert.ok(mix.water > mix.wood && mix.water > 0.3);
  for (const name of ['objects', 'animal', 'landscape', 'botanical', 'person', 'architecture']) {
    const v = response(
      Float32Array.from(flat, (_, i) => ((i * 61 + 49) % 91) / 91),
      126,
      202,
      145,
      name,
    );
    assert.ok(Object.values(v).reduce((s, t) => s + t, 0) <= 1);
  }
});
test('a sharp silhouette and a small reflection reject adjacent geometry changes', () => {
  const w = 98,
    h = 98;
  const fine = Float32Array.from({ length: w * h }, (_, i) =>
    i % w > 48 ? 0.47 + 0.06 * Math.sin(Math.floor(i / w) * 0.72) : 0.08,
  );
  const mask = new Float32Array(w * h).fill(1);
  const frame = { w, h, mask, box: [0, 0, 1, 1] };
  const data = Uint8ClampedArray.from({ length: w * h * 4 }, (_, i) => [118, 161, 220, 255][i % 4]);
  const photo = { data, width: w, height: h };
  const map = surfaceField(frame, fine, photo, 'landscape');
  for (const channel of media)
    assert.ok(Math.abs(map(64 - 0.01, 71)[channel] - map(64 + 0.01, 71)[channel]) < 0.002);
  const p = mark();
  const source = {
    fine,
    mid: fine,
    low: fine,
    edge: new Float32Array(w * h).fill(0.29),
    flow: new Float32Array(w * h),
  };
  surfaceStrokes(p, frame, source, photo, 'landscape', null);
  assert.deepEqual(p, mark());
  const q = mark();
  q[10] = 3;
  const before = q.slice();
  surfaceStrokes(q, frame, source, photo, 'vehicle', null);
  assert.deepEqual(q, before);
});

test('an ambiguous portrait retains pressure-only output even without the expression switch', async () => {
  const { draw } = await import('../src/engine/draw.ts');
  const w = 88,
    h = 43;
  const data = Uint8ClampedArray.from({ length: w * h * 4 }, (_, i) =>
    i % 4 === 3 ? 255 : 112 + 84 * Math.sin((i >> 2) * 0.33) + 9 * (2 - (i % 4)),
  );
  const options = { subject: 'person', scene: true, quality: 'draft', adaptive: true };
  const original = draw(data, w, h, options);
  const proposal = draw(data, w, h, { ...options, surfaceLines: true });
  assert.equal(proposal.materialUse, undefined);
  assert.equal(original.count, proposal.count);
  assert.deepEqual(original.points, proposal.points);
});
