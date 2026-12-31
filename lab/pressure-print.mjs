// A strip in the top left of a normal-sized drawing. Read back the
// vector PDF with an independent rasterizer. Store lab outputs locally.
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { strict as assert } from 'node:assert';
import { paint, svg } from '../src/engine/render.ts';
import { defaultPage, layout } from '../src/engine/page.ts';
import { vectorPDF } from '../src/engine/pdf.ts';
import { impressSketch } from '../src/engine/pencil-paper.ts';
import { compact } from './registration.mjs';

const { abs, sin, round, max, sqrt } = Math;
const label = process.argv[2];
assert.match(label ?? '', /^[a-zA-Z0-9-]+$/);
const dir = 'reports/' + label;
await mkdir(dir);
const W = 182,
  H = 107,
  dpi = 300;
const pressures = [0.09, 0.24, 0.48];
function sample(nib, mode) {
  const colored = nib === 'colored pencil';
  const p = [],
    layers = [];
  for (let layer = 0; layer < 3; layer++) {
    for (let n = 0; n < 3; n++) {
      const center = 19 + 34 * n;
      for (let i = 0; i < 21; i++) {
        const y = center - 12 + i * 1.16 + knot(i, 0.61) + 0.21 * layer;
        const bend = layer === 0 ? 1.76 : layer === 1 ? -0.94 : 0.39;
        const a = 6 + 0.63 * layer + 1.48 * knot(i, 1.02);
        const pressure = pressures[n] * (1 + 0.19 * knot(i, 0.22));
        p.push(
          a,
          y,
          57,
          y + 3 * bend,
          119,
          y - 2 * bend,
          176 - a,
          y + 0.3,
          (colored ? 1.88 : 1.28) * (1 + 0.18 * knot(i, 0.4)),
          pressure,
          colored ? [4, 6, 8][layer] : 0,
        );
      }
    }
    layers.push({ name: ['Base', 'Color', 'Glaze'][layer], end: p.length / 11 });
  }
  function knot(i, t) {
    return sin(i * 4.277 + t) * 0.82;
  }
  for (let k = 0; k < 3; k++) {
    const y = k * 34 + 19;
    p.push(67, y - 9, 71, y + 3, 78, y + 5, 84, y + 5, 1.94, 0.89, 3);
  }
  layers.push({ name: 'Finish', end: p.length / 11 });
  const art = {
    w: 1480,
    h: 892,
    margin: 0,
    nib,
    points: new Float32Array(p),
    count: p.length / 11,
    layers,
  };
  if (mode !== 'off') impressSketch(art, mode, 707);
  return art;
}
function tone(canvas, k, scale) {
  const g = canvas.getContext('2d');
  const w = round(125 * scale),
    h = round(17 * scale);
  const { data } = g.getImageData(round(24 * scale), round((10 + 34 * k) * scale), w, h);
  let value = 0,
    grain = 0,
    paper = 0,
    white = 0,
    area = 0;
  for (let j = 4 * w + 5; j < data.length - 4 * w - 4; j += 4) {
    const x = (j >> 2) % w;
    if (!x || x === w - 1) continue;
    const d = 255 - data[j];
    const neighbors = (data[j - 4] + data[j + 4] + data[j - 4 * w] + data[j + 4 * w]) * 0.25;
    if (x > 40 * scale && x < 62 * scale) {
      white += Number(d < 20);
      area++;
      continue;
    }
    value += d;
    grain += (data[j] - neighbors) ** 2;
    paper += Number(d < 8);
  }
  const n = (w - 2) * (h - 2) - area;
  return {
    mean: value / n / 255,
    roughness: sqrt(grain / n) / 255,
    gaps: paper / n,
    reserve: white / area,
  };
}
const plate = createCanvas(3 * 412 + 24, 4 * 267 + 59),
  ctx = plate.getContext('2d');
