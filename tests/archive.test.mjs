import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Archive } from '../src/engine/archive.ts';
import { contents } from '../scripts/read-archive.mjs';

test('archive headers use stored UTF-8 entries and reproducible dates and checksums', async () => {
  const a = new Archive();
  for (const bad of [
    '../a',
    '..',
    '/etc',
    '.',
    'a/../b',
    'bad<>',
    'dir//file',
    'a'.repeat(256),
    'a/ /x',
  ])
    await assert.rejects(a.add(bad, 'text'));
  await a.add('mimetype', 'image/openraster');
  await a.add('data/layer1.png', new Blob([new Uint8Array(150000).map((_, i) => i % 235)]));
  await a.add('README.txt', 'Ink · 3');
  await assert.rejects(a.add('README.txt', 'other'));
  const bytes = Buffer.from(await a.build().arrayBuffer());
  const map = contents(bytes);
  assert.ok(bytes.equals(Buffer.from(await a.build().arrayBuffer())));
  assert.deepEqual([...map.keys()], ['mimetype', 'data/layer1.png', 'README.txt']);
  assert.equal(map.get('README.txt').toString(), 'Ink · 3');
  assert.equal(map.get('data/layer1.png').length, 150000);
  bytes[161] += 1;
  assert.throws(() => contents(bytes));
});
