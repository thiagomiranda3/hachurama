import assert from 'node:assert/strict';
import { join } from 'node:path';
import { writeFile } from 'node:fs/promises';
import { matchFolders, identical, density } from './match.mjs';
import { featureWindows } from './anchors.mjs';

// Additional ellipses on existing controls. All coordinates are in the
// original registered study, independent of the detected area and output.
const extra = {
  tension: {
    lower: [280, 339, 34, 8],
    seam: [272, 322, 12, 2],
    interior: [263, 328, 8, 3],
    glint: [293, 330, 1.5, 1.1],
    cheek: [373, 215, 20, 14],
    nose: [280, 233, 14, 10],
  },
  jemison: {
    lower: [241, 482, 13, 4],
    teeth: [248, 463, 9, 3],
    interior: [249, 481, 2, 2],
    glint: [254, 471, 2, 1],
  },
  fisher: { lower: [250, 402, 15, 3], teeth: [249, 389, 16, 4], glint: [239, 403, 2, 1] },
  watkins: { lower: [237, 451, 15, 5], teeth: [242, 429, 12, 4], glint: [222, 450, 1.7, 1.2] },
  steam: { flash: [224, 408, 1, 1] },
  jade: { glintA: [191, 130, 2, 3], glintB: [414, 110, 2, 2] },
};
const dirs = process.argv.slice(2);
const [before, after] = await matchFolders(dirs, ['lightTones']);
assert.ok(!before.lightTones && after.lightTones);
const results = [];
for (const [index, row] of after.studies.entries()) {
  const {
    id,
    results: [, uni, art],
    crop: [, , w, h],
  } = row;
  const prev = before.studies[index];
  assert.deepEqual(row.windows, prev.windows);
  const baseline = prev.results[2];
  const added = art.count - baseline.count;
  const unchanged =
    after.expression ||
    art.variant !== 'Person' ||
    !['realistic', 'fine hatching'].includes(after.style);
  if (unchanged) assert.equal(added, 0, id);
  if (!added) {
    await identical(dirs, id, art.variant);
    assert.deepEqual(art.layers, baseline.layers);
  } else {
    assert.ok(added > 0);
    assert.deepEqual(art.layers, [...baseline.layers, { name: 'Midtones', end: art.count }]);
  }
  const samples = await Promise.all([
    density(dirs[0], id, 'assisted'),
    density(dirs[0], id, 'universal'),
    ...dirs.map((d) => density(d, id, art.variant)),
  ]);
  const windows = { ...extra[id], ...row.windows };
  for (const [j, [x, y, a, b]] of (featureWindows[id] ?? []).slice(0, 2).entries()) {
    windows['eye' + j] = [x + a / 2, y + b / 2, a / 2, b / 2];
  }
  let changed = 0,
    x0 = w,
    y0 = h,
    x1 = 0,
    y1 = 0;
  for (let i = 0; i < w * h; i++) {
    if (Math.abs(samples[3][i] - samples[2][i]) < 0.025) continue;
    const x = i % w,
      y = Math.floor(i / w);
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
    changed++;
  }
  const box = changed ? [x0, y0, x1, y1] : null;
  const measures = {};
  for (const [label, [cx, cy, a, b]] of Object.entries(windows)) {
    let peak = 0,
      n = 0;
    const sum = [0, 0, 0, 0];
    for (let y = Math.ceil(cy - b); y <= cy + b; y++)
      for (let x = Math.ceil(cx - a); x <= cx + a; x++) {
        if (((x - cx) / a) ** 2 + ((y - cy) / b) ** 2 > 1) continue;
        assert.ok(x >= 0 && x < w && y >= 0 && y < h);
        const i = x + y * w;
        n++;
        peak = Math.max(peak, Math.abs(samples[3][i] - samples[2][i]));
        samples.forEach((ink, j) => (sum[j] += ink[i]));
      }
    assert.ok(n > 0, label);
    const ink = sum.map((v) => v / n);
    measures[label] = { ink, peak, n };
    if (
      /^(lid|eye|teeth|glass|hair|hand|cheek|chin|brow|cloth|frame|metal|nose|book|jewelry)/.test(label)
    )
      assert.equal(peak, 0, id + ' ' + label);
  }
  const item = {
    id,
    added,
    changed,
    box,
    measures,
    errors: [uni, baseline, art].map((r) => [r.score.mae, r.detail.mae]),
  };
  results.push(item);
  const show = (label) =>
    measures[label] ? label + ' ' + measures[label].ink.map((x) => x.toFixed(3)).join('/') : '';
  console.log(
    id,
    added,
    JSON.stringify(box),
    show('lower'),
    show('seam'),
    show('teeth'),
    show('glint'),
  );
}
await writeFile(join(dirs[1], 'values.json'), JSON.stringify(results, null, 2));
console.log(results.filter((r) => r.added).length, 'changed out of', results.length);
