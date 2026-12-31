import test from 'node:test';
import assert from 'node:assert/strict';
import { draw } from '../src/engine/draw.ts';
import { visibleLayers } from '../src/engine/edits.ts';

const w = 173,
  h = 152;
const options = {
  scene: true,
  quality: 'draft',
  subject: 'animal',
  quiet: 1,
  fringe: true,
  seed: 1551,
};
function coat(level) {
  const p = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const x = (i % w) - w / 2,
      y = Math.floor(i / w) - h / 2;
    const angle = Math.atan2(y, x);
    const body = Math.hypot(x / 57, y / 65) < 1 + 0.033 * Math.sin(36 * angle);
    const detail = Math.hypot(Math.abs(x) - 23, y + 7) < 9;
    const v = body && !detail ? level + 8 * Math.sin(163 * angle) : 12;
    p.set([v, v, v, 255], i * 4);
  }
  return p;
}
test('pale edge marks are short, bounded, repeatable and removable without changing dry skips', () => {
  const photo = coat(226);
  const render = (props) => draw(photo, w, h, { ...options, instrument: 'dry ballpoint', ...props });
  const base = render({ fringe: false });
  const result = render({});
  assert.ok(result.paleEdges);
  assert.ok(result.count > base.count);
  assert.deepEqual(render({}).points, result.points);
  assert.deepEqual(visibleLayers(result, ['Flyaways']).points, base.points);
  const n = base.points.length,
    p = result.points;
  const width = result.w - 2 * result.margin,
    height = result.h - 2 * result.margin;
  for (let i = n; i < p.length; i += 11) {
    assert.ok(p[i + 9] > 0 && p[i + 9] <= 1);
    assert.ok(Math.hypot(p[i] - p[i + 6], p[i + 1] - p[i + 7]) < width * 0.14);
    for (let j = i; j < i + 8; j += 6) {
      const x = (p[j] * w) / width - w / 2,
        y = (p[j + 1] * h) / height - h / 2;
      assert.ok(Math.hypot(Math.abs(x) - 23, y + 7) > 12);
      assert.ok(Math.hypot(x / 57, y / 65) > 0.49);
    }
  }
});
test('pale tips abstain on dark fur and never alter other modes', () => {
  for (const [value, mode] of [
    [49, {}],
    [226, { quiet: 0 }],
    [226, { subject: 'person' }],
    [226, { style: 'engraving' }],
  ]) {
    const photo = coat(value);
    const result = draw(photo, w, h, { ...options, ...mode });
    assert.deepEqual(result, draw(photo, w, h, { ...options, ...mode, fringe: false }));
  }
});
test('fringe can be combined with regular hair without resampling the original drawing', () => {
  const photo = coat(222);
  for (const style of ['realistic', 'fine hatching']) {
    const base = draw(photo, w, h, { ...options, style, fringe: false });
    const result = draw(photo, w, h, { ...options, style, coat: true });
    assert.ok(result.paleEdges);
    assert.deepEqual(visibleLayers(result, ['Flyaways', 'Strands']).points, base.points);
  }
});
