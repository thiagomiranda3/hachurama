import { createCanvas, loadImage } from '@napi-rs/canvas';
import { blur, clamp } from '../src/engine/focus.ts';
import { cases } from './cases.mjs';
import { metrics } from './metrics.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
await mkdir('reports', { recursive: true });
for (const study of cases.filter((c) => c.subject === 'Person')) {
  if (study.split === 'blind' && process.env.BLIND !== '1') continue;
  const [x, y, w, h] = study.crop,
    [left, top, W, H] = study.region;
  const ctx = createCanvas(w, h).getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(await loadImage(study.file), ...(study.sourceCrop ?? study.crop), 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  const p = Float32Array.from(
    { length: w * h },
    (_, i) => 1 - (data[4 * i] * 0.34 + data[4 * i + 1] * 0.57 + data[4 * i + 2] * 0.09) / 255,
  );
  const low = blur(p, w, h, 6),
    mid = blur(p, w, h, 1);
  function diffuse(input, bilateral) {
    return input.map((v, i) => {
      if (i < w || i >= input.length - w || i % w === 0 || i % w === w - 1) return v;
      let total = 0,
        norm = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const delta = input[i + dy * w + dx] - v;
          const weight = bilateral
            ? Math.exp(-0.5 * (dx * dx + dy * dy) - (delta / 0.09) ** 2)
            : 1 / (1 + (delta / 0.04) ** 2);
          total += weight * delta;
          norm += weight;
        }
      return clamp(v + total / (bilateral ? norm : 9));
    });
  }
  const variants = {
    source: p,
    bilateral: diffuse(p, true),
    diffusion: diffuse(diffuse(diffuse(p, false), false), false),
    frequency: p.map((v, i) => clamp(low[i] + 0.97 * (mid[i] - low[i]) + 0.68 * (v - mid[i]))),
    illumination: p.map((v, i) =>
      clamp(1 - (1 - v) * (0.94 + (0.06 * 0.75) / Math.max(0.2, 1 - low[i]))),
    ),
    curvature: p.map((v, i) => {
      if (i < w || i >= p.length - w || i % w === 0 || i % w === w - 1) return v;
      const bend = Math.min(
        Math.abs(p[i - 1] + p[i + 1] - 2 * v),
        Math.abs(p[i - w] + p[i + w] - 2 * v),
      );
      return clamp(v + 0.36 * (mid[i] - v) * Math.exp(-bend * 38));
    }),
  };
  const roi = (a) =>
    Float32Array.from(
      { length: W * H },
      (_, i) => a[(Math.floor(i / W) + top - y) * w + (i % W) + left - x],
    );
  const canvas = createCanvas(W * 3, (H + 24) * 2),
    context = canvas.getContext('2d');
  context.fillStyle = 'white';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#111849';
  context.font = '11px sans-serif';
  for (const [k, [name, array]] of Object.entries(variants).entries()) {
    const values = roi(array),
      score = metrics(roi(p), values, W, H);
    const col = (k % 3) * W,
      row = Math.floor(k / 3) * (H + 24);
    const raster = context.createImageData(W, H);
    for (let i = 0; i < W * H; i++) {
      const gray = 255 * (1 - values[i]);
      raster.data.set([gray, gray, gray, 255], i * 4);
    }
    context.putImageData(raster, col, row + 24);
    context.fillText(name, col + 4, row + 17);
    console.log(
      study.id,
      name,
      score.msSSIM.toFixed(4),
      score.gradient.toFixed(4),
      score.recall.toFixed(4),
    );
  }
  await writeFile('reports/filters-' + study.id + '.png', canvas.toBuffer('image/png'));
}
