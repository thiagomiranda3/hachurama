import { loadImage, createCanvas } from '@napi-rs/canvas';
import { mkdir, writeFile } from 'node:fs/promises';
import { scan, statistics } from './sections.mjs';
import { contactSheets, samples } from './contact-sources.mjs';

const page = createCanvas(1000, samples.length * 153),
  ctx = page.getContext('2d');
ctx.fillStyle = 'white';
ctx.fillRect(0, 0, page.width, page.height);
ctx.font = '17px sans-serif';
const records = [];
await mkdir('reports/contact', { recursive: true });
for (const [sheetNumber, sheet] of contactSheets.entries()) {
  const im = await loadImage(sheet.file);
  for (const [i, [name, idx, [x, y, w, h], probes]] of samples.entries()) {
    if (idx !== sheetNumber) continue;
    const pad = 70;
    const canvas = createCanvas(w + 2 * pad, h + 2 * pad),
      src = canvas.getContext('2d');
    src.drawImage(im, pad - x, pad - y);
    const crop = createCanvas(w, h);
    crop.getContext('2d').drawImage(canvas, -pad, -pad);
    await writeFile('reports/contact/' + i + '.png', crop.toBuffer('image/png'));
    const z = Math.min(372 / w, 137 / h),
      top = i * 153 + 6;
    const guides = probes.map(([a, b, c, d, r]) => [
      a - x + pad,
      b - y + pad,
      c - x + pad,
      d - y + pad,
      r,
    ]);
    ctx.imageSmoothingEnabled = false;
    for (const cx of [253, 632]) {
      ctx.save();
      ctx.translate(cx + 178 - (z * w) / 2, top + 68 - (z * h) / 2);
      ctx.scale(z, z);
      ctx.drawImage(crop, 0, 0);
      if (cx > 300) {
        for (const [u, v, q, t, r] of guides) {
          ctx.beginPath();
          ctx.moveTo(u - pad, v - pad);
          ctx.lineTo(q - pad, t - pad);
          ctx.strokeStyle = '#eb553233';
          ctx.lineWidth = 2 * r;
          ctx.stroke();
          ctx.strokeStyle = '#ff412c';
          ctx.lineWidth = 1.3 / z;
          ctx.stroke();
        }
      }
      ctx.restore();
    }
    let stats;
    try {
      stats = statistics(guides.map((line) => scan(src, line)));
    } catch {
      stats = null;
    }
    const width = stats?.widths[1] / sheet.ppm;
    const record = { name, ppm: sheet.ppm, manualMm: width, stats };
    records[i] = record;
    ctx.fillStyle = '#233359';
    ctx.fillText(name, 10, top + 35);
    ctx.fillText(sheet.ppm.toFixed(2) + ' pixels/mm', 10, top + 64);
    ctx.fillText(width.toFixed(3) + ' mm at half contrast', 10, top + 91);
    ctx.fillText((stats?.coverage * 100).toFixed(1) + '% sampled', 10, top + 117);
  }
}
await writeFile('reports/contact/assisted.png', page.toBuffer('image/png'));
await writeFile('reports/contact/measurements.json', JSON.stringify(records, null, 2) + '\n');
