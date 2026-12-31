import { locate } from '../src/engine/expression.ts';
import { cases } from './cases.mjs';
import { createCanvas, loadImage } from '@napi-rs/canvas';
for (const a of cases) {
  if (a.split === 'blind' && process.env.BLIND !== '1') continue;
  const image = await loadImage(a.file),
    [, , w, h] = a.crop,
    ctx = createCanvas(w, h).getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, ...(a.sourceCrop ?? a.crop), 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  const ink = Float32Array.from(
    { length: w * h },
    (_, i) => 1 - (data[i * 4] * 0.34 + data[i * 4 + 1] * 0.57 + data[i * 4 + 2] * 0.09) / 255,
  );
  console.log(a.id, JSON.stringify(locate(ink, w, h)));
}
