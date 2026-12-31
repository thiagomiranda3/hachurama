import { plates } from './pencil-plans.mjs';
import { budgeted } from './budgeted-pencils.mjs';
import { tintStudy } from './leaf-pencils.mjs';
// Shared controls for experiments that change how a drawing is planned.
import assert from 'node:assert/strict';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir, readdir, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { assist, cases } from './cases.mjs';

export const original = '0cecad7c2218c44cb0b31818053bf23ea319b61e';
export const digest = (data) => createHash('sha256').update(data).digest('hex');
export const settings = {
  subject: 'universal',
  quality: 'normal',
  style: 'realistic',
  instrument:
    process.env.PENCILS === '1'
      ? 'colored pencil'
      : process.env.GRAPHITE === '1'
        ? 'graphite'
        : 'ballpoint',
  ...(process.env.GRAPHITE === '1' && process.env.PENCILS !== '1' ? { natural: true } : {}),
  scene: true,
  seed: 928371,
};
export async function workspace(label, roster = cases) {
  if (!/^[A-Za-z0-9-]+$/.test(label ?? '')) throw Error('Supply a new experiment label.');
  const records = (process.env.CASES ?? '').split(',').map((id) => roster.find((s) => s.id === id));
  assert.ok(records.length > 0 && new Set(records).size === records.length);
  for (const s of records)
    assert.ok(
      s && s.split !== 'blind' && s.guides.length && s.windows,
      'Name registered, non-blind studies with local windows.',
    );
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
  const hash = git('rev-parse', '--short', 'HEAD');
  const dir = 'reports/' + hash + '-' + label + '-' + Date.now();
  await mkdir(dir, { recursive: true });
  const code = createHash('sha256');
  for (const directory of ['lab', 'src/engine']) {
    for (const file of (await readdir(directory)).filter((t) => /\.(ts|mjs)$/.test(t)).sort()) {
      const path = directory + '/' + file;
      code
        .update(path + '\0')
        .update(await readFile(path))
        .update('\0');
    }
  }
  const manifest = { hash, label, original, sourceDigest: code.digest('hex'), settings, studies: [] };
  const finish = async (name = 'manifest') => {
    await writeFile(dir + '/' + name + '.json', JSON.stringify(manifest, null, 2) + '\n');
    console.log(dir);
  };
  return { dir, records, manifest, finish };
}
export async function snapshot(dir, version = original) {
  assert.ok(/^[a-f\d]{40}$/.test(version));
  const folder = dir + '/' + version;
  await mkdir(folder);
  const file = folder + '/engine.tar';
  const root = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
  execFileSync('git', ['-C', root, 'archive', '--output=' + resolve(file), version, 'src/engine']);
  execFileSync('tar', ['-xf', file, '-C', folder]);
  await unlink(file);
  const unit = (name) => import(pathToFileURL(folder + '/src/engine/' + name + '.ts'));
  return { ...(await unit('draw')), ...(await unit('render')) };
}
export async function inputFor(study) {
  const bytes = await readFile(study.file);
  assert.equal(digest(bytes), study.digest, 'Unexpected reference.');
  const [, , w, h] = study.crop;
  const ctx = createCanvas(w, h).getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(await loadImage(bytes), ...(study.sourceCrop ?? study.crop), 0, 0, w, h);
  return { w, h, pixels: ctx.getImageData(0, 0, w, h).data, photo: ctx.canvas };
}
export function raster(art, paint, side = 2400) {
  const image = createCanvas(1, 1);
  paint(image, art, side, art.nib === 'graphite' ? 'black' : 'blue');
  return image;
}
// Exchange a mark for every guide. Remove the quietest original passes
// after pressure editing, retaining the original order of surviving marks.
export function directed(study, base, pixels, draw) {
  if (settings.instrument === 'colored pencil' && plates[study.id])
    return budgeted(study, base, pixels, settings, draw);
  const artwork = assist(study, base);
  assert.ok(artwork.points.every(Number.isFinite));
  const p = artwork.points;
  const scores = new Float32Array(base.count);
  for (let i = 0, j = 0; i < scores.length; i++, j += 11) {
    scores[i] =
      p[j + 10] === 3
        ? 1e6
        : p[j + 8] * p[j + 9] * Math.max(1, Math.hypot(p[j + 6] - p[j], p[j + 7] - p[j + 1]));
  }
  const n = artwork.count - base.count;
  assert.ok(n > 0 && n < base.count / 3);
  const ranked = Uint32Array.from(scores, (_, i) => i);
  ranked.sort((i, j) => scores[i] - scores[j] || i - j);
  const skip = new Uint8Array(base.count);
  for (let i = 0; i < n; i++) skip[ranked[i]] = 1;
  const layers = [];
  let start = 0,
    end = 0;
  for (const layer of base.layers) {
    for (let i = start; i < layer.end; i++) {
      if (skip[i]) continue;
      if (end !== i) p.copyWithin(end * 11, i * 11, i * 11 + 11);
      end++;
    }
    layers.push({ ...layer, end });
    start = layer.end;
  }
  assert.equal(end + n, base.count);
  p.copyWithin(end * 11, base.count * 11);
  layers.push({ name: 'Guide', end: base.count });
  const next = {
    ...artwork,
    points: p.slice(0, base.count * 11),
    count: base.count,
    layers,
    toneMix: undefined,
    tipPressure: undefined,
  };
  return settings.instrument === 'colored pencil' ? tintStudy(study, next, pixels) : next;
}
export async function verifyPage(folder, study, bytes) {
  const manifest = JSON.parse(await readFile(folder + '/proof.json', 'utf8'));
  assert.equal(manifest.original, original);
  assert.deepEqual(manifest.settings, settings);
  const ref = manifest.studies.find((s) => s.id === study.id);
  assert.equal(ref.digest, study.digest);
  assert.deepEqual(ref.windows, study.windows);
  const observed = await readFile(folder + '/' + study.id + '-proof.png');
  assert.equal(digest(observed), ref.proofDigest);
  assert.ok(observed.equals(bytes), 'The directed page changed. Inspect a new proof first.');
  return ref;
}
