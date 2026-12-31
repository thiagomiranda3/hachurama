import test from 'node:test';
import assert from 'node:assert/strict';
import { crosshatch, crossingAngles } from '../src/engine/crossing.ts';
import { draw } from '../src/engine/draw.ts';
import { bands, w, h } from './waves.mjs';

function sample() {
  const plane = (level = 0) => new Float32Array(125 * 100).fill(level);
  const points = Float32Array.from(
    [0, 1, 2, 3, 4].flatMap((i) => [31, 50, 42, 52, 78, 48, 89, 50, 1, 0.75, i === 3 ? 3 : 1]),
  );
  const art = { points, toneMix: Float32Array.of(1, 0, -0.3, -1, -1) };
  const frame = { w: 125, h: 100, raw: plane(0.5), mask: plane(1) };
  const fields = { fine: plane(0.5), mid: plane(0.5), edge: plane(), flow: plane() };
  return { art, frame, fields };
}
test('only full crossing passes rotate, keeping the chord, center, curvature and ink', () => {
  for (const degrees of crossingAngles) {
    const { art, frame, fields } = sample();
    const p = art.points,
      old = p.slice();
    const stats = crosshatch(art, frame, fields, degrees, false);
    if (!degrees) {
      assert.equal(stats, undefined);
      assert.deepEqual(old, p);
      continue;
    }
    const j = 44;
    assert.equal(stats.changed, 1);
    assert.equal(stats.total, 2);
    assert.ok(stats.after < stats.before && stats.after < 7);
    assert.deepEqual(p.slice(0, j), old.slice(0, j));
    assert.deepEqual(p.slice(j + 8), old.slice(j + 8));
    for (let a = 0; a < 8; a += 2)
      for (let b = a + 2; b < 8; b += 2) {
        const length = (q) => Math.hypot(q[j + a] - q[j + b], q[j + a + 1] - q[j + b + 1]);
        assert.ok(Math.abs(length(p) - length(old)) < 0.00002);
      }
    assert.ok(Math.abs(p[j] + p[j + 6] - 120) < 0.00002);
    assert.ok(Math.abs(p[j + 1] + p[j + 7] - 100) < 0.00002);
  }
});
test('both curves must clear highlight pins, a mask, coherent texture and the sea', () => {
  for (const barrier of ['pin', 'mask', 'mid', 'neighbor', 'sea', 'face', 'uncertain']) {
    const { art, frame, fields } = sample(),
      old = art.points.slice();
    // At 90 degrees the proposed tip is near (63,79).
    if (barrier === 'pin') frame.raw[63 + 78 * 125] = 0;
    if (barrier === 'mask') frame.mask[86 + 50 * 125] = 0;
    if (barrier === 'mid') fields.fine[38 + 50 * 125] = 0.35;
    if (barrier === 'neighbor') {
      fields.edge.fill(0.128);
      fields.edge[60 + 50 * 125] = 0;
    }
    if (barrier === 'sea') art.seascape = { bottom: 0.24 };
    if (barrier === 'face')
      art.protectedFace = { left: { x: 59, y: 82 }, right: { x: 67, y: 82 }, mouth: { x: 63, y: 89 } };
    if (barrier === 'uncertain') art.protectedFace = null;
    crosshatch(art, frame, fields, 90, false);
    assert.deepEqual(art.points, old, barrier);
  }
});
test('each hatch engine preserves layers, contours, stroke count and deterministic replay', () => {
  const pixels = bands('flat');
  for (const style of ['realistic', 'fine hatching']) {
    const opts = { style, subject: 'objects', scene: true, quality: 'draft', contours: true };
    const base = draw(pixels, w, h, opts);
    const angled = () => draw(pixels, w, h, { ...opts, crossing: 30 });
    const art = angled();
    assert.ok(art.crossings.changed > 100);
    assert.ok(art.crossings.after < art.crossings.before);
    assert.deepEqual(base.layers, art.layers);
    assert.deepEqual(base.toneMix, art.toneMix);
    let changed = 0;
    for (let n = 0; n < art.count; n++) {
      const i = n * 11;
      if (!base.points.subarray(i, i + 11).every((v, j) => v === art.points[i + j])) {
        assert.ok(art.toneMix[n] < -0.985);
        assert.deepEqual(art.points.slice(i + 8, i + 11), base.points.slice(i + 8, i + 11));
        changed++;
      }
    }
    assert.equal(changed, art.crossings.changed);
    assert.deepEqual(angled().points, art.points);
  }
});
