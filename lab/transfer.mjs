import { createCanvas, loadImage } from '@napi-rs/canvas';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { sheets } from './scan-sources.mjs';
import { measure, applyGesture } from '../src/engine/gesture.ts';
import { encodePen, decodePen } from '../src/engine/pen-file.ts';
import { paint } from '../src/engine/render.ts';
import { draw } from '../src/engine/draw.ts';
import { metrics } from './metrics.mjs';
import { anchor, darkness, portraitWindows, smileWindows } from './anchors.mjs';

const dir = process.argv[2];
if (!dir) throw Error('Pass a completed lab comparison directory.');
const { studies, settings, quality, style, adaptive, coat, geometry } = JSON.parse(
  await readFile(join(dir, 'manifest.json')),
);
assert.equal(quality, 'normal');
assert.equal(settings.scene, true);
assert.equal(style ?? 'realistic', 'realistic');
assert.ok(!adaptive && !coat && !geometry);
assert.ok(studies.length);
const calibrated = ['fountain', 'gel', 'graphite'].find((name) => name === process.argv[3]);
const out = join(dir, (calibrated ? calibrated + '-' : 'profile-') + Date.now());
await mkdir(out);
console.log(out);
function crop(img, [x, y, w, h], W = w, H = h) {
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, x, y, w, h, 0, 0, W, H);
  return canvas;
}
const pixels = (c) => c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
async function source(row) {
  const bytes = await readFile(row.file);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), row.digest);
  return loadImage(bytes);
}
function analyze(img) {
  const { width: w, height: h } = img;
  const scale = Math.min(1, 1400 / Math.max(w, h));
  const canvas = crop(img, [0, 0, w, h], Math.round(w * scale), Math.round(h * scale));
  return measure(pixels(canvas), canvas.width, canvas.height, true);
}

// Lock the profile before loading the comparison pages. Compare only the
// tool-related percentile summaries across unrelated subjects.
const development = sheets.filter((s) => s.role === 'development');
assert.equal(development.length, 1);
const input = calibrated
  ? decodePen(await readFile('reports/contact/' + calibrated + '.json', 'utf8')).gesture
  : analyze(await source(development[0]));
const pen = decodePen(encodePen(input)).gesture;
const reserved = [];
if (!calibrated)
  for (const ref of sheets.filter((s) => s.role === 'holdout')) {
    assert.notEqual(ref.digest, development[0].digest);
    reserved.push({ id: ref.id, stats: analyze(await source(ref)).stats });
  }
const difference = (a, b) =>
  ['width', 'darkness'].map((name) =>
    a[name].reduce((sum, x, i) => sum + Math.abs(x - b[name][i]) / 3, 0),
  );
