import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';

export async function matchFolders(dirs, changed = []) {
  if (dirs.length !== 2) throw Error('Supply the original and candidate lab folders.');
  const [base, proposal] = await Promise.all(
    dirs.map(async (d) => JSON.parse(await readFile(join(d, 'manifest.json')))),
  );
  for (const key of [
    'settings',
    'compareAs',
    'baseline',
    'quality',
    'instrument',
    'expression',
    'lightTones',
    'coat',
    'style',
    'adaptive',
    'surfaceLines',
    'geometry',
    'fibers',
    'quiet',
    'pattern',
    'fringe',
    'coast',
    'breakers',
    'contours',
    'crossing',
    'guidance',
    'balance',
  ]) {
    if (!changed.includes(key)) assert.deepEqual(proposal[key], base[key], key);
  }
  const before = base.studies;
  assert.deepEqual(
    before.map((s) => s.id),
    proposal.studies.map((s) => s.id),
  );
  for (const [index, b] of proposal.studies.entries()) {
    const a = before[index];
    for (const key of [
      'digest',
      'crop',
      'sourceCrop',
      'region',
      'split',
      'group',
      'subject',
      'registeredSubject',
    ])
      assert.deepEqual(b[key], a[key], key);
    assert.deepEqual(a.results[2].frame, b.results[2].frame);
    assert.equal(a.results[2].variant, b.results[2].variant);
    for (const kind of ['assisted', 'universal']) await identical(dirs, b.id, kind);
  }
  return [base, proposal];
}

export async function identical(dirs, id, kind) {
  const bytes = await Promise.all(dirs.map((d) => readFile(join(d, id + '-' + kind + '.png'))));
  assert.ok(bytes[0].equals(bytes[1]), id + ' ' + kind + ' changed');
}

export async function density(dir, id, variant) {
  const img = await loadImage(join(dir, id + '-' + variant + '-aligned.png'));
  const ctx = createCanvas(img.width, img.height).getContext('2d');
  ctx.drawImage(img, 0, 0);
  const p = ctx.getImageData(0, 0, img.width, img.height).data;
  return Float32Array.from(
    { length: p.length / 4 },
    (_, i) => 1 - (0.34 * p[4 * i] + 0.57 * p[4 * i + 1] + 0.09 * p[4 * i + 2]) / 255,
  );
}
