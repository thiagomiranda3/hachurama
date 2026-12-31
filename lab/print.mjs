// Use Poppler to read the finished file through two different rasterizers.
// This local check is intentionally separate from web builds.
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import assert from 'node:assert/strict';
import { draw } from '../src/engine/draw.ts';
import { paint } from '../src/engine/render.ts';
import { colors } from '../src/engine/colors.ts';
import { visibleLayers } from '../src/engine/edits.ts';
import { texture } from '../src/engine/paper.ts';
import { vectorPDF } from '../src/engine/pdf.ts';
import { layout, pointsPerMm, defaultPage } from '../src/engine/page.ts';
import { specimen } from './ink-proof.mjs';

const dir = 'reports/print/';
await mkdir(dir, { recursive: true });
for (const [i, { width, height, diameter, fibers }] of texture().entries()) {
  const canvas = createCanvas(3 * width, 3 * height),
    ctx = canvas.getContext('2d');
  ctx.scale(3, 3);
  ctx.lineCap = 'round';
  ctx.lineWidth = diameter;
  for (let k = 0; k < fibers.length; k += 4) {
    const x = fibers[k],
      y = fibers[k + 1];
    ctx.moveTo(x, y);
    ctx.lineTo(x + fibers[k + 2], y + fibers[k + 3]);
  }
  ctx.stroke();
  let measure = 0;
  const data = canvas.data();
  for (let j = 3; j < data.length; j += 4) measure += data[j];
  assert.ok(Math.abs(measure / (canvas.width * canvas.height * 255) - [0.301, 0.16][i]) < 0.003);
  canvas.width = canvas.height = 1;
}
const im = await loadImage('public/chelsea.png');
const original = createCanvas(im.width, im.height).getContext('2d');
original.drawImage(im, 0, 0);
const pixels = original.getImageData(0, 0, im.width, im.height).data;

function dimensions(pdf, page) {
  const info = execFileSync('pdfinfo', ['-box', pdf], { encoding: 'utf8' });
  assert.match(info, /Pages:\s+1\b/);
  const { x, y, w, h } = page.visible;
  const boxes = {
    MediaBox: [0, 0, page.w, page.h],
    ArtBox: [x, page.h - y - h, x + w, page.h - y],
  };
  for (const [key, rect] of Object.entries(boxes)) {
    const numbers = info
      .split(key + ':')[1]
      .split('\n')[0]
      .trim()
      .split(/\s+/)
      .map(Number);
    rect.forEach((v, i) => assert.ok(Math.abs(v - numbers[i] / pointsPerMm) < 0.005, key));
  }
}
function compare(a, b, page, color, factor) {
  const paper = colors(color).paper;
  const blank = [1, 3, 5].map((i) => parseInt(paper.slice(i, i + 2), 16));
  const { x, y, w, h } = page.visible;
  const rendered = createCanvas(a.width, a.height);
  rendered.getContext('2d').drawImage(b, 0, 0);
  const ref = a.data(),
    sample = rendered.data();
  let mass = 0,
    total = 0,
    loss = 0;
  for (let row = 0; row < a.height; row++) {
    for (let col = 0; col < a.width; col++) {
      const dx = Math.min(col - x * factor, (x + w) * factor - col);
      const dy = Math.min(row - y * factor, (y + h) * factor - row);
      const k = 4 * (row * a.width + col);
      if (Math.min(dx, dy) < -2) {
        assert.ok(
          sample[k] === 255 && sample[k + 1] === 255 && sample[k + 2] === 255,
          'Printed into the margin',
        );
      }
      if (Math.min(dx, dy) < 3) continue;
      for (let c = 0; c < 3; c++) {
        mass += Math.abs(ref[k + c] - blank[c]);
        total += Math.abs(sample[k + c] - blank[c]);
        loss += Math.abs(sample[k + c] - ref[k + c]);
      }
    }
  }
  return { ratio: total / mass, loss: loss / mass };
}

