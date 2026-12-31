import { loadImage, createCanvas } from '@napi-rs/canvas';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fullPage, rectify } from '../src/engine/sheet.ts';
import { normalizePage } from '../src/engine/scan.ts';
import { measureStrength, measure } from '../src/engine/gesture.ts';
import { sheets } from './scan-sources.mjs';

// Known pinhole projection of a sheet in two planes. The inverse below is
// derived from camera coordinates, independent of the studio's page mapper.
export function capture(image, fold) {
  const w = Math.round(image.width * 1.42),
    h = Math.round(image.height * 1.42);
  const page = createCanvas(w, h),
    ctx = page.getContext('2d');
  const pixels = ctx.createImageData(w, h);
  const vertical = fold === 'vertical',
    f = vertical ? 0.41 : 0.56;
  const amount = fold === 'flat' ? 0 : 0.29;
  const projection = (u, v) => {
    const z = 1 + 0.17 * u + 0.12 * v + amount * Math.abs((vertical ? u : v) - f);
    return [(0.11 + 0.9 * u + 0.08 * v) / z, (0.15 + 0.07 * u + 0.84 * v) / z];
  };
  const sheet = {
    corners: fullPage().corners.map(([u, v]) => projection(u, v)),
    fold,
    crease: vertical ? [projection(f, 0), projection(f, 1)] : [projection(0, f), projection(1, f)],
    fraction: f,
    aspect: image.width / image.height,
  };
  let rng = 319;
  const random = () => (rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0) / 4294967296;
  const src = image.data;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const X = (x + 0.5) / w,
        Y = (y + 0.5) / h;
      const i = (y * w + x) * 4;
      const desk = 69 + 12 * Math.sin(y / 133 + 0.06 * x);
      pixels.data.set([desk + 28, desk, desk - 6, 255], i);
      for (const sign of [-1, 1]) {
        const z0 = 1 - sign * amount * f,
          zx = 0.17 + (vertical ? sign * amount : 0),
          zy = 0.12 + (vertical ? 0 : sign * amount);
        const a = 0.9 - X * zx,
          b = 0.08 - X * zy,
          c = 0.07 - Y * zx,
          d = 0.84 - Y * zy;
        const r = X * z0 - 0.11,
          s = Y * z0 - 0.15;
        const u = (r * d - s * b) / (a * d - b * c),
          v = (a * s - r * c) / (a * d - b * c);
        if (((vertical ? u : v) - f) * sign < 0 || u < 0 || u > 1 || v < 0 || v > 1) continue;
        const sx = Math.max(0, Math.min(image.width - 1.001, u * image.width - 0.5)),
          sy = Math.max(0, Math.min(image.height - 1.001, v * image.height - 0.5));
        const ix = Math.floor(sx),
          iy = Math.floor(sy),
          px = sx - ix,
          py = sy - iy;
        const j = (iy * image.width + ix) * 4,
          k = j + 4 * image.width;
        const shade = (0.71 + 0.2 * u + 0.065 * Math.sin(8 * v)) * (sign > 0 && amount > 0 ? 0.72 : 1);
        const noise = (random() + random() + random() - 1.5) * 4;
        for (let channel = 0; channel < 3; channel++) {
          const m = j + channel,
            n = k + channel;
          const value =
            (1 - py) * (src[m] * (1 - px) + src[m + 4] * px) +
            py * (src[n] * (1 - px) + src[n + 4] * px);
          pixels.data[i + channel] = value * shade * (1 + 0.018 * (1 - channel)) + noise;
        }
        break;
      }
    }
  ctx.putImageData(pixels, 0, 0);
  return { sheet, page, pixels };
}

function proof(strength, w, h) {
  const canvas = createCanvas(w, h),
    ctx = canvas.getContext('2d');
  const data = ctx.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    const k = i * 4,
      v = (1 - strength[i]) * 255;
    data.data[k] = data.data[k + 1] = data.data[k + 2] = v;
    data.data[k + 3] = 255;
  }
  ctx.putImageData(data, 0, 0);
  return canvas;
}

