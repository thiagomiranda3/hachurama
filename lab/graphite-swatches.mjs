import { performance } from 'node:perf_hooks';
import { Sheet } from '../src/engine/tooth-map.ts';
import { lead, grades, densities } from '../src/engine/lead.ts';
import { fibers } from '../src/engine/fibers.ts';
import { monotone, scale } from './grade-readings.mjs';
import { average, compact } from './registration.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const { abs, sqrt, min } = Math;
const name = process.argv[2];
assert.ok(name && /^[a-zA-Z0-9-]+$/.test(name), 'Supply an unused study label.');
const dir = 'reports/' + name;
await mkdir(dir);
const start = performance.now();
const chart = await scale();
assert.deepEqual(chart.high, densities);
assert.deepEqual(chart.names, grades);
const rms = (a) => {
  const mean = average(a);
  return sqrt(average(a.map((v) => (v - mean) ** 2)));
};
const grid = (w, h, fn) => Array.from({ length: w * h }, (_, i) => fn(i % w, Math.floor(i / w)));
// Compare clean paper, repeated contact and residual particles. The two
// thickness brackets are illustrative, with no measured particle height.
function bed(stock, grade, seed = 9377) {
  const sheet = new Sheet({ stock, seed }),
    fx = fibers(seed ^ 794479, 0.71);
  const g = lead(grade),
    results = [];
  for (let n = 0; n <= 50; n++) {
    const record = [0, 1, 2, 5, 10, 20, 50].includes(n);
    let quantity = 0;
    const w = 178,
      h = 128;
    if (n)
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) quantity += sheet.deposit(x, y, g, 0.83);
    if (record) {
      const sample = grid(w, h, (x, y) => {
        const p = sheet.read(x, y);
        return {
          ...p,
          ink: sheet.darkness(x, y),
          noise: fx((x + 0.5) * sheet.pitch, (y + 0.5) * sheet.pitch) * p.free,
        };
      });
      results.push({
        n,
        added: quantity / (w * h),
        mean: average(sample.map((m) => m.ink)),
        grain: rms(sample.map((m) => m.ink)),
        open: average(sample.map((m) => +(m.ink < 0.03))),
        roughness: [0, 1.5, 3].map((extra) => rms(sample.map((p) => p.height + extra * p.noise))),
      });
    }
  }
  return results;
}
const beds = {};
for (const name of ['printing', 'kraft'])
  for (const grade of ['6B', '8B']) beds[name + grade] = bed(name, grade);

// Four overlapping sweeps. Fit the contact fractions on alternating
// grades, at the same force for each. Test odd rows with these parameters.
// The source chart does not report the actual forces or pass counts.
const pressures = Array.from({ length: 20 }, (_, i) => 0.05 * (i + 1));
function calibrate() {
  const dense = monotone(
    chart.samples
      .filter((_, j) => j % 2 === 0)
      .map((row) => average(row.strips.slice(0, 2).map((strip) => strip.mean))),
  );
  const train = grades.map((grade, i) => {
    const g = lead(grade);
    const exposure =
      i % 2 ? (dense[i >> 1] + dense[min(dense.length - 1, (i >> 1) + 1)]) * 0.5 : dense[i >> 1];
    g.optical = -Math.log1p(-exposure);
    return pressures.map((pressure) => {
      const t = new Sheet({ seed: 5218 });
      const swatch = grid(32, 36, (x, y) => {
        for (let j = 0; j < 4; j++) t.deposit(x, y, g, pressure);
        return t.darkness(x, y);
      });
      return { mean: average(swatch), sd: rms(swatch), white: average(swatch.map((v) => +(v < 0.06))) };
    });
  });
  const fits = chart.samples[0].strips.map((_, t) => {
    const err = pressures.map((_, k) =>
      average(
        train
          .map((r, j) => abs(chart.samples[j].strips[t].mean - r[k].mean))
          .filter((_, j) => j % 2 === 0),
      ),
    );
    return err.indexOf(min(...err));
  });
  const matches = chart.samples.map(({ name, strips }, j) => {
    const predicted = fits.map((k) => train[j][k]);
    const deltas = (k) => average(predicted.map((m, t) => abs(m[k] - strips[t][k])));
    return {
      name,
      mechanics: lead(name),
      predicted,
      mae: deltas('mean'),
      roughnessDelta: deltas('sd'),
      whiteDelta: deltas('white'),
    };
  });
  return {
    fractions: fits.map((k) => pressures[k]),
    matches,
    holdout: average(matches.filter((_, j) => j % 2).map((v) => v.mae)),
  };
}
const readings = calibrate();
await writeFile(
  dir + '/calibration.json',
  JSON.stringify(
    compact({
      chart,
      readings,
      beds,
      elapsed: performance.now() - start,
      peakKiB: process.resourceUsage().maxRSS,
    }),
    null,
    2,
  ) + '\n',
);
console.log(dir, readings.fractions, readings.holdout);
for (const k in beds)
  console.log(
    k,
    beds[k].slice(-2).map((r) => r.roughness.map((x) => x.toFixed(3)).join(' ')),
  );
