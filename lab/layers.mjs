// Check the public sample with a reader independent of the browser's PNG
// and archive writers. Only the fixed, freshly generated paths enter unzip.
import { mkdir, writeFile } from 'node:fs/promises';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { draw } from '../src/engine/draw.ts';
import { inkFile } from '../src/engine/ink-export.ts';

const sample = await loadImage('public/chelsea.png');
const ctx = createCanvas(sample.width, sample.height).getContext('2d');
ctx.drawImage(sample, 0, 0);
const pixels = ctx.getImageData(0, 0, sample.width, sample.height).data;
const original = draw(pixels, sample.width, sample.height, {
  quality: 'draft',
  scene: true,
  subject: 'animal',
  coat: true,
  contours: true,
});
for (const [id, color] of [
  ['blue', 'blue'],
  ['light', { ink: '#fff1d4', paper: '#121b64' }],
]) {
  const cwd = 'reports/layers/' + id + '-proof';
  await mkdir(cwd, { recursive: true });
  function run(program, args, expected = [0]) {
    const result = spawnSync(program, args, { cwd, encoding: 'utf8' });
    if (result.error) throw result.error;
    assert.ok(expected.includes(result.status), result.stderr);
    return (result.stdout + result.stderr).trim();
  }
  const encoder = async (c) => new Blob([c.toBuffer('image/png')]);
  for (const format of ['zip', 'ora']) {
    const data = await inkFile(original, color, 1200, format, createCanvas(1, 1), encoder);
    await writeFile(cwd + '/ink.' + format, new Uint8Array(await data.arrayBuffer()));
    run('unzip', ['-t', 'ink.' + format]);
  }
  run('unzip', ['-oqq', 'ink.ora']);
  const xpath = (query) => run('xmllint', ['--xpath', query, 'stack.xml']);
  const count = Number(xpath('count(/image/stack/layer)'));
  assert.equal(count, 7);
  const order = [];
  for (let i = count; i > 0; i--) {
    const layer = xpath('string(/image/stack/layer[' + i + ']/@src)');
    assert.match(layer, /^data\/layer[1-7]\.png$/);
    order.push(layer);
  }
  run('magick', [...order, '-background', 'none', '-flatten', 'stacked.png']);
  for (const bg of ['#ffffff', '#172238']) {
    const files = ['mergedimage', 'stacked'].map((name) => {
      const file = name + '-' + bg.slice(1) + '.png';
      run('magick', [name + '.png', '-background', bg, '-alpha', 'remove', '-alpha', 'off', file]);
      return file;
    });
    const error = run('magick', ['compare', '-metric', 'RMSE', ...files, 'null:'], [0, 1]);
    console.log(id, bg, error);
    assert.ok(Number(error.match(/\(([0-9.e-]+)\)/)?.[1]) < 0.004);
  }
}
