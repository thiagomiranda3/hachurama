import { createHash } from 'node:crypto';
import { profileVersion, profiles } from '../src/engine/profiles.ts';
import { readFile, writeFile } from 'node:fs/promises';
import { loadImage, createCanvas } from '@napi-rs/canvas';
import { search, methods } from './search.mjs';
const dir = process.argv[2];
if (!dir) throw Error('Pass a lab run directory.');
const manifest = JSON.parse(await readFile(dir + '/manifest.json', 'utf8'));
const data = [];
const groups = new Map();
for (const study of manifest.studies) {
  if (study.split === 'blind') continue;
  if (groups.has(study.group) && groups.get(study.group) !== study.split) throw Error('Split leakage');
  groups.set(study.group, study.split);
  const [left, top, w, h] = study.crop;
  const [x, y, width, height] = study.region;
  async function ink(id) {
    const img = await loadImage(dir + '/' + study.id + '-' + id + '-aligned.png');
    const ctx = createCanvas(w, h).getContext('2d');
    ctx.drawImage(img, 0, 0);
    const rgba = ctx.getImageData(0, 0, w, h).data;
    return Float32Array.from(
      { length: w * h },
      (_, i) => 1 - (rgba[4 * i] * 0.34 + rgba[4 * i + 1] * 0.57 + rgba[4 * i + 2] * 0.09) / 255,
    );
  }
  const source = await ink(study.subject),
    target = await ink('assisted');
  const bins = new Float64Array(128 * 128 * 2);
  for (let i = 0; i < w * h; i++) {
    const px = (i % w) + left,
      py = Math.floor(i / w) + top;
    const index = 2 * (Math.round(127 * source[i]) * 128 + Math.round(127 * target[i]));
    bins[index]++;
    if (px >= x && py >= y && px < x + width && py < y + height) bins[index + 1]++;
  }
  const pairs = [];
  for (let i = 0; i < bins.length; i += 2)
    if (bins[i])
      pairs.push([
        Math.floor(i / 256) / 127,
        ((i / 2) % 128) / 127,
        bins[i] / (w * h),
        bins[i + 1] / (width * height),
      ]);
  data.push({ ...study, pairs });
}
function score(split) {
  const set = data.filter((row) => row.split === split);
  if (!set.length) throw Error('Missing split ' + split);
  return ([light, dark]) => {
    let tone = 0,
      detail = 0;
    for (const { pairs } of set)
      for (const [v, target, w, r] of pairs) {
        const loss = Math.abs(v + 0.5 * v * (1 - v) * ((1 - v) * light + v * dark) - target);
        tone += loss * w;
        detail += loss * r;
      }
    return [tone / set.length, detail / set.length];
  };
}
const development = score('development'),
  validation = score('validation');
const report = {
  version: 2,
  profileVersion,
  profiles,
  groups: Object.fromEntries(groups),
  seed: 928371,
  baseline: validation([0, 0]),
  runs: [],
};
for (const method of methods) {
  const result = search(method, development, report.seed);
  const held = validation(result.best.point);
  if (result.history.length !== 65) throw Error('Unexpected trial budget');
  // This proxy never changes stroke count. Penalize nonzero controls separately.
  const complexity = result.best.point.filter((x) => Math.abs(x) > 1e-6).length;
  const heldCost = 0.6 * held[0] + 0.4 * held[1] + 0.0001 * complexity;
  report.runs.push({ method, ...result, held, complexity, heldCost });
  console.log(
    method,
    result.best.point.map((x) => x.toFixed(3)),
    result.best.value.toFixed(6),
    held.map((x) => x.toFixed(6)),
  );
}
const best = report.runs.slice().sort((a, b) => a.heldCost - b.heldCost)[0];
const baselineCost = 0.6 * report.baseline[0] + 0.4 * report.baseline[1];
report.recommendation = best.heldCost < baselineCost ? best.best.point : [0, 0];
report.trace = createHash('sha256').update(JSON.stringify(report.runs)).digest('hex');
for (const study of data.filter((s) => s.split === 'validation')) {
  const img = await loadImage(dir + '/' + study.id + '-' + study.subject + '-aligned.png');
  const [w, h] = [img.width, img.height];
  const output = createCanvas(w * 3, h),
    ctx = output.getContext('2d');
  ctx.drawImage(await loadImage(dir + '/' + study.id + '-assisted-aligned.png'), 0, 0);
  ctx.drawImage(img, w, 0);
  const raster = ctx.getImageData(w, 0, w, h),
    p = raster.data;
  const [a, b] = best.best.point;
  for (let k = 0; k < p.length; k += 4) {
    const v = 1 - (0.34 * p[k] + 0.57 * p[k + 1] + 0.09 * p[k + 2]) / 255;
    const factor = 1 + 0.5 * (1 - v) * ((1 - v) * a + v * b);
    for (let c = 0; c < 3; c++) p[k + c] = 255 - (255 - p[k + c]) * factor;
  }
  ctx.putImageData(raster, w * 2, 0);
  await writeFile(dir + '/' + study.id + '-finalist.png', output.toBuffer('image/png'));
}
await writeFile(dir + '/calibration.json', JSON.stringify(report, null, 2));
console.log('Validation baseline', report.baseline);
