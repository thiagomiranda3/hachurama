import test from 'node:test';
import assert from 'node:assert/strict';
import { createCanvas } from '@napi-rs/canvas';
import { Series, seriesSettings, seriesState, studioStart } from '../src/engine/series.ts';
import { renderResult } from '../src/engine/series-render.ts';
import { decodeRecipe } from '../src/engine/settings.ts';
import { paint } from '../src/engine/render.ts';
import { specimen } from '../lab/ink-proof.mjs';
import { contents } from '../scripts/read-archive.mjs';

const options = {
  subject: 'person',
  quality: 'high',
  frame: 'auto',
  includePen: false,
  expression: true,
};
test('series transfer keeps style, resets local geometry and requires opt-in pen reuse', () => {
  const base = studioStart();
  Object.assign(base.settings, {
    subject: 'animal',
    cx: 0.13,
    cy: 0.42,
    reach: 1.4,
    backgroundHints: [[0.6, 0.78, 1]],
    style: 'fine hatching',
    ink: 1.27,
    filename: 'photo.png',
  });
  Object.assign(base, {
    edits: [{ tool: 'lighten' }],
    gesture: { width: 1, pressure: 1, slant: 0, variation: 0 },
    penAmount: 42,
    hidden: ['Shadows'],
    name: 'private.jpg',
  });
  const state = seriesState(base, options);
  assert.deepEqual(state.edits, []);
  assert.deepEqual(state.settings.backgroundHints, []);
  assert.equal(state.settings.cx, 0.5);
  assert.equal(state.settings.cy, 0.5);
  assert.equal(state.settings.reach, 1);
  assert.equal(state.settings.ink, 1.27);
  assert.equal(state.settings.style, 'fine hatching');
  assert.equal(state.settings.expression, true);
  assert.equal(state.settings.quality, 'high');
  const saved = seriesSettings(state);
  assert.doesNotMatch(saved, /filename|name|png|private|jpg|gesture|penAmount|lighten/);
  assert.deepEqual(decodeRecipe(saved), state);
  const pen = seriesState(base, { ...options, frame: 'full', includePen: true });
  assert.deepEqual(pen.gesture, base.gesture);
  assert.equal(pen.penAmount, 42);
  assert.equal(pen.settings.scene, true);
  assert.equal(pen.settings.autoFrame, false);
  assert.deepEqual(pen.hidden, ['Shadows']);
  assert.equal(base.settings.cx, 0.13);
  base.settings.style = 'continuous';
  assert.equal(seriesState(base, options).settings.expression, false);
});

const entry = (value) => ({
  width: 4,
  height: 3,
  count: 10,
  png: new Blob([String(value)]),
  thumb: new Blob(),
});
test('a stopped series keeps completed files, drops late results and resumes in order', async () => {
  assert.throws(() => new Series([]));
  assert.throws(() => new Series(Array(13).fill('input')));
  const q = new Series(['a', 'b', 'c', 'd']);
  const seen = [],
    updates = [];
  let active = 0,
    first = true;
  async function task(item, signal, progress) {
    assert.equal(active++, 0);
    seen.push(item);
    progress('Drawing ' + item);
    await Promise.resolve();
    active--;
    if (item === 'c') throw Error('Unable to read');
    if (item === 'b' && first) {
      first = false;
      q.stop();
      assert.ok(signal.aborted);
      progress('Too late');
    }
    return entry(item);
  }
  const changed = (index) => updates.push(q.entries[index].message);
  const run = q.run(task, changed);
  await assert.rejects(q.run(task, changed));
  await assert.rejects(q.zip(new AbortController().signal));
  await run;
  assert.equal(q.ready, 1);
  assert.equal(q.pending, 3);
  assert.equal(q.entries[0].item, undefined);
  assert.equal(q.entries[1].item, 'b');
  assert.equal(q.entries[1].output, undefined);
  assert.equal(q.busy, false);
  const partial = contents(
    Buffer.from(await (await q.zip(new AbortController().signal)).arrayBuffer()),
  );
  assert.deepEqual([...partial.keys()], ['01.png']);
  await q.run(task, changed);
  assert.equal(q.ready, 3);
  assert.equal(q.failures, 1);
  assert.equal(q.pending, 0);
  assert.deepEqual(seen, ['a', 'b', 'b', 'c', 'd']);
  assert.ok(q.entries.every((e) => e.item === undefined));
  assert.ok(!updates.includes('Too late'));
  const final = contents(
    Buffer.from(await (await q.zip(new AbortController().signal, studioStart())).arrayBuffer()),
  );
  assert.deepEqual([...final.keys()], ['01.png', '02.png', '04.png', 'Settings.json']);
  assert.equal(final.get('04.png').toString(), 'd');
  const abort = new AbortController();
  abort.abort();
  await assert.rejects(q.zip(abort.signal));
});

test('native series rendering preserves the single pass pixels and retires temporary canvases', async () => {
  const canvas = createCanvas(1, 1);
  const reference = createCanvas(1, 1);
  const color = { ink: '#faebe6', paper: '#372613' };
  const encode = async (c) => new Blob([c.toBuffer('image/png')]);
  for (const nib of ['graphite', 'gel']) {
    const art = specimen(nib);
    paint(reference, art, 1200, color);
    const result = await renderResult(art, color, 1200, canvas, encode);
    assert.ok(Buffer.from(await result.png.arrayBuffer()).equals(reference.toBuffer('image/png')));
    assert.equal(canvas.width, 1);
    assert.equal(Buffer.from(await result.thumb.arrayBuffer()).readUInt32BE(16), 192);
    await assert.rejects(
      renderResult(art, color, 1200, canvas, async () => {
        throw Error('Could not encode');
      }),
    );
    assert.equal(canvas.width, 1);
  }
});
