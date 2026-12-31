import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { inkSet, sectionsFor, specimen } from '../lab/ink-proof.mjs';
import { marks } from '../lab/mark-sources.mjs';
import { paint, svg } from '../src/engine/render.ts';
import { inkResponse, nibBuffer, nibPath, tooth, toothBuffer } from '../src/engine/nib.ts';
import { sequence } from '../src/engine/timeline.ts';

test('the instrument catalog only contains pinned public-domain references', () => {
  const media = new Set();
  for (const study of marks) {
    assert.match(study.license, /^(CC0|Public domain)/);
    assert.match(study.digest, /^[a-f0-9]{64}$/);
    assert.match(study.source, /^https:\/\//);
    assert.match(study.file, /^\.local\/[^/]+$/);
    for (const name of Object.keys(study.samples)) media.add(name);
  }
  assert.equal(media.size, 7);
});

test('the single-sheet comparison retains width order, scale and depth differences', () => {
  const samples = ['fountain', 'gel', 'graphite'].map(
    (nib) => sectionsFor(nib, nib === 'gel' ? 'blue' : 'black').stats,
  );
  const widths = [13.028, 10.304, 9.763];
  for (const [i, sample] of samples.entries()) {
    assert.ok(Math.abs(sample.widths[1] / widths[i] - 1) < 0.06);
    assert.ok(sample.coverage > 0.95);
    const observed = [0.0097, 0.0206, 0.0298];
    assert.ok(Math.abs(sample.interiorVariation / observed[i] - 1) < 0.28);
    if (i) assert.ok(sample.depths[1] < samples[i - 1].depths[1]);
  }
  assert.ok(samples[2].widths[2] - samples[2].widths[0] > samples[1].widths[2] - samples[1].widths[0]);
});

test('natural contact preserves centerlines, white marks and boundaries between replay frames', async () => {
  const baseline = specimen('ballpoint');
  for (const [name, color] of inkSet) {
    const art = specimen(name);
    assert.deepEqual(art.points, specimen(name).points);
    for (let i = 0; i < 44; i++)
      if (i >= 33 || i % 11 < 8) assert.equal(art.points[i], baseline.points[i]);
    const buffer = nibBuffer().fill(NaN),
      n = nibPath(art.points, 0, name, buffer);
    assert.ok(buffer.subarray(0, 10 + n * 12).every(Number.isFinite));
    assert.deepEqual(buffer.slice(0, 2), buffer.slice(8 + n * 12, 10 + n * 12));
    const all = createCanvas(1, 1),
      replay = createCanvas(1, 1);
    paint(all, art, 260, color);
    for (let i = 0; i < art.count; i++) paint(replay, art, 260, color, i, i + 1);
    assert.deepEqual(all.data(), replay.data());
    const sequenceData = JSON.parse(await sequence(art, color).text());
    assert.equal(sequenceData.nib, name);
    assert.deepEqual(
      sequenceData.strokes.flatMap((r) => r.slice(2)),
      [...art.points],
    );
  }
});

test('SVG and canvas agree on caps, taper and paper voids', async () => {
  for (const [name, color] of inkSet) {
    const art = specimen(name);
    const source = svg(art, color, true);
    assert.equal(source.split('<defs>')[0].match(/<path /g).length, art.count);
    assert.equal(source.match(/<pattern /g).length, 2);
    assert.equal(source.match(/Q/g).length, 6);
    assert.doesNotMatch(source, /undefined|NaN|Infinity|<image/);
    const image = await loadImage(
      Buffer.from(source.replace('width="26" height="26"', 'width="260" height="260"')),
    );
    const canvas = createCanvas(1, 1),
      vector = createCanvas(260, 260);
    paint(canvas, art, 260, color);
    vector.getContext('2d').drawImage(image, 0, 0);
    const a = canvas.data(),
      b = vector.data();
    let diff = 0,
      total = 0;
    for (let i = 0; i < a.length; i += 4) {
      diff += Math.abs(a[i] - b[i]);
      total += 255 - a[i];
    }
    assert.ok(total > 1000 && diff / total < 0.035, name + ' ' + diff / total);
  }
});

test('long graphite marks stay within bounded geometry and texture buffers', () => {
  const path = nibBuffer().fill(NaN),
    flecks = toothBuffer().fill(NaN);
  const parts = nibPath(new Float32Array([0, 0, 200, 0, 300, 0, 500, 0, 1, 1, 0]), 0, 'graphite', path);
  assert.equal(parts, 12);
  assert.equal(tooth(path, parts, flecks), 16);
  assert.ok(path.every(Number.isFinite));
  assert.ok(
    flecks.every(
      (val, i) => Number.isFinite(val) && (i % 2 ? Math.abs(val) < 1 : val > 0 && val < 500),
    ),
  );
});
