import { test } from 'node:test';
import assert from 'node:assert/strict';
import { draw } from '../src/engine/draw.ts';
import { visibleLayers } from '../src/engine/edits.ts';
import { filaments } from '../src/engine/filaments.ts';
import { connectedEdges } from '../src/engine/contours.ts';
import { blur } from '../src/engine/focus.ts';
function detect(fn, w = 160, h = 112, maskFn = () => 1) {
  const map = (cb) => Float32Array.from({ length: w * h }, (_, i) => cb(i % w, Math.floor(i / w)));
  const raw = map(fn),
    fine = blur(raw, w, h, 1);
  const p = connectedEdges(
    { w, h, raw, mask: map(maskFn) },
    { fine, mid: blur(fine, w, h, 4) },
    { width: 1, scale: 1, pressure: 1 },
  );
  return Array.from({ length: p.length / 11 }, (_, i) => Array.from(p.subarray(i * 11, i * 11 + 11)));
}

test('a curve retains its diagonal octants, including on a pixelated small circle', () => {
  for (const radius of [18, 37, 65, 99])
    for (const softness of [0, 1, 3]) {
      const marks = detect(
        (x, y) => {
          const d = radius - Math.hypot(x - 110, y - 110);
          return softness ? Math.min(1, Math.max(0, 0.5 + d / softness)) : Number(d > 0);
        },
        220,
        220,
      );
      const bins = new Set();
      for (const stroke of marks) {
        assert.ok(stroke.every(Number.isFinite));
        if (stroke[10] !== 2) continue;
        for (let i = 0; i <= 90; i++) {
          const t = i / 90,
            s = 1 - t;
          const at = (k) =>
            stroke[k] * s ** 3 +
            3 * stroke[k + 2] * t * s * s +
            3 * stroke[k + 4] * t * t * s +
            stroke[k + 6] * t ** 3 -
            110.5;
          const x = at(0),
            y = at(1);
          assert.ok(Math.abs(radius - Math.hypot(x, y)) < 3.1);
          bins.add((Math.round((Math.atan2(y, x) * 36) / Math.PI) + 72) % 72);
        }
      }
      assert.equal(bins.size, 72);
    }
});
test('sharp corners stay separate and dark marks leave the slot between parallel walls open', () => {
  const slot = detect((x) => Number(x < 55 || x >= 58));
  const lines = slot.filter((m) => m[10] === 2);
  assert.ok(lines.length >= 2);
  for (const p of lines)
    assert.ok(
      [0, 2, 4, 6].every((k) => p[k] + p[8] * 0.55 < 55) ||
        [0, 2, 4, 6].every((k) => p[k] - p[8] * 0.55 > 58),
    );
  const corner = detect((x, y) => Number(x >= 45 && y >= 44)).filter((m) => m[10] === 2);
  assert.ok(corner.some((m) => m[1] < 47 && m[7] < 47));
  assert.ok(corner.some((m) => m[0] < 48 && m[6] < 48));
  for (const m of corner) {
    assert.ok(Math.min(Math.abs(m[0] - m[6]), Math.abs(m[1] - m[7])) < 2);
  }
});
test('reciprocal traces stop at real and masked gaps and reject texture fragments', () => {
  for (const marks of [
    detect((x, y) => Number(x === 47 && Math.abs(y - 55) > 5)),
    detect(
      (x) => Number(x >= 47),
      160,
      112,
      (_, y) => Number(Math.abs(y - 55) > 5),
    ),
  ]) {
    assert.ok(marks.length >= 2);
    for (const m of marks)
      assert.ok([1, 3, 5, 7].every((j) => m[j] < 51) || [1, 3, 5, 7].every((j) => m[j] > 59));
  }
  for (const pixels of [
    () => 0.3,
    (x, y) => Number(x % 7 === 2 && y % 7 === 2),
    (x, y) => Number((x + y) % 3 === 2),
  ])
    assert.deepEqual(detect(pixels), []);
});
test('a thin wire must have support on both sides', () => {
  const w = 128,
    h = 128,
    mask = new Float32Array(w * h).fill(1);
  const traces = (fn) =>
    filaments(
      { w, h, mask, raw: Float32Array.from(mask, (_, i) => fn(i % w, Math.floor(i / w))) },
      { width: 1, pressure: 1, scale: 1 },
    );
  assert.ok(traces((x, y) => Number(x === y)).length > 0);
  assert.equal(traces((x, y) => Number(x >= y)).length, 0);
  assert.equal(traces((x, y) => Number(x % 5 === 0 && y % 5 === 0)).length, 0);
});
test('removing the edge layer restores the original drawing and ink roles for both passes', () => {
  const w = 80,
    h = 48,
    rgba = Uint8ClampedArray.from({ length: w * h * 4 }, (_, i) =>
      i % 4 === 3 ? 255 : Math.floor(i / 4) % w < 40 ? 229 : 54,
    );
  for (const [style, instrument] of [
    ['realistic', 'ballpoint'],
    ['fine hatching', 'dry ballpoint'],
  ]) {
    const opts = { quality: 'draft', style, instrument, scene: true, subject: 'architecture' };
    const before = draw(rgba, w, h, opts);
    const after = draw(rgba, w, h, { ...opts, contours: true });
    assert.equal(after.layers.at(-1).name, 'Edges');
    assert.ok(after.count > before.count);
    const restored = visibleLayers(after, ['Edges']);
    for (const key of ['points', 'toneMix', 'layers', 'count'])
      assert.deepEqual(restored[key], before[key]);
  }
  const uncertain = draw(rgba, w, h, {
    quality: 'draft',
    scene: true,
    subject: 'person',
    expression: true,
    contours: true,
  });
  assert.equal(uncertain.protectedFace, null);
  assert.ok(uncertain.layers.every((l) => l.name !== 'Edges'));
});