function compare(reference, strength) {
  let full = 0,
    difference = 0,
    inside = 0,
    a = 0,
    b = 0,
    agreement = 0;
  for (let i = 0; i < reference.length; i++) {
    const ink = reference[i] > 0.12,
      found = strength[i] > 0.12;
    a += +ink;
    b += +found;
    agreement += Number(ink && found);
    full += reference[i];
    difference += Math.abs(reference[i] - strength[i]);
    inside += ink ? 0 : strength[i];
  }
  return {
    f1: (2 * agreement) / (a + b),
    recall: agreement / a,
    relativeError: difference / full,
    background: inside / reference.length,
  };
}

export async function trial(study, fold, out) {
  const bytes = await readFile(study.file);
  if (createHash('sha256').update(bytes).digest('hex') !== study.digest) throw Error(study.id);
  const image = await loadImage(bytes);
  const side = 1400;
  const w = Math.round((image.width * side) / Math.max(image.width, image.height)),
    h = Math.round((image.height * side) / Math.max(image.width, image.height));
  const src = createCanvas(w, h),
    ctx = src.getContext('2d');
  ctx.drawImage(image, 0, 0, w, h);
  const source = ctx.getImageData(0, 0, w, h);
  const { page, pixels, sheet } = capture(source, fold);
  const clean = normalizePage(rectify(source.data, w, h, fullPage()).gray, w, h, fullPage()).strength;
  const straight = rectify(pixels.data, pixels.width, pixels.height, sheet);
  const before = straight.gray.map((v) => 1 - v);
  const { strength } = normalizePage(straight.gray, w, h, sheet);
  const stats = {
    original: measureStrength(clean, w, h),
    uncorrected: measure(pixels.data, pixels.width, pixels.height, true),
    corrected: measureStrength(strength, w, h),
  };
  const metrics = { uncorrected: compare(clean, before), corrected: compare(clean, strength) };
  const board = createCanvas(1800, 615),
    view = board.getContext('2d');
  view.fillStyle = '#fff';
  view.fillRect(0, 0, board.width, board.height);
  view.font = 'bold 19px sans-serif';
  view.fillStyle = '#19295f';
  for (const [i, item] of [src, page, proof(before, w, h), proof(strength, w, h)].entries()) {
    view.fillText(
      ['Original', 'Simulated capture', 'Geometry only', 'Geometry and light'][i],
      i * 450 + 25,
      36,
    );
    const s = Math.min(430 / item.width, 550 / item.height);
    view.imageSmoothingQuality = 'high';
    view.drawImage(item, i * 450 + (450 - item.width * s) / 2, 54, item.width * s, item.height * s);
  }
  await writeFile(out + '/' + study.id + '-' + fold + '.png', board.toBuffer('image/png'));
  await writeFile(out + '/' + study.id + '-' + fold + '-input.png', page.toBuffer('image/png'));
  const data = { id: study.id, fold, sheet, stats, metrics };
  await writeFile(out + '/' + study.id + '-' + fold + '.json', JSON.stringify(data, null, 2) + '\n');
  console.log(
    study.id,
    fold,
    'F1 / recall',
    metrics.corrected.f1.toFixed(3),
    metrics.corrected.recall.toFixed(3),
    'relative error',
    metrics.uncorrected.relativeError.toFixed(3),
    metrics.corrected.relativeError.toFixed(3),
    'pen [width, strength]',
    Object.values(stats).map((g) => [g.width.toFixed(3), g.pressure.toFixed(3)]),
  );
  return data;
}

const out = 'reports/scan-' + Date.now();
await mkdir(out, { recursive: true });
console.log(out);
for (const study of sheets) {
  if (study.role !== (process.env.HOLDOUT ? 'holdout' : 'development')) continue;
  for (const fold of ['flat', 'horizontal', 'vertical']) await trial(study, fold, out);
}
