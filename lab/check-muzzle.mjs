// Compare registered ink, not just the fraction of foreground pixels. A
// small loss at the tip of a nose can disappear in an otherwise high mean.
import assert from 'node:assert/strict';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { cases } from './cases.mjs';
import { density, identical, matchFolders } from './match.mjs';

const [source, ...trials] = process.argv.slice(2);
if (!source || !trials.length)
  throw Error('Supply the unmodified Animal folder and one or more quiet versions.');
const format = (v) => (v == null ? '—' : (v * 100).toFixed(1));

const plates = process.env.PLATES?.split(',') ?? [];
const previous = new Map();
for (const trial of trials) {
  const [base, version] = await matchFolders([source, trial], ['quiet']);
  assert.equal(base.quiet, 0);
  assert.ok(version.quiet > 0 && version.quiet <= 1);
  const rows = [];
  for (const study of version.studies) {
    const { id, digest, crop, results, split } = study;
    if (split === 'blind') continue;
    const ref = cases.find((s) => s.id === id);
    assert.equal(ref.digest, digest);
    assert.equal(ref.subject, 'Animal');
    const [x0, y0, w, h] = crop;
    if (plates.includes(id)) {
      const key = id + '-' + version.quiet;
      if (previous.has(key)) {
        const { directory, record } = previous.get(key);
        await plate(ref, trial, directory, results, record);
      }
      previous.set(key, { directory: trial, record: results[2] });
    }
    const [a, b] = await Promise.all([source, trial].map((dir) => density(dir, id, 'Animal')));
    assert.equal(a.length, w * h);
    assert.equal(b.length, a.length);
    const coverage = results[2].foreground ?? null;
    if (!coverage) await identical([source, trial], id, 'Animal');
    const sum = () => ({ full: 0, after: 0, samples: 0 });
    const inside = sum(),
      outside = sum();
    const windows = Object.entries(ref.parts ?? {}).map(([key, [X, Y, rx, ry]]) => ({
      key,
      X,
      Y,
      rx,
      ry,
      s: sum(),
    }));
    function add(region, i) {
      region.full += a[i];
      region.after += b[i];
      region.samples++;
    }
    for (let i = 0; i < a.length; i++) {
      const x = x0 + (i % w),
        y = y0 + Math.floor(i / w);
      const p = ref.paper?.(x, y);
      if (p >= 0.975) add(inside, i);
      else if (p <= 0.025) add(outside, i);
      for (const { X, Y, rx, ry, s } of windows)
        if (((x - X) / rx) ** 2 + ((y - Y) / ry) ** 2 <= 1) add(s, i);
    }
    const fraction = (s) => (s.samples > 0 && s.full > 0.001 ? s.after / s.full : null);
    for (const r of windows) assert.ok(r.s.samples > 0, id + ' ' + r.key);
    const landmarks = Object.fromEntries(windows.map((r) => [r.key, fraction(r.s)]));
    const retained = fraction(inside),
      spill = fraction(outside);
    const row = {
      id,
      split,
      amount: version.quiet,
      coverage,
      retained,
      spill,
      landmarks,
      measurements: { inside, outside, windows },
      mae: results[2].score.mae,
      detail: results[2].detail.mae,
    };
    rows.push(row);
    console.log(
      id,
      coverage ? 'kept ' + format(retained) + ' / background ' + format(spill) : 'unchanged',
      ...Object.entries(landmarks).map(([k, v]) => k + ' ' + format(v)),
    );
  }
  const landmarks = rows.flatMap((row) => Object.values(row.landmarks)).filter((n) => n != null);
  console.log(
    'Summary',
    rows.length,
    'studies,',
    rows.filter((row) => !row.coverage).length,
    'unchanged,',
    landmarks.filter((n) => n < 0.5).length,
    'of',
    landmarks.length,
    'windows below half ink.',
  );
  await writeFile(join(trial, 'muzzle.json'), JSON.stringify(rows, null, 2) + '\n');
}

// Optional paired contact strips use the actual subpixel paper transforms.
// No labels, copies of the original files or source metadata in the image.
async function plate(study, trial, other, results, before) {
  const {
    id,
    file,
    digest,
    crop: [x, y, w, h],
  } = study;
  const bytes = await readFile(file);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), digest);
  const scale = 590 / Math.max(w, h);
  const W = Math.round(w * scale),
    H = Math.round(h * scale),
    gap = 10;
  const canvas = createCanvas(5 * W + 4 * gap, H),
    ctx = canvas.getContext('2d');
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, canvas.width, H);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(await loadImage(bytes), ...(study.sourceCrop ?? [x, y, w, h]), 0, 0, W, H);
  const order = [
    [trial, results[0]],
    [trial, results[1]],
    [other, before],
    [trial, results[2]],
  ];
  for (const [index, [folder, result]] of order.entries()) {
    const img = await loadImage(join(folder, id + '-' + result.variant + '.png'));
    ctx.drawImage(img, ...result.frame, (index + 1) * (W + gap), 0, W, H);
  }
  await writeFile(join(trial, id + '-comparison.webp'), canvas.toBuffer('image/webp', 93));
}
