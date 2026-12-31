import test from 'node:test';
import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';
import { layout, defaultPage, formats } from '../src/engine/page.ts';
import { vectorPDF } from '../src/engine/pdf.ts';
import { specimen } from '../lab/ink-proof.mjs';
import { visibleLayers } from '../src/engine/edits.ts';
import { nibPath, nibBuffer } from '../src/engine/nib.ts';

const near = (a, b, tolerance = 1e-6) => assert.ok(Math.abs(a - b) < tolerance, a + ' and ' + b);
const wide = { w: 600, h: 300 };
test('standard sheets preserve size, center the entire drawing and never shrink the margin', () => {
  for (const format of Object.keys(formats))
    for (const orientation of ['auto', 'portrait', 'landscape']) {
      const options = { ...defaultPage, format, orientation, margin: 6.75 };
      for (const source of [wide, { w: 311, h: 913 }, { w: 491, h: 491 }]) {
        const { w, h, scale, drawing, visible, trim } = layout(source, options);
        assert.deepEqual(
          [w, h].sort((a, b) => a - b),
          formats[format],
        );
        if (w !== h)
          assert.equal(
            w > h,
            orientation === 'landscape' || (orientation === 'auto' && source.w > source.h),
          );
        near(source.w * scale, visible.w);
        near(source.h * scale, visible.h);
        near(w - 2 * drawing.x, drawing.w);
        near(h - 2 * drawing.y, drawing.h);
        near(Math.min(visible.x, visible.y), options.margin);
        assert.equal(trim, null);
      }
    }
});
test('fill mode can trim either end without distorting the sheet', () => {
  for (const [source, axis, trim] of [
    [wide, 'x', 'horizontal'],
    [{ w: 300, h: 600 }, 'y', 'vertical'],
  ]) {
    for (const position of [0, 25, 50, 100]) {
      const {
        drawing,
        visible,
        trim: actual,
      } = layout(source, { ...defaultPage, format: 'Square', fit: 'cover', position });
      assert.equal(trim, actual);
      near(drawing[axis], 10 - (190 * position) / 100);
      near(drawing.w / drawing.h, source.w / source.h);
      assert.deepEqual(visible, { x: 10, y: 10, w: 190, h: 190 });
    }
  }
  const full = layout(wide, { ...defaultPage, format: 'Letter', margin: 0 });
  assert.equal(full.w, 279.4);
  for (const settings of [
    { margin: NaN },
    { margin: -1 },
    { margin: 100.1 },
    { format: 'toString' },
    { fit: 'stretch' },
    { position: 101 },
    { orientation: 'custom' },
  ])
    assert.throws(() => layout(wide, { ...defaultPage, ...settings }));
  assert.throws(() => layout({ w: 0, h: 312 }, defaultPage));
});

async function inspect(art, color = 'blue', options = defaultPage) {
  const trace = [];
  const pdf = await vectorPDF(art, color, options, (n) => trace.push(n));
  assert.equal(pdf.type, 'application/pdf');
  assert.equal(trace.at(-1), 100);
  assert.deepEqual(
    trace,
    [...trace].sort((a, b) => a - b),
  );
  const data = Buffer.from(await pdf.arrayBuffer()).toString('latin1');
  assert.ok(data.startsWith('%PDF-1.7\n'));
  const start = Number(data.match(/startxref\n(\d+)\n%%EOF\n$/)[1]);
  const [xref, table, , ...offsets] = data.slice(start).split('\n');
  assert.equal(xref, 'xref');
  const count = Number(table.split(' ')[1]) - 1;
  const values = offsets.slice(0, count).map((row) => parseInt(row));
  const streams = [];
  for (const [index, from] of values.entries()) {
    const raw = data.slice(from, values[index + 1] ?? start);
    assert.ok(raw.startsWith(index + 1 + ' 0 obj\n'));
    assert.ok(raw.endsWith('\nendobj\n'));
    if (index < 3) continue;
    const length = Number(raw.match(/\/Length (\d+)/)[1]);
    const pos = raw.indexOf('stream\n') + 7;
    assert.equal(raw.slice(pos + length), '\nendstream\nendobj\n');
    const bytes = Buffer.from(raw.slice(pos, pos + length), 'latin1');
    const stream = (raw.includes('/FlateDecode') ? inflateSync(bytes) : bytes).toString('ascii');
    assert.doesNotMatch(stream, /undefined|Infinity|NaN|\d[eE][+-]\d/);
    streams.push(stream);
  }
  return { data, head: data.slice(0, values[3]), stream: streams[0], tiles: streams.slice(1) };
}