const field = (c) => {
  const rgba = pixels(c);
  return Float32Array.from(
    { length: rgba.length / 4 },
    (_, i) => 1 - (0.34 * rgba[i * 4] + 0.57 * rgba[i * 4 + 1] + 0.09 * rgba[i * 4 + 2]) / 255,
  );
};
const cases = [];
const windows = { ...portraitWindows, brim: smileWindows };
function motion(before, after, w, boxes) {
  return boxes?.map((box) => {
    const [m, x, y] = anchor(before, w, box),
      [v, a, b] = anchor(after, w, box);
    return { motion: Math.hypot(x - a, y - b), mass: v / m };
  });
}
for (const study of studies) {
  if (study.split === 'blind') throw Error('Keep blind controls out of profile comparisons.');
  const {
    id,
    crop: [, , w, h],
    results,
  } = study;
  const photo = crop(await source(study), study.sourceCrop ?? study.crop, w, h);
  const art = draw(pixels(photo), w, h, { ...settings, quality, subject: 'universal' });
  const reference = await loadImage(join(dir, id + '-assisted-aligned.png'));
  const target = field(crop(reference, [0, 0, w, h]));
  const panel = createCanvas(1520, Math.round((380 * h) / w) + 35),
    ctx = panel.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, panel.width, panel.height);
  ctx.fillStyle = '#16265a';
  ctx.font = 'bold 17px sans-serif';
  ctx.fillText('Assisted', 8, 23);
  ctx.drawImage(reference, 0, 35, 380, panel.height - 35);
  const variants = [];
  let spared = 0,
    changed = 0;
  let control;
  for (const [index, amount] of [0, 50, 100].entries()) {
    const styled = applyGesture(art, pen, amount);
    assert.equal(styled.count, art.count);
    for (let i = 0; i < art.points.length; i++) {
      if (i % 11 === 8 || i % 11 === 9) continue;
      if (styled.points[i] !== art.points[i]) throw Error('Stroke geometry or layer changed.');
    }
    if (calibrated && amount === 100)
      for (let j = 0; j < art.points.length; j += 11) {
        const p = art.points;
        const different = p[j + 8] !== styled.points[j + 8] || p[j + 9] !== styled.points[j + 9];
        const delicate =
          p[j + 8] <= 0.78 ||
          p[j + 9] <= 0.18 ||
          p[j + 10] === 3 ||
          Math.hypot(p[j + 6] - p[j], p[j + 7] - p[j + 1]) <= 2.5;
        if (delicate) {
          spared++;
          assert.ok(!different, 'Delicate mark changed in ' + id);
        }
        if (different) changed++;
      }
    const canvas = createCanvas(1, 1);
    paint(canvas, styled, 2100);
    if (!amount) {
      const original = await readFile(join(dir, id + '-universal.png'));
      assert.ok(canvas.toBuffer('image/png').equals(original), 'Control changed for ' + id);
    }
    const aligned = crop(canvas, results[1].frame, w, h);
    const values = field(aligned);
    const stats = calibrated ? undefined : analyze(canvas).stats;
    const errors = reserved.map((x) => difference(stats, x.stats));
    const distance = !errors.length
      ? []
      : errors[0].map((_, i) => errors.reduce((s, p) => s + p[i] / errors.length, 0));
    const comp = metrics(target, values, w, h);
    const ink = darkness(aligned);
    control ??= ink;
    const shifts = motion(control, ink, w, windows[id]);
    variants.push({
      amount,
      stats,
      errors,
      distance,
      ink: comp.ink,
      mae: comp.mae,
      msSSIM: comp.msSSIM,
      shifts,
    });
    const x = 380 * (index + 1);
    ctx.fillText(amount ? amount + '% influence' : 'Universal', x + 8, 23);
    ctx.drawImage(aligned, x, 35, 380, panel.height - 35);
    await writeFile(join(out, id + '-' + amount + '.png'), canvas.toBuffer('image/png'));
  }
  await writeFile(join(out, id + '-profile.png'), panel.toBuffer('image/png'));
  let protectedPen;
  if (study.subject === 'Person') {
    const portrait = draw(pixels(photo), w, h, {
      ...settings,
      quality,
      subject: 'person',
      expression: true,
    });
    const styled = applyGesture(portrait, pen);
    const a = createCanvas(1, 1),
      b = createCanvas(1, 1);
    paint(a, portrait, 2100);
    paint(b, styled, 2100);
    if (!portrait.protectedFace) {
      assert.equal(styled, portrait);
      assert.ok(
        b.toBuffer('image/png').equals(await readFile(join(dir, id + '-universal.png'))),
        id + ' changed on abstention',
      );
    } else {
      assert.notDeepEqual(portrait.points, styled.points);
    }
    const original = crop(a, results[1].frame, w, h);
    const proposal = crop(b, results[1].frame, w, h);
    const changes = motion(darkness(original), darkness(proposal), w, windows[id]);
    if (changes)
      for (const delta of changes) {
        assert.ok(
          delta.motion < 0.5 && Math.abs(delta.mass - 1) < 0.05,
          id + ' changed too much at ' + JSON.stringify(delta),
        );
      }
    const comparison = createCanvas(3 * w, h);
    for (const [i, source] of [
      original,
      crop(await loadImage(join(out, id + '-100.png')), results[1].frame, w, h),
      proposal,
    ].entries())
      comparison.getContext('2d').drawImage(source, i * w, 0);
    await writeFile(join(out, id + '-guard.png'), comparison.toBuffer('image/png'));
    protectedPen = { applied: !!portrait.protectedFace, changes };
    console.log(id, 'preserve', JSON.stringify(protectedPen));
  }
  cases.push({
    id,
    count: art.count,
    variants,
    protectedPen,
    ...(calibrated ? { spared, changed } : {}),
  });
  console.log(
    id,
    variants.map((v) => [...v.distance, v.ink, v.mae].map((x) => x.toFixed(3)).join('/')).join(' '),
  );
}
await writeFile(join(out, 'transfer.json'), JSON.stringify({ input, reserved, cases }, null, 2) + '\n');