const pair = { ink: '#ffe7b2', paper: '#263247' };
const cream = { ink: '#121b64', paper: '#fff1d4' };
const cases = [
  ['contact', { specimen: true }, pair, { format: 'Square', margin: 0 }],
  ['complete', {}, 'blue', {}],
  ['pencil', { natural: true, instrument: 'graphite' }, cream, {}],
  [
    'trimmed',
    { instrument: 'dry ballpoint' },
    pair,
    { format: 'Letter', fit: 'cover', orientation: 'portrait', position: 82, margin: 12.7 },
  ],
  ['selected', { natural: true, instrument: 'fountain' }, 'sepia', { format: 'A3', margin: 22.5 }],
  ['curve', { style: 'continuous' }, 'black', { format: 'A5', orientation: 'portrait' }],
];
const factor = Number(process.env.PPM || 6);
const readers = ['pdftocairo', ...(process.env.PRINT_MORE ? ['pdftoppm', 'gs'] : [])];
const measured = [];
for (const [tag, options, color, settings] of cases) {
  if (process.env.CASES && !process.env.CASES.split(',').includes(tag)) continue;
  const base = options.specimen
    ? specimen('graphite')
    : draw(pixels, im.width, im.height, { scene: true, quality: 'draft', ...options });
  const art = tag === 'selected' ? visibleLayers(base, ['Shadows']) : base;
  if (tag === 'selected') assert.ok(art.count < base.count);
  const setup = { ...defaultPage, ...settings },
    page = layout(art, setup);
  const path = dir + tag;
  const pdf = await vectorPDF(art, color, setup);
  await writeFile(path + '.pdf', new Uint8Array(await pdf.arrayBuffer()));
  dimensions(path + '.pdf', page);
  const canvas = createCanvas(Math.round(page.w * factor), Math.round(page.h * factor)),
    ctx = canvas.getContext('2d');
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const { x, y, w, h } = page.visible;
  ctx.scale(factor, factor);
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  const ref = createCanvas(1, 1);
  paint(ref, art, Math.round(Math.max(page.drawing.w, page.drawing.h) * factor), color);
  ctx.drawImage(ref, page.drawing.x, page.drawing.y, page.drawing.w, page.drawing.h);
  ref.width = ref.height = 1;
  await writeFile(path + '-source.png', canvas.toBuffer('image/png'));
  const sheet = createCanvas(530 * (1 + readers.length), 510);
  const view = sheet.getContext('2d');
  view.fillStyle = '#f1f1f5';
  view.fillRect(0, 0, sheet.width, sheet.height);
  const show = (src, label, k) => {
    const m = Math.min(504 / src.width, 458 / src.height);
    view.imageSmoothingQuality = 'high';
    view.drawImage(
      src,
      530 * k + (530 - src.width * m) / 2,
      12 + (458 - src.height * m) / 2,
      src.width * m,
      src.height * m,
    );
    view.font = '15px sans-serif';
    view.fillStyle = '#112356';
    view.fillText(label, 530 * k + 14, 495);
  };
  show(canvas, 'Visible drawing', 0);
  for (const [k, reader] of readers.entries()) {
    const name = path + '-' + reader;
    const dpi = String(factor * 25.4);
    if (reader === 'gs') {
      execFileSync('gs', [
        '-dSAFER',
        '-q',
        '-dBATCH',
        '-dNOPAUSE',
        '-sDEVICE=png16m',
        '-r' + dpi,
        '-dGraphicsAlphaBits=4',
        '-sOutputFile=' + name + '.png',
        path + '.pdf',
      ]);
    } else execFileSync(reader, ['-singlefile', '-png', '-r', dpi, path + '.pdf', name]);
    const image = await loadImage(name + '.png');
    const { ratio, loss } = compare(canvas, image, page, color, factor);
    show(image, reader + ' · ' + (ratio * 100).toFixed(1) + '% ink', k + 1);
    measured.push({ tag, reader, dpi, ratio, loss, bytes: pdf.size });
    console.log(tag, reader, ratio.toFixed(4), loss.toFixed(4), pdf.size);
  }
  await writeFile(path + '-compare.png', sheet.toBuffer('image/png'));
}
await writeFile(dir + 'scores-' + factor + '.json', JSON.stringify(measured, null, 2) + '\n');
assert.ok(measured.length, 'Choose a known print case.');
for (const { tag, reader, ratio, loss } of measured) {
  if (factor === 12) {
    const limit = reader === 'pdftocairo' ? 0.035 : 0.13;
    assert.ok(Math.abs(ratio - 1) < limit && loss < 0.25, tag + ' / ' + reader);
  } else if (factor === 6 && reader === 'pdftocairo') {
    assert.ok(Math.abs(ratio - 1) < 0.1 && loss < 0.36, tag);
  }
}
