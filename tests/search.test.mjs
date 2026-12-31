import assert from 'node:assert/strict';
import test from 'node:test';
import { methods, search } from '../lab/search.mjs';
for (const method of methods)
  test('bounded, repeatable ' + method + ' search', () => {
    const score = ([x, y]) => [(x - 0.35) ** 2, (y + 0.65) ** 2];
    const result = search(method, score);
    assert.deepEqual(result, search(method, score));
    assert.equal(result.history.length, 65);
    assert.ok(
      result.history.every(({ point }) => point.every((x) => Number.isFinite(x) && Math.abs(x) <= 1)),
    );
    assert.ok(result.best.value < result.history[0].value);
    assert.ok(result.front.includes(result.best));
  });