ctx.fillStyle = '#f2f0eb';
ctx.fillRect(0, 0, plate.width, plate.height);
ctx.fillStyle = '#102440';
ctx.font = '22px Georgia';
ctx.fillText('Hachurama   /   Three pencil loads at two print sizes', 21, 34);
ctx.font = '15px Helvetica';
async function openBrowser() {
  const { chromium } = await import('playwright-core');
  const executablePath =
    process.env.CHROME_PATH ||
    (process.platform === 'darwin'
      ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
      : '/usr/bin/google-chrome');
  const browser = await chromium.launch({ executablePath });
  const page = await browser.newPage();
  const draw = async (source, w, h) => {
    const pixels = await page.evaluate(
      async ({ source, w, h }) => {
        const svg = URL.createObjectURL(new Blob([source], { type: 'image/svg+xml' }));
        try {
          const img = new Image();
          img.src = svg;
          await img.decode();
          const out = document.createElement('canvas');
          out.width = w;
          out.height = h;
          out.getContext('2d').drawImage(img, 0, 0, w, h);
          return out.toDataURL('image/png');
        } finally {
          URL.revokeObjectURL(svg);
        }
      },
      { source, w, h },
    );
    const result = createCanvas(w, h);
    result
      .getContext('2d')
      .drawImage(await loadImage(Buffer.from(pixels.split(',')[1], 'base64')), 0, 0);
    return result;
  };
  return { browser, draw };
}
const rows = [];
const check = process.env.CHROME === '1' ? await openBrowser() : null;
try {
  for (const nib of ['colored pencil', 'graphite'])
    for (const format of ['A5', 'A3'])
      for (const mode of ['off', 'open', 'polished']) {
        const art = sample(nib, mode);
        const key = [nib.replace(' ', '-'), format, mode].join('-');
        const settings = { ...defaultPage, format };
        const { drawing, scale } = layout(art, settings);
        const px = dpi / 25.4,
          ratio = scale * px;
        const w = round(W * ratio),
          h = round(H * ratio);
        const path = dir + '/' + key;
        const file = await vectorPDF(art, 'black', settings);
        const bytes = Buffer.from(await file.arrayBuffer());
        assert.ok(!bytes.includes('/Subtype /Image'));
        await writeFile(path + '.pdf', bytes);
        execFileSync('pdftoppm', [
          '-r',
          String(dpi),
          '-x',
          String(round(drawing.x * px)),
          '-y',
          String(round(drawing.y * px)),
          '-W',
          String(w),
          '-H',
          String(h),
          '-singlefile',
          '-png',
          path + '.pdf',
          path,
        ]);
        const raster = createCanvas(w, h);
        raster.getContext('2d').drawImage(await loadImage(path + '.png'), 0, 0);
        const reference = createCanvas(w, h);
        const patch = { ...art, w: W, h: H };
        paint(reference, patch, w, 'black');
        const source = svg(patch, 'black', false);
        const vector = createCanvas(w, h);
        const large = source.replace(
          'width="' + W + '" height="' + H + '"',
          'width="' + w + '" height="' + h + '"',
        );
        vector.getContext('2d').drawImage(await loadImage(Buffer.from(large)), 0, 0);
        const actual = check ? await check.draw(large, w, h) : null;
        const metrics = pressures.map((pressure, i) => {
          const png = tone(reference, i, w / W),
            svg = tone(vector, i, ratio),
            pdf = tone(raster, i, ratio);
          const chrome = actual ? tone(actual, i, ratio) : undefined;
          return {
            pressure,
            png,
            svg,
            pdf,
            chrome,
            chromeError: chrome ? abs(chrome.mean - png.mean) : undefined,
            svgError: abs(svg.mean - png.mean),
            pdfError: abs(pdf.mean - png.mean),
          };
        });
        const row = {
          nib,
          mode,
          format,
          ratio,
          metrics,
          marks: art.count,
          pdf: file.size,
          svg: Buffer.byteLength(source),
        };
        assert.ok(metrics.every((r) => Number.isFinite(r.pdfError) && r.pdf.mean > 0));
        console.log(
          key,
          metrics.map((r) => r.pdf.mean.toFixed(3)).join(' '),
          max(...metrics.map((r) => r.pdfError)),
        );
        const x = 18 + (rows.length % 3) * 412,
          y = 79 + 267 * Math.floor(rows.length / 3);
        ctx.fillText(
          nib +
            '    /    ' +
            format +
            '    /    ' +
            { off: 'Original', open: 'Open grain', polished: 'Burnished' }[mode],
          x,
          y - 9,
        );
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(raster, x, y, 396, round((396 * H) / W));
        rows.push(row);
      }
} finally {
  await check?.browser.close();
}
await writeFile(dir + '/print.png', plate.toBuffer('image/png'));
await writeFile(dir + '/print.json', JSON.stringify(compact(rows), null, 2) + '\n');
