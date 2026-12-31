import { createCanvas } from '@napi-rs/canvas';
import { pigmentErrors } from './color-distance.mjs';
import assert from 'node:assert/strict';
import { compare } from './proof-suite.mjs';
import { impressSketch } from '../src/engine/pencil-paper.ts';
import { draw } from '../src/engine/draw.ts';
import { grainLift } from '../src/engine/paper.ts';

const sample =
  (mode, ablation) =>
  ({ base, settings, pixels, w, h }) => {
    const art = { ...base, points: base.points.slice() };
    const stats = impressSketch(
      art,
      mode,
      settings.seed,
      245,
      ablation === 'unprotected' ? undefined : { data: pixels, w, h },
    );
    assert.ok(stats);
    if (ablation === 'baked') delete art.impression;
    if (ablation === 'tip') art.points = base.points;
    return { art, stats };
  };
// Read a subgrid of 3x3 neighborhoods on the final proof. Measure the
// high-frequency residual relative to local pigment at a fixed scale.
function texture(page) {
  const { width: w, height: h } = page;
  const { data } = page.getContext('2d').getImageData(0, 0, w, h);
  const bins = Array.from({ length: 3 }, () => ({ n: 0, spread: 0, gaps: 0, value: 0 }));
  const s = 4 * w;
  for (let y = 1; y < h - 1; y += 2)
    for (let x = 1; x < w - 1; x += 2) {
      const i = (x + y * w) * 4 + 1;
      const m = data[i];
      const neighbors = (data[i - s] + data[i + s] + data[i - 4] + data[i + 4]) * 0.25;
      const local = (m + neighbors) * 0.5;
      if (local > 249) continue;
      const row = bins[local > 193 ? 0 : local > 102 ? 1 : 2];
      row.n++;
      row.value += 255 - local;
      row.spread += (m - neighbors) ** 2;
      row.gaps += Number(m >= 248);
    }
  return bins.map(({ n, value, spread, gaps }) => ({
    n,
    level: n ? value / (255 * n) : null,
    relative: value ? Math.sqrt(n * spread) / value : null,
    gaps: n ? gaps / n : null,
  }));
}
function measure({ name, trial, input, page, reference, s }) {
  const { art } = trial;
  const base = input.base;
  assert.deepEqual(art.layers, base.layers);
  for (let i = 0; i < art.points.length; i += 11) {
    for (let k = 0; k < 8; k++) assert.equal(art.points[i + k], base.points[i + k]);
    assert.equal(art.points[i + 10], base.points[i + 10]);
    if (base.points[i + 10] === 3)
      for (const k of [8, 9]) assert.equal(art.points[i + k], base.points[i + k]);
  }
  const measurements = { lift: grainLift(art.nib, art.impression), texture: texture(page) };
  if (art.nib === 'colored pencil') {
    const source = createCanvas(input.w, input.h),
      g = source.getContext('2d');
    const p = g.createImageData(input.w, input.h);
    p.data.set(input.pixels);
    g.putImageData(p, 0, 0);
    measurements.color = pigmentErrors(s, art, page, reference, source);
  }
  if (process.env.STUDIO === '1' && (name === 'Open' || name === 'Polished')) {
    const start = performance.now();
    const direct = draw(input.pixels, input.w, input.h, {
      ...input.settings,
      pencilSurface: name.toLowerCase(),
    });
    measurements.studioMs = performance.now() - start;
    assert.deepEqual(direct.impression, art.impression);
    assert.deepEqual(direct.points, art.points);
  }
  return measurements;
}
await compare(
  process.argv[2],
  {
    Open: sample('open'),
    Polished: sample('polished'),
    Unprotected: sample('polished', 'unprotected'),
    Absorption: sample('polished', 'baked'),
    Tip: sample('polished', 'tip'),
  },
  undefined,
  { measure },
);
