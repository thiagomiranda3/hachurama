// Fixed windows are lab annotations. The application never imports this module.
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { featureWindows, anchor } from './anchors.mjs';

const windows = {
  ...featureWindows,
  blush: [
    [175, 150, 45, 34],
    [243, 126, 42, 34],
    [220, 192, 64, 51],
  ],
  copper: [
    [140, 199, 52, 48],
    [237, 200, 54, 43],
    [179, 309, 86, 46],
  ],
};
const Y = (p, k) => 0.31 * p[k] + 0.58 * p[k + 1] + 0.11 * p[k + 2];
const digits = (x) => Math.round(x * 1e4) / 1e4;
function pixels(image, w, h, box) {
  const ctx = createCanvas(w, h).getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  if (box) ctx.drawImage(image, ...box, 0, 0, w, h);
  else {
    assert.deepEqual([image.width, image.height], [w, h]);
    ctx.drawImage(image, 0, 0);
  }
  return ctx.getImageData(0, 0, w, h).data;
}

// Hue on two perpendicular axes of the RGB cube. A grey mark has
// no hue and gets no match. Ignore low-chroma samples in the source.
function compare(reference, trial, w, h, [x, y, a, b]) {
  assert.ok(x >= 0 && y >= 0 && x + a <= w && y + b <= h && a * b > 0);
  let color = 0,
    aligned = 0,
    pigment = 0,
    strength = 0,
    total = 0,
    luma = 0,
    lift = 0,
    paper = 0,
    kept = 0;
  for (let j = y; j < y + b; j++)
    for (let i = x; i < x + a; i++) {
      const k = 4 * (j * w + i);
      const L = Y(reference, k),
        T = Y(trial, k);
      lift += T - L;
      luma += Math.abs(T - L);
      if (L > 239) {
        paper++;
        if (T > 229) kept++;
      }
      const u = reference[k] - (reference[k + 1] + reference[k + 2]) * 0.5;
      const v = (reference[k + 1] - reference[k + 2]) * Math.sqrt(0.75);
      const U = trial[k] - (trial[k + 1] + trial[k + 2]) * 0.5;
      const V = (trial[k + 1] - trial[k + 2]) * Math.sqrt(0.75);
      const c = Math.hypot(u, v);
      color += Math.hypot(u - U, v - V);
      if (c < 32) continue;
      const C = Math.hypot(U, V);
      total++;
      pigment += C;
      strength += c;
      if (C >= 8 && u * U + v * V >= c * C * Math.sqrt(0.75)) aligned++;
    }
  return {
    lightnessMAE: digits(luma / (a * b)),
    lightnessBias: digits(lift / (a * b)),
    colorMAE: digits(color / (a * b)),
    saturated: total,
    hueMatch: total ? digits(aligned / total) : null,
    strength: total ? digits(pigment / strength) : null,
    pale: paper,
    paleKept: paper ? digits(kept / paper) : null,
  };
}
function centers(data, boxes, width) {
  const dark = Float32Array.from({ length: data.length / 4 }, (_, k) => 1 - Y(data, k * 4) / 255);
  return boxes.map((box) => anchor(dark, width, box));
}
function movement(before, after) {
  return after.map(([n, x, y], i) => {
    const [m, u, v] = before[i];
    return {
      dx: digits(x - u),
      dy: digits(y - v),
      distance: digits(Math.hypot(x - u, y - v)),
      weightRatio: digits(n / m),
    };
  });
}

const dirs = process.argv.slice(2);
if (!dirs.length) throw Error('Supply one or more colored pencil comparison folders.');
for (const dir of dirs) {
  const run = JSON.parse(await readFile(join(dir, 'manifest.json')));
  assert.equal(run.instrument, 'colored pencil');
  const results = [];
  for (const study of run.studies) {
    const {
      id,
      region,
      crop: [left, top, w, h],
    } = study;
    const detail = [region[0] - left, region[1] - top, ...region.slice(2)];
    const bytes = await readFile(study.file);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), study.digest);
    const photo = pixels(await loadImage(bytes), w, h, study.sourceCrop ?? study.crop);
    const variants = study.results.map((r) => r.variant);
    assert.deepEqual(variants, ['assisted', 'universal', study.subject]);
    const drawings = await Promise.all(
      variants.map(async (variant, i) => {
        assert.deepEqual(study.results[i].frame, study.results[0].frame);
        return pixels(await loadImage(join(dir, id + '-' + variant + '-aligned.png')), w, h);
      }),
    );
    const regions = windows[id];
    const points = regions ? [photo, ...drawings].map((p) => centers(p, regions, w)) : [];
    for (const [i, trial] of drawings.entries()) {
      const full = compare(photo, trial, w, h, [0, 0, w, h]);
      const local = compare(photo, trial, w, h, detail);
      const features = regions
        ? {
            photo: movement(points[0], points[i + 1]),
            assisted: movement(points[1], points[i + 1]),
            universal: movement(points[2], points[i + 1]),
          }
        : undefined;
      results.push({
        id,
        variant: variants[i],
        full,
        detail: local,
        vsAssisted: compare(drawings[0], trial, w, h, detail),
        regions,
        features,
      });
      console.log(
        id,
        variants[i],
        'hue',
        local.hueMatch,
        'strength',
        local.strength,
        'lift',
        local.lightnessBias,
        features
          ? 'eye and mouth drift from photo (px) ' + features.photo.map((p) => p.distance).join(', ')
          : '',
      );
    }
  }
  await writeFile(
    join(dir, 'pencil-review.json'),
    JSON.stringify({ sourceDigest: run.sourceDigest, results }, null, 2) + '\n',
  );
}
