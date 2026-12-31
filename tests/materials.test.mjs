import test from 'node:test';
import assert from 'node:assert/strict';
import { surfaces, texture } from '../src/engine/materials.ts';
import { edit, tools } from '../src/engine/edits.ts';

test('flat paper, weave and a vertical stripe field have distinct responses', () => {
  const flat = texture(new Float32Array(81).fill(0.5));
  const weave = texture(Float32Array.from({ length: 81 }, (_, i) => ((i * 17) % 41) / 41));
  const bars = texture(
    Float32Array.from({ length: 81 }, (_, i) => 0.5 + 0.48 * Math.cos((i % 9) * Math.PI * 0.59)),
  );
  assert.equal(flat.entropy, 0);
  assert.equal(flat.homogeneity, 1);
  assert.ok(flat.energy < 1e-9);
  assert.ok(weave.entropy > 0.9);
  assert.ok(weave.lbp > 0);
  assert.ok(bars.anisotropy > 0.8);
  assert.ok(bars.energy > weave.energy);
});
test('a protected edge retains pressure and material fields blend across tile boundaries', () => {
  const tone = Float32Array.from({ length: 64 * 64 }, (_, i) => (i % 64 < 32 ? 0.8 : i % 2));
  const f = surfaces(tone, tone, 64, 64, 'landscape');
  assert.equal(f.adjust(4, 3, 0.8), 1);
  assert.ok(f.adjust(4, 3, 0) < 0.7);
  assert.ok(Math.abs(f.adjust(31.99, 5, 0) - f.adjust(32.01, 5, 0)) < 0.005);
  assert.ok(f.confidence > 0 && f.confidence <= 1);
});
test('local controls are bounded and restore recovers the source stroke', () => {
  const base = {
    w: 30,
    h: 30,
    margin: 0,
    count: 1,
    points: new Float32Array([10, 15, 12, 15, 18, 15, 20, 15, 1, 0.65, 1]),
    layers: [{ name: 'Texture', end: 1 }],
  };
  const mark = { radius: 0.15, amount: 1, path: [0.25, 0.5, 0.4, 0.5, 0.6, 0.5, 0.75, 0.5] };
  for (const tool of tools) {
    const result = edit(base, [{ ...mark, tool }]);
    assert.ok(result.points.every(Number.isFinite));
  }
  const restored = edit(base, [
    { ...mark, tool: 'stone' },
    { ...mark, tool: 'restore' },
  ]);
  assert.deepEqual(restored.points, base.points);
});
