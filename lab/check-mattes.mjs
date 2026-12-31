// Overlay missing foreground in pink and retained surroundings in cyan.
// Small windows are for evaluation only. They are never passed to separate.
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { cases } from './cases.mjs';
import { separate } from '../src/engine/background.ts';
import { sample } from '../src/engine/focus.ts';
const name = process.argv[2] ?? 'matte';
if (!/^[\w-]+$/.test(name)) throw Error('Use a simple label.');
const folder = 'reports/' + name;
await mkdir(folder, { recursive: true });
const flip = process.env.FLIP === '1';
const size = Number(process.env.LONG_EDGE ?? 0);
if (!Number.isInteger(size) || size < 0 || size > 2048)
  throw Error('Choose a long edge from 0 through 2048.');
const validation = process.env.VALIDATION === '1';
const wanted = process.env.CASES?.split(',');
const selected = cases.filter(
  (s) =>
    s.subject === 'Animal' &&
    s.paper &&
    s.split === (validation ? 'validation' : 'development') &&
    (!wanted || wanted.includes(s.id)),
);
if (!selected.length || wanted?.some((id) => !selected.some((s) => s.id === id)))
  throw Error('No matching studies.');
const read = (ctx, w, h) => ctx.getImageData(0, 0, w, h);
const f = (x) => +x.toFixed(3);
const result = [];
for (const s of selected) {
  const [l, t, w, h] = s.crop;
  const bytes = await readFile(s.file);
  if (createHash('sha256').update(bytes).digest('hex') !== s.digest)
    throw Error('Reference changed for ' + s.id);
  const photo = await loadImage(bytes);
  const canvas = createCanvas(w, h),
    ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(photo, ...(s.sourceCrop ?? s.crop), 0, 0, w, h);
  const img = read(ctx, w, h),
    data = img.data;
  const ratio = size ? size / Math.max(w, h) : 1;
  const W = Math.round(w * ratio),
    H = Math.round(h * ratio);
  const input = createCanvas(W, H).getContext('2d');
  input.imageSmoothingQuality = 'high';
  if (flip) {
    input.translate(W, 0);
    input.scale(-1, 1);
  }
  input.drawImage(photo, ...(s.sourceCrop ?? s.crop), 0, 0, W, H);
  const pixels = read(input, W, H).data;
  const start = performance.now();
  const matte = separate(pixels, W, H);
  const ms = performance.now() - start;
  if (!matte) {
    result.push({ id: s.id, abstain: true });
    console.log(s.id, 'abstain');
  } else {
    let inner = 0,
      lost = 0,
      spill = 0,
      outer = 0,
      both = 0,
      either = 0;
    const regions = Object.entries(s.parts ?? {}).map(([part, [X, Y, a, b]]) => ({
      part,
      X,
      Y,
      a,
      b,
      n: 0,
      m: 0,
    }));
    for (let y = 0, j = 0; y < h; y++)
      for (let x = 0; x < w; x++, j += 4) {
        const expected = s.paper(x + l, y + t);
        const seen = sample(
          matte.mask,
          matte.w,
          matte.h,
          ((flip ? w - x - 0.5 : x + 0.5) * matte.w) / w - 0.5,
          ((y + 0.5) * matte.h) / h - 0.5,
        );
        inner += expected;
        lost += expected * (1 - seen);
        outer += 1 - expected;
        spill += (1 - expected) * seen;
        both += Number(expected >= 0.5 && seen >= 0.5);
        either += Number(expected >= 0.5 || seen >= 0.5);
        for (const r of regions) {
          if (((x + l - r.X) / r.a) ** 2 + ((y + t - r.Y) / r.b) ** 2 < 1) {
            r.n++;
            r.m += seen;
          }
        }
        const a = 0.74 * Math.abs(expected - seen),
          color = expected > seen ? [255, 24, 72] : [0, 212, 240];
        for (let c = 0; c < 3; c++)
          data[j + c] = a * color[c] + (1 - a) * data[j + c] * (0.5 + 0.5 * expected);
      }
    ctx.putImageData(img, 0, 0);
    const row = {
      id: s.id,
      flip,
      W,
      H,
      iou: f(both / either),
      lost: f(lost / inner),
      spill: f(spill / outer),
      coverage: f(matte.coverage),
      contrast: f(matte.contrast),
      parts: Object.fromEntries(regions.map((r) => [r.part, f(r.m / r.n)])),
    };
    result.push(row);
    console.log(
      row.id,
      row.iou,
      row.lost,
      row.spill,
      row.coverage,
      row.contrast,
      JSON.stringify(row.parts),
      Math.round(ms) + 'ms',
    );
  }
  await writeFile(folder + '/' + s.id + '-mask.png', canvas.toBuffer('image/png'));
}
await writeFile(folder + '/cells.json', JSON.stringify(result, null, 2) + '\n');
