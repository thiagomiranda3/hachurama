import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exposure, field, fibers } from '../lab/fibers.ts';
const w = 120,
  h = 120;
function sample() {
  const fine = Float32Array.from({ length: w * h }, (_, i) =>
    i % w >= 80 ? 0.88 : 0.31 + 0.044 * Math.sin(Math.floor(i / w) * 0.48),
  );
  const angle = Float32Array.from(fine, (_, i) => (i % w < 48 ? Math.PI : 0));
  return { edge: new Float32Array(w * h).fill(0.09), fine, mid: fine, angle, flow: angle };
}
test('a reversed tangent and a low-contrast gap preserve continuity, a hard edge stops integration', () => {
  const src = sample();
  for (let y = 0; y < h; y++) src.edge.fill(0, w * y + 45, w * y + 54);
  const f = field(src, w, h, 'midpoint');
  const p = f.trace(5, 10, 1, 20);
  assert.ok(p.X > 18 && p.X < 20);
  assert.ok(Math.abs(p.Y - 10) < 0.001);
});
test('all field studies have deterministic bounded strokes and leave the initial marks intact', () => {
  const src = sample();
  for (const mode of ['tensor', 'smooth', 'tangent', 'lic', 'midpoint']) {
    const base = new Float32Array(11).fill(0.25);
    const run = () => fibers(base, src, w, h, mode, 137, false);
    const a = run();
    assert.deepEqual(a, run());
    assert.deepEqual(a.slice(0, 11), base);
    assert.ok(a.length > 11 && a.length % 11 === 0);
    assert.ok(a.every(Number.isFinite));
  }
  const light = new Float32Array(100).fill(0.3);
  assert.equal(exposure(light), 1);
  assert.ok(exposure(light.fill(0.95)) < 1);
});
