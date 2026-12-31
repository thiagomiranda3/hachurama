// Evaluate the decision on several independent decodes. This is a
// geometry diagnostic, not a substitute for comparing actual drawings.
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { cases } from './cases.mjs';
import { patternWindows } from './pattern-metrics.mjs';
import { study } from '../src/engine/framing.ts';
import { patterns } from '../src/engine/pattern.ts';
import { measuredSpokes } from '../src/engine/spokes.ts';

const names = process.env.CASES?.split(',');
for (const item of cases) {
  const {
    id,
    subject,
    crop: [, , w, h],
  } = item;
  if (!patternWindows(item) || item.split === 'blind' || (names && !names.includes(id))) continue;
  const bytes = await readFile(item.file);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), item.digest);
  const photo = await loadImage(bytes);
  const checks = [];
  const size = Math.max(w, h);
  for (const edge of [452, size, 788, 925, 1180, 1556, 2100]) {
    const W = Math.round((w * edge) / size),
      H = Math.round((h * edge) / size);
    const ctx = createCanvas(W, H).getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(photo, ...(item.sourceCrop ?? item.crop), 0, 0, W, H);
    const pixels = ctx.getImageData(0, 0, W, H).data;
    const t = performance.now();
    const flag = patterns(study(pixels, W, H, 624));
    const lines =
      flag && subject === 'Vehicle' && !flag.perforated && !flag.slats
        ? measuredSpokes(study(pixels, W, H, 1000), flag, { w, h, margin: 0 }, 1, 1)
        : [];
    const elapsed = Math.round(performance.now() - t);
    const status = flag ? (flag.perforated ? 'dots' : flag.slats ? 'slats' : 'wall') : 'off';
    const relief = flag ? flag.relief.reduce((sum, q) => sum + q, 0) / flag.relief.length : 0;
    checks.push({
      edge,
      status,
      relief: Number(relief.toFixed(4)),
      spokes: lines.length / 11,
      elapsed,
    });
  }
  console.log(JSON.stringify({ id, checks }));
}
