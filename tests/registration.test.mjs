import test from 'node:test';
import assert from 'node:assert/strict';
import { sharedArea, drawingArea, photoArea, viewport, fit, magnify } from '../src/registration.ts';

const page = { w: 1480, h: 968, margin: 52, box: [0, 0, 1, 1] };
const portrait = { w: 1012, h: 1588, margin: 106, box: [0.25, 0.125, 0.5, 0.875] };
function close(a, b) {
  assert.ok(Math.abs(a - b) < 1e-10, [a, b].join(' vs '));
}

test('only the intersection of normalized photo crops can be compared', () => {
  const region = sharedArea(portrait.box, page.box);
  assert.deepEqual(region, [0.25, 0.125, 0.25, 0.75]);
  assert.deepEqual(photoArea(1600, 900, region), [400, 112.5, 400, 675]);
  assert.deepEqual(drawingArea(page, 1480, region), [396, 160, 344, 648]);
  assert.deepEqual(drawingArea(portrait, 1588, region), [106, 106, 800, 1376]);
  assert.equal(sharedArea([0, 0, 0.25, 0.2], portrait.box), null);
  assert.equal(sharedArea([0.26, 0.9, 0.32, 0.95], portrait.box), null);
});
test('landscape and portrait coordinates agree after different paper margins and rounding', () => {
  const shared = sharedArea([0.3, 0.4, 0.8, 0.94], portrait.box);
  for (const frame of [page, portrait]) {
    const [x, y, w, h] = drawingArea(frame, 2200, shared);
    const k = 2200 / Math.max(frame.w, frame.h);
    for (const [u, v] of [
      [0, 0],
      [0.39, 0.42],
      [0.5, 0.5],
      [1, 1],
    ]) {
      const [a, b, c, d] = frame.box;
      close(
        a + (((x + u * w) / k - frame.margin) / (frame.w - 2 * frame.margin)) * (c - a),
        shared[0] + u * shared[2],
      );
      close(
        b + (((y + v * h) / k - frame.margin) / (frame.h - 2 * frame.margin)) * (d - b),
        shared[1] + v * shared[3],
      );
    }
  }
});
test('a pointer stays over the same feature on zoom and panning stops at all four bounds', () => {
  const { view, dest } = viewport(1.5, 900, 700, fit());
  assert.deepEqual(dest, [0, 50, 900, 600]);
  const state = magnify(view, dest, 2, 72, -32);
  const { dest: after } = viewport(1.5, 900, 700, state);
  close(after[0] + (522 / 900) * after[2], 522);
  close(after[1] + (268 / 600) * after[3], 318);
  assert.deepEqual(viewport(1.5, 900, 700, { zoom: 2, x: -1, y: -1 }).dest, [0, 0, 1800, 1200]);
  viewport(1.5, 900, 700, { zoom: 2, x: 2, y: 2 }).dest.forEach((x, i) =>
    close(x, [-900, -500, 1800, 1200][i]),
  );
  assert.equal(magnify(state, after, 50).zoom, 12);
  assert.equal(magnify(state, after, 0.01).zoom, 1);
});
