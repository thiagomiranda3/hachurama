import { createCanvas, loadImage } from '@napi-rs/canvas';
import { writeFile } from 'node:fs/promises';
import { cases } from './cases.mjs';
const dir = process.argv[2];
if (!dir) throw Error('Provide a lab folder');
for (const name of process.argv.slice(3)) {
  const study = cases.find((s) => s.id === name);
  if (!study) throw Error('Unknown study');
  const [x, y, w, h] = study.crop,
    [left, top, rw, rh] = study.region;
  // 2100 px at 300 ppi is a 7 inch image. Keep the original pixels at inspection scale.
  const panel = createCanvas(1040, 480),
    ctx = panel.getContext('2d');
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, panel.width, panel.height);
  ctx.fillStyle = '#18295d';
  ctx.font = '14px sans-serif';
  for (const [i, v] of ['assisted', 'universal', study.subject].entries()) {
    const img = await loadImage(dir + '/' + name + '-' + v + '.png');
    const z = ((2100 / Math.max(w, h)) * 1376) / (1376 + 104);
    ctx.fillText(v, 350 * i, 19);
    ctx.drawImage(img, 350 * i, 25, (144 * img.width) / 2100, (144 * img.height) / 2100);
    const cx = img.width / 2 + (left + rw * 0.5 - x - w * 0.5) * z,
      cy = img.height / 2 + (top + rh * 0.5 - y - h * 0.5) * z;
    ctx.drawImage(img, Math.round(cx) - 170, Math.round(cy) - 145, 340, 290, i * 350, 180, 340, 290);
  }
  await writeFile(dir + '/' + name + '-print.png', panel.toBuffer('image/png'));
}
