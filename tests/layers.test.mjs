import test from 'node:test';
import assert from 'node:assert/strict';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { groups, splitLayers } from '../src/engine/layers.ts';
import { inkFile } from '../src/engine/ink-export.ts';
import { transparent, paint } from '../src/engine/render.ts';
import { visibleLayers } from '../src/engine/edits.ts';
import { contents } from '../scripts/read-archive.mjs';
import { specimen } from '../lab/ink-proof.mjs';

const line = (y, alpha, tone = 0, width = 4) => [2, y, 6, y, 14, y, 18, y, width, alpha, tone];
const example = {
  w: 20,
  h: 20,
  margin: 0,
  count: 8,
  continuous: true,
  points: new Float32Array([
    ...line(5, 1),
    ...line(15, 1),
    ...line(10, 1),
    ...line(5, 1, 3),
    ...line(15, 0.5, 3),
    ...line(10, 0.7, 1),
    ...line(10, 1, 3),
    ...line(10, 0.4, 2),
  ]),
  layers: [
    { name: 'Structure', end: 3 },
    { name: 'Finish', end: 5 },
    { name: 'Contours', end: 8 },
  ],
};
const clear = () => createCanvas(1, 1);
const rgba = (c, x, y) => [...c.getContext('2d').getImageData(x, y, 1, 1).data];
const encode = (c) => new Blob([c.toBuffer('image/png')], { type: 'image/png' });
const palette = { ink: '#ffe792', paper: '#192938' };
function diff(a, b) {
  const u = a.data(),
    v = b.data();
  assert.equal(u.length, v.length);
  let delta = 0,
    peak = 0;
  for (let i = 0; i < u.length; i++) {
    const distance = Math.abs(u[i] - v[i]);
    delta += distance;
    peak = Math.max(peak, distance);
  }
  return { mean: delta / u.length, peak };
}
async function save(s, ext, color = palette, size = 260) {
  const work = clear();
  const file = await inkFile(s, color, size, ext, work, encode);
  assert.equal(work.width, 1);
  assert.equal(work.height, 1);
  return Buffer.from(await file.arrayBuffer());
}

test('a recovery-only pass lifts earlier paint, even when a later pass repaints part of the gap', async () => {
  const canvas = clear();
  transparent(canvas, example, 200, palette);
  assert.deepEqual(rgba(canvas, 100, 50), [0, 0, 0, 0]);
  assert.ok(Math.abs(rgba(canvas, 100, 150)[3] - 128) <= 1);
  assert.ok(Math.abs(rgba(canvas, 100, 100)[3] - 102) <= 1);
  assert.equal(groups(example).filter((g) => g.ink).length, 2);
  const out = createCanvas(200, 200);
  const encoded = contents(await save(example, 'zip', palette, 200));
  assert.deepEqual([...encoded.keys()].sort(), [
    'Ink.png',
    'Layers/01 Structure.png',
    'Layers/02 Contours.png',
    'README.txt',
  ]);
  const ctx = out.getContext('2d');
  for (const id of [...encoded.keys()].sort()) {
    if (!id.startsWith('Layers/')) continue;
    const layer = await loadImage(encoded.get(id));
    ctx.drawImage(layer, 0, 0);
  }
  assert.deepEqual(rgba(out, 100, 50), [0, 0, 0, 0]);
  assert.ok(diff(out, canvas).peak <= 2);
  const restored = visibleLayers(example, ['Finish']);
  transparent(canvas, restored, 200, palette);
  assert.equal(rgba(canvas, 100, 50)[3], 255);
});
test('layers reconstruct transparent ink on white and dark grounds with taper, gaps and grain', async () => {
  for (const nib of ['graphite', 'ballpoint', 'fountain', 'fineliner', 'gel', 'india ink']) {
    const s = specimen(nib);
    const direct = clear();
    transparent(direct, s, 260, palette);
    const parts = [];
    await splitLayers(s, 260, palette, clear(), async (c, name) =>
      parts.push([name, await loadImage(c.toBuffer('image/png'))]),
    );
    assert.deepEqual(
      parts.map((x) => x[0]),
      ['Structure', 'Texture'],
    );
    for (const ground of ['#ffffff', '#192938']) {
      const make = () => {
        const canvas = createCanvas(260, 260),
          ctx = canvas.getContext('2d');
        ctx.fillStyle = ground;
        ctx.fillRect(0, 0, 260, 260);
        return canvas;
      };
      const ink = make(),
        layers = make();
      ink.getContext('2d').drawImage(direct, 0, 0);
      for (const [, image] of [...parts].reverse()) layers.getContext('2d').drawImage(image, 0, 0);
      const error = diff(ink, layers);
      assert.ok(error.mean < 0.12 && error.peak <= 5, nib + JSON.stringify(error));
      if (ground === palette.paper) {
        const full = clear();
        paint(full, s, 260, palette);
        assert.ok(diff(ink, full).peak <= 1);
      }
    }
  }
});
test('OpenRaster writes top first, has a registered thumbnail and omits hidden layers', async () => {
  const s = visibleLayers(specimen('graphite'), ['Texture']);
  s.subject = 'omitted';
  s.name = 'never.jpg';
  const bytes = await save(s, 'ora', palette, 380);
  const entries = contents(bytes);
  assert.equal([...entries.keys()][0], 'mimetype');
  assert.equal(entries.get('mimetype').toString(), 'image/openraster');
  const xml = entries.get('stack.xml').toString();
  assert.match(xml, /w="380" h="380"/);
  assert.match(xml, /name="Structure".*data\/layer1.png/);
  assert.doesNotMatch(xml, /Texture|never|omitted|\.jpg|\.json/);
  const thumb = entries.get('Thumbnails/thumbnail.png');
  assert.equal(thumb.readUInt32BE(16), 256);
  assert.equal(thumb[24], 8);
  assert.equal(thumb[28], 0);
  assert.ok(entries.get('mergedimage.png').equals(await save(s, 'png', palette, 380)));
  assert.ok((await save(s, 'ora', palette, 380)).equals(bytes));
  const nonempty = contents(await save(example, 'ora'));
  const layers = nonempty.get('stack.xml').toString();
  assert.ok(layers.indexOf('Contours') < layers.indexOf('Structure'));
  assert.equal(layers.match(/<layer /g).length, 2);
  await assert.rejects(save(visibleLayers(example, ['Structure', 'Contours']), 'ora'));
  await assert.rejects(save({ ...s, layers: [{ name: 'Invalid" name', end: s.count }] }, 'ora'));
  await assert.rejects(save(s, 'ora', palette, 8192));
});
