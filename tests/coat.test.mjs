import test from 'node:test';
import assert from 'node:assert/strict';
import { field } from '../src/engine/strand-field.ts';
import { clearance, strands } from '../src/engine/coat.ts';
import { draw } from '../src/engine/draw.ts';
import { visibleLayers } from '../src/engine/edits.ts';
import { svg } from '../src/engine/render.ts';

function tile() {
  const w = 200,
    h = 192;
  const fine = Float32Array.from(
    { length: w * h },
    (_, i) => 0.55 + 0.061 * Math.sin(Math.floor(i / w) * 0.38),
  );
  const blank = () => new Float32Array(w * h);
  const angle = blank();
  const frame = { w, h, mask: blank().fill(1), warm: blank(), isolated: false };
  const source = { fine, mid: fine, edge: blank().fill(0.06), angle, flow: angle };
  const settings = { seed: 34110, subject: 'animal', side: 1376, length: 1, ink: 1 };
  return { frame, source, settings };
}
test('locks converge along the observed texture, include loose tips and use an independent seed', () => {
  const { frame, source, settings } = tile();
  const run = () => strands(frame, source, settings, null);
  const bundle = run();
  assert.deepEqual(bundle, run());
  for (const p of [bundle.guards, bundle.strays]) {
    assert.ok(p.length > 0 && p.length % 11 === 0);
    for (let k = 0; k < p.length; k += 11) {
      assert.ok(Math.abs(p[k + 6] - p[k]) > Math.abs(p[k + 7] - p[k + 1]));
      assert.ok(p[k + 8] > 0 && p[k + 9] > 0 && p[k + 9] <= 1);
    }
  }
  source.fine.fill(0.42);
  assert.deepEqual(run(), { guards: [], strays: [] });
});
test('a compact reflection inside a dark patch excludes the actual strand path', () => {
  const { frame, source, settings } = tile();
  const { w, h } = frame;
  for (let y = 75; y <= 117; y++) for (let x = 78; x <= 122; x++) source.fine[x + y * w] = 0.8;
  source.fine[100 + 96 * w] = 0.19;
  const f = field(source, w, h, 'midpoint');
  const margin = clearance(source, w, h, f, 1);
  assert.ok(margin[f.index(25, 24)] < 0);
  const { guards, strays } = strands(frame, source, settings, null);
  assert.ok(guards.length > 0);
  for (const p of [guards, strays])
    for (let i = 0; i < p.length; i += 11) {
      for (let k = 0; k <= 32; k++) {
        const t = k / 32,
          s = 1 - t;
        const at = (j) =>
          s ** 3 * p[i + j] +
          3 * s * s * t * p[i + j + 2] +
          3 * s * t * t * p[i + j + 4] +
          t ** 3 * p[i + j + 6];
        assert.ok(Math.hypot(at(0) - 100, at(1) - 96) > 20);
      }
    }
});
test('the same underlying drawing survives an optional fur pass and a layer round trip', () => {
  const {
    frame: { w, h },
    source,
  } = tile();
  const data = Uint8ClampedArray.from({ length: 4 * w * h }, (_, i) =>
    i % 4 === 3 ? 255 : 240 * source.fine[i >> 2],
  );
  const render = (opts) =>
    draw(data, w, h, { subject: 'animal', scene: true, quality: 'draft', ...opts });
  const base = render({});
  const art = render({ coat: true });
  assert.ok(art.count > base.count);
  assert.equal(art.layers.at(-1).end, art.count);
  const hidden = visibleLayers(art, ['Strands', 'Flyaways']);
  assert.deepEqual(hidden.points, base.points);
  assert.match(svg(art), /id="Strands"/);
  assert.doesNotMatch(svg(hidden), /id="Strands"/);
  const unknown = render({ subject: 'universal' });
  for (const options of [
    { subject: 'universal', coat: true },
    { subject: 'person', coat: true, expression: true },
  ]) {
    const fallback = render(options);
    assert.equal(fallback.count, unknown.count);
    assert.deepEqual(fallback.points, unknown.points);
  }
});
