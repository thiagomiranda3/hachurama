// Register every frame to the full study window, including manual focus,
// before measuring a rim or facial landmark. Only the reference sees guides.
import { createCanvas } from '@napi-rs/canvas';
import { execFileSync } from 'node:child_process';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { draw } from '../src/engine/draw.ts';
import { paint, svg } from '../src/engine/render.ts';
import { pencilAnimals } from './fur-color.mjs';

const version = '0cecad7c2218c44cb0b31818053bf23ea319b61e';
export async function compareFur(dir, manifest) {
  if (
    manifest.quality !== 'normal' ||
    manifest.style !== 'realistic' ||
    (manifest.instrument && manifest.instrument !== 'colored pencil') ||
    !process.env.CASES ||
    process.env.BLIND === '1' ||
    process.env.REVIEW === '1' ||
    !process.env.REVIEW_PROOF ||
    process.env.PROOF === '1'
  )
    throw Error('Use normal quality and a previously inspected proof.');
  const variants = {
    Universal: { subject: 'universal' },
    Animal: { subject: 'animal' },
    Coat: { subject: 'animal', coat: true },
  };
  const frame = process.env.FRAME || 'auto';
  if (!['auto', 'center', 'scene'].includes(frame)) throw Error('Unknown frame.');
  const settings = {
    seed: manifest.settings.seed,
    autoFrame: frame === 'auto',
    scene: frame === 'scene',
    instrument: manifest.instrument ?? 'ballpoint',
    style: 'realistic',
    quality: 'normal',
  };
  const folder = dir + '/released';
  await mkdir(folder);
  const archive = folder + '/engine.tar';
  execFileSync('git', ['archive', '--output=' + archive, version, 'src/engine']);
  execFileSync('tar', ['-xf', archive, '-C', folder]);
  await unlink(archive);
  const snapshot = async (name) => import(pathToFileURL(folder + '/src/engine/' + name + '.ts'));
  const old = (await snapshot('draw')).draw,
    original = (await snapshot('render')).paint;
  manifest.fur = { version, frame, settings, variants };
  const names = process.env.TRIALS?.split(',') ?? Object.keys(variants).flatMap((k) => ['old' + k, k]);
  assert.ok(names.length && names.every((k) => Object.hasOwn(variants, k.replace(/^old/, ''))));
  return async (study, row, pixels, proof, guide) => {
    assert.ok(
      row.proofDigest &&
        pencilAnimals.some((entry) => entry.id === study.id && entry.digest === study.digest) &&
        study.split !== 'blind',
    );
    const {
      id,
      crop: [, , w, h],
    } = study;
    const recorded = async (label, image, meta) => {
      const file = id + '-' + label + '.png';
      const bytes = image.toBuffer('image/png');
      await writeFile(dir + '/' + file, bytes);
      const data = summary(image, study, w, h);
      row.results.push({
        label,
        file,
        ...meta,
        pngBytes: bytes.length,
        processHighWaterKiB: process.resourceUsage().maxRSS,
        sha256: createHash('sha256').update(bytes).digest('hex'),
        ...data,
      });
      console.log(
        id,
        label,
        meta.frame || 'manual guide',
        meta.count ?? '-',
        data.rim.mean,
        data.tail.mean,
        data.centers.eye?.map(round),
      );
    };
    await recorded('proof', proof, { count: guide.count });
    for (const label of names) {
      const prior = label.startsWith('old');
      const options = { ...settings, ...variants[label.replace(/^old/, '')] };
      const start = performance.now();
      const sketch = (prior ? old : draw)(pixels, w, h, options);
      const drawn = performance.now();
      const page = createCanvas(1, 1);
      (prior ? original : paint)(page, sketch, 2400);
      const painted = performance.now();
      const measure = process.env.MEASURE_SVG === '1';
      const svgBytes = measure
        ? Buffer.byteLength((prior ? (await snapshot('render')).svg : svg)(sketch))
        : undefined;
      const svgMs = measure ? round(performance.now() - painted) : undefined;
      const aligned = createCanvas(proof.width, proof.height),
        ctx = aligned.getContext('2d');
      const [x, y, right, bottom] = sketch.box;
      const z = 2400 / 1480,
        p = 52 * z,
        f = (1376 * z) / Math.max(w, h);
      const a = (w * f * (right - x)) / (sketch.w - 2 * sketch.margin),
        b = (h * f * (bottom - y)) / (sketch.h - 2 * sketch.margin);
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, aligned.width, aligned.height);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(
        page,
        p + x * w * f - sketch.margin * a,
        p + y * h * f - sketch.margin * b,
        sketch.w * a,
        sketch.h * b,
      );
      await recorded(label, aligned, {
        box: sketch.box,
        frame: sketch.isolated ? (sketch.margin === 72 ? 'bust' : 'isolated') : 'scene',
        count: sketch.count,
        layers: sketch.layers,
        drawMs: round(drawn - start),
        paintMs: round(painted - drawn),
        svgBytes,
        svgMs,
        options,
      });
    }
  };
}

const round = (n) => Math.round(n * 10000) / 10000;
function summary(page, study, w, h) {
  const img = createCanvas(w, h),
    ctx = img.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  const p = (2400 * 52) / 1480,
    f = (2400 * 1376) / 1480 / Math.max(w, h);
  ctx.drawImage(page, p, p, f * w, f * h, 0, 0, w, h);
  const rgb = ctx.getImageData(0, 0, w, h).data;
  const ink = Float32Array.from(
    { length: w * h },
    (_, i) => 1 - (0.31 * rgb[4 * i] + 0.58 * rgb[4 * i + 1] + 0.11 * rgb[4 * i + 2]) / 255,
  );
  const zones = { rim: [], interior: [], tail: [], exterior: [] };
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const v = study.pressure(x, y);
      const k = y > 0.75 * h ? 'tail' : v <= 0.005 ? 'exterior' : v < 0.8 ? 'rim' : 'interior';
      zones[k].push(x + w * y);
    }
  const stats = (indices) => {
    let sum = 0,
      peak = 0,
      sq = 0,
      chroma = 0;
    for (const i of indices) {
      sum += ink[i];
      sq += ink[i] ** 2;
      peak += Math.hypot(ink[i + 1] - ink[i - 1], ink[i + w] - ink[i - w]);
      chroma += Math.hypot(rgb[i * 4] - rgb[i * 4 + 1], rgb[i * 4 + 2] - rgb[i * 4 + 1]);
    }
    const n = indices.length || 1;
    return {
      mean: round(sum / n),
      spread: round(Math.sqrt(Math.max(0, sq / n - (sum / n) ** 2))),
      contrast: round(peak / n),
      chroma: round(chroma / n),
    };
  };
  const centers = {},
    windows = {};
  for (const [label, [x, y, a, b]] of Object.entries(study.windows)) {
    assert.ok(x >= 1 && y >= 1 && x + a < w && y + b < h);
    let mass = 0,
      mx = 0,
      my = 0;
    const indices = [];
    for (let v = y; v < y + b; v++)
      for (let u = x; u < x + a; u++) {
        const k = u + v * w,
          m = ink[k] ** 2;
        indices.push(k);
        mass += m;
        mx += u * m;
        my += v * m;
      }
    centers[label] = mass > 1e-6 ? [mx / mass, my / mass] : null;
    windows[label] = stats(indices);
  }
  return {
    ...Object.fromEntries(Object.entries(zones).map(([k, a]) => [k, stats(a)])),
    centers,
    windows,
  };
}
