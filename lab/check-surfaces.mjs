import { anchor, darkness, portraitWindows } from './anchors.mjs';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { budgets } from '../src/engine/profiles.ts';

const dirs = process.argv.slice(2);
if (dirs.length !== 2) throw Error('Supply the pressure-only folder and the material study folder.');
const [original, proposal] = await Promise.all(
  dirs.map(async (d) => JSON.parse(await readFile(join(d, 'manifest.json')))),
);
assert.deepEqual(proposal.settings, original.settings);
for (const key of ['quality', 'style', 'expression', 'coat', 'geometry', 'fibers', 'adaptive'])
  assert.equal(proposal[key], original[key], key);
assert.ok(proposal.surfaceLines && !original.surfaceLines && original.adaptive);

async function tone(path) {
  const img = await loadImage(path);
  const ctx = createCanvas(img.width, img.height).getContext('2d');
  ctx.drawImage(img, 0, 0);
  const p = ctx.getImageData(0, 0, img.width, img.height).data;
  return {
    data: Float32Array.from(
      { length: p.length / 4 },
      (_, i) => (0.34 * p[i * 4] + 0.57 * p[i * 4 + 1] + 0.09 * p[i * 4 + 2]) / 255,
    ),
    w: img.width,
    h: img.height,
  };
}

// Compare changes in the normal derivative on and between the sampling lines.
// Also count large new local extrema near the strongest transitions. Inspect
// the panels to see which differences matter at actual print size.
function inspect(before, after, frame) {
  const { w, h, data: a } = before,
    b = after.data;
  assert.equal(w, after.w);
  assert.equal(h, after.h);
  const [left, top, width, height] = frame;
  const scale = budgets[proposal.quality][0] / Math.max(width, height);
  let n = 0,
    gradient = 0,
    grid = 0,
    away = 0,
    gridN = 0,
    awayN = 0,
    strong = 0,
    extrema = 0;
  for (let y = Math.ceil(top + 4); y < top + height - 4; y++) {
    const fy = Math.abs((((y - top) * scale + 8) % 16) - 8) < 0.55;
    for (let x = Math.ceil(left + 4); x < left + width - 4; x++) {
      const j = y * w + x,
        fx = Math.abs((((x - left) * scale + 8) % 16) - 8) < 0.55;
      const diff = b[j] - a[j];
      gradient += Math.abs(diff);
      n++;
      const dx = Math.abs(diff - b[j + 1] + a[j + 1]),
        dy = Math.abs(diff - b[j + w] + a[j + w]);
      if (fx) {
        grid += dx;
        gridN++;
      } else {
        away += dx;
        awayN++;
      }
      if (fy) {
        grid += dy;
        gridN++;
      } else {
        away += dy;
        awayN++;
      }
      if (Math.max(Math.abs(a[j + 2] - a[j - 2]), Math.abs(a[j + 2 * w] - a[j - 2 * w])) < 0.38)
        continue;
      strong++;
      if (Math.abs(diff) < 0.08) continue;
      let low = 1,
        high = 0;
      for (let u = -2; u <= 2; u++)
        for (let v = -2; v <= 2; v++) {
          const t = a[j + u * w + v];
          low = Math.min(low, t);
          high = Math.max(high, t);
        }
      if (b[j] < low - 0.08 || b[j] > high + 0.08) extrema++;
    }
  }
  return {
    meanInkChange: gradient / n,
    gridGradient: grid / gridN,
    otherGradient: away / awayN,
    gridRatio: away / awayN > 0.00001 ? grid / gridN / (away / awayN) : null,
    extrema,
    strong,
  };
}

// Registered windows for the eyes and mouth. Never passed to the renderer.
const features = {
  ...portraitWindows,
  watkins: [
    [125, 262, 99, 58],
    [255, 261, 100, 61],
    [146, 369, 181, 85],
  ],
  brim: [
    [151, 203, 68, 48],
    [245, 201, 66, 50],
    [170, 282, 120, 60],
  ],
  lapel: [
    [187, 114, 65, 70],
    [263, 116, 56, 69],
    [224, 183, 74, 54],
  ],
  denim: [
    [218, 122, 39, 32],
    [263, 121, 38, 31],
    [237, 170, 48, 26],
  ],
};
const results = [];
for (const item of proposal.studies) {
  if (item.split === 'blind' && process.env.BLIND !== '1') continue;
  const base = original.studies.find((x) => x.id === item.id);
  assert.equal(base?.digest, item.digest);
  assert.deepEqual(base.crop, item.crop);
  assert.deepEqual(base.sourceCrop, item.sourceCrop);
  const before = base.results[2],
    after = item.results[2];
  assert.equal(before.variant, after.variant);
  assert.equal(before.count, after.count);
  assert.deepEqual(before.frame, after.frame);
  const name = item.id + '-' + after.variant + '.png';
  if (after.variant === 'Person' && !after.materialUse) {
    const bytes = await Promise.all(dirs.map((d) => readFile(join(d, name))));
    assert.ok(bytes[0].equals(bytes[1]), item.id + ' changed when texture shaping abstained');
  }
  const [a, b] = await Promise.all(dirs.map((d) => tone(join(d, name))));
  const test = inspect(a, b, after.frame);
  if (features[item.id]) {
    const [left, right] = await Promise.all(
      dirs.map(async (d) => darkness(await loadImage(join(d, item.id + '-Person-aligned.png')))),
    );
    const shifts = features[item.id].map((box) => {
      const [mass, x, y] = anchor(left, item.crop[2], box),
        [next, u, v] = anchor(right, item.crop[2], box);
      return { shift: Math.hypot(x - u, y - v), ink: next / mass - 1 };
    });
    test.features = shifts;
    console.log(
      item.id,
      shifts.map(({ shift, ink }) => [shift.toFixed(4), ink.toFixed(4)]),
    );
    for (const { shift, ink } of shifts) {
      assert.ok(shift < 0.5, item.id + ' ink center moved half a registered pixel');
      assert.ok(Math.abs(ink) < 0.05, item.id + ' changed ink mass by more than 5%');
    }
  }
  results.push({ id: item.id, ...test });
  console.log(
    item.id,
    'mean change',
    test.meanInkChange.toFixed(5),
    'grid ratio',
    test.gridRatio?.toFixed(3) ?? 'negligible change',
    'new extrema',
    test.extrema,
    '/',
    test.strong,
  );
}
if (!results.length) throw Error('No eligible pairs');
await writeFile(join(dirs[1], 'surfaces.json'), JSON.stringify(results, null, 2));
