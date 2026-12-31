import assert from 'node:assert/strict';
import test from 'node:test';
import { draw } from '../src/engine/draw.ts';
import { svg } from '../src/engine/render.ts';

test('rejects truncated buffers', () =>
  assert.throws(() => draw(new Uint8ClampedArray(12), 16, 16), /pixel count/));
test('replays a full-frame drawing and preserves vector geometry', () => {
  const w = 160,
    h = 48,
    data = new Uint8ClampedArray(w * h * 4).fill(255);
  for (let i = 0; i < w * h; i++) {
    const x = i % w,
      y = Math.floor(i / w);
    data.fill(Math.hypot(x - 70, y - 24) < 16 ? 35 : 235, 4 * i, 4 * i + 3);
  }
  const run = (seed) => draw(data, w, h, { scene: true, seed });
  const art = run(52);
  assert.ok(art.count > 100);
  assert.equal(art.points.length, art.count * 11);
  assert.deepEqual(art.points, run(52).points);
  assert.notDeepEqual(art.points, run(1).points);
  assert.ok(art.points.every(Number.isFinite));
  assert.equal(art.isolated, false);
  const out = svg(art);
  assert.equal(out.match(/<path /g).length, art.count);
  assert.doesNotMatch(out, /NaN|undefined|<image/);
});
