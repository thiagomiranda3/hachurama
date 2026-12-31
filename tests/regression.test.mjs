import test from 'node:test';
import assert from 'node:assert/strict';
import { metrics } from '../lab/metrics.mjs';
import { resolve, profiles } from '../src/engine/profiles.ts';
import { refine } from '../src/engine/refine.ts';
import { edit, validMark } from '../src/engine/edits.ts';

test('structural comparison penalizes a shifted pupil and line', () => {
  const w = 48;
  function eye(shift) {
    return Float32Array.from({ length: w * w }, (_, i) => {
      const x = i % w,
        y = Math.floor(i / w);
      return Number(Math.hypot(x - 23 - shift, y - 20) < 5 || (y === 36 + shift && x > 12 && x < 36));
    });
  }
  const identical = metrics(eye(0), eye(0), w, w),
    other = metrics(eye(0), eye(3), w, w);
  assert.equal(identical.chamfer, 0);
  assert.ok(identical.ssimByWindow.every((x) => Math.abs(x - 1) < 1e-8));
  assert.ok(other.ssimByWindow.every((x) => x < 1));
  assert.ok(other.chamfer > 1);
  assert.ok(other.gradient < identical.gradient);
});
test('profiles retain the selected frame and fall back conservatively', () => {
  const data = new Uint8ClampedArray(32 * 32 * 4).fill(255);
  for (const subject of Object.keys(profiles)) {
    const result = resolve(data, 32, 32, { subject, scene: true, finish: 'intense' });
    assert.equal(result.scene, true);
    assert.equal(result.subject, subject);
    assert.ok(result.ink > 1);
  }
  assert.equal(resolve(data, 32, 32, { subject: 'auto' }).subject, 'universal');
});
const line = () => new Float32Array([1, 5, 4, 5, 7, 5, 9, 5, 1, 0.4, 1]);
test('pressure optimization never increases residual or shifts geometry', () => {
  const p = line(),
    original = line();
  const errors = refine(
    p,
    10,
    10,
    new Float32Array(100).fill(0.55),
    new Float32Array(100),
    6,
    () => {},
  );
  assert.ok(errors[0] > errors.at(-1));
  assert.ok(errors.every((e, i) => !i || e <= errors[i - 1]));
  assert.deepEqual(original.slice(0, 9), p.slice(0, 9));
});
test('protection, edits and undo leave the cached original intact', () => {
  const mark = { tool: 'exclude', radius: 0.2, amount: 1, path: [0, 0.5, 0.3, 0.5, 0.6, 0.5, 1, 0.5] };
  const sketch = { points: line(), w: 10, h: 10, margin: 0 };
  assert.ok(validMark(mark));
  assert.ok(!validMark({ ...mark, amount: 2 }));
  assert.equal(edit(sketch, [mark]).points[9], 0);
  assert.deepEqual(edit(sketch, [{ ...mark, tool: 'protect' }, mark]).points, line());
  assert.deepEqual(sketch.points, line());
});