test('the PDF contains only vector operators, with binary-safe offsets and no photo metadata', async () => {
  const { nib, ...base } = specimen('graphite');
  const art = {
    ...base,
    subject: 'hidden',
    name: 'sensitive.jpg',
    layers: [
      { name: 'Shadows', end: 2 },
      { name: 'Structure', end: 4 },
    ],
  };
  const colored = { ink: '#ffffff', paper: '#330066' };
  const { head, stream, tiles } = await inspect(visibleLayers(art, ['Shadows']), colored, {
    ...defaultPage,
    format: 'Letter',
    margin: 25.4,
  });
  assert.match(head, /\/MediaBox \[0 0 612 792\] \/ArtBox \[72 162 540 630\]/);
  assert.match(head, /\/PrintScaling \/None/);
  assert.doesNotMatch(head, /hidden|sensitive|\/Image|\/Metadata|\/Info/);
  assert.match(stream, /72 162 468 468 re W n\n0.2 0 0.4 rg/);
  assert.equal(stream.match(/ c f\n/g).length, 2);
  assert.equal(tiles.length, 0);
  const a = await inspect(art);
  assert.notEqual(a.data, head);
  assert.equal(a.data, (await inspect(art)).data);
  const dry = await inspect({ ...art, dry: true, tipPressure: new Float32Array(4).fill(0.9) });
  assert.notEqual(dry.stream, (await inspect({ ...art, dry: true })).stream);
  const continuous = await inspect({ ...art, continuous: true });
  assert.equal(continuous.stream.match(/ c S\n/g).length, 4);
  assert.match(continuous.stream, /1 J/);
});
test('a natural tip uses cubic caps, even-odd graphite gaps and aligned vector fibers', async () => {
  const sample = specimen('graphite');
  const { tiles, stream } = await inspect(sample, 'black', {
    ...defaultPage,
    format: 'Square',
    margin: 0,
  });
  assert.equal(tiles.length, 3);
  const mask = tiles.pop();
  assert.ok(tiles.every((tile) => tile.length > 1000));
  assert.match(stream, /\/grain gs/);
  assert.match(mask, /\/p0 scn/);
  assert.match(mask, /\/p1 scn/);
  assert.match(stream, / l h /);
  const path = nibBuffer();
  const n = nibPath(sample.points, 0, 'graphite', path);
  const first = stream.split(' m ')[1].split(' c ')[n].split(' ').map(Number);
  const k = 2 + n * 6;
  near(first[0], (path[k - 2] + 2 * path[k]) / 3, 0.0006);
  near(first[3], (path[k + 3] + 2 * path[k + 1]) / 3, 0.0006);
  near(first[5], path[k + 3], 0.0006);
  assert.ok(stream.includes(' f*\n'));
});

test('the pencil PDF paints actual pigment values and lifts back to tinted paper', async () => {
  const art = specimen('colored pencil');
  const palette = [5, 12, 24, 3];
  for (let i = 0; i < 4; i++) art.points[11 * i + 10] = palette[i];
  const { stream, tiles, head } = await inspect(art, { ink: '#123456', paper: '#fff1d4' });
  assert.equal(tiles.length, 3);
  assert.doesNotMatch(head, /\/Image|\/Metadata/);
  for (const code of ['ffcc09', '244db2', '938984', 'fff1d4']) {
    const rgb = code
      .match(/../g)
      .map((v) => String(Math.round((parseInt(v, 16) * 1e8) / 255) / 1e8))
      .join(' ');
    assert.ok(stream.includes(rgb + ' rg'), code);
  }
});
