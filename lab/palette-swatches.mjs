// Digital swatches isolate mixtures from hatching. All reference colors
// are either code-defined or registered crops on public-domain photos.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { fromBytes, delta2000 } from './color-distance.mjs';
import { pencilMixer } from '../src/engine/pencil-mix.ts';
import { pencils } from '../src/engine/pigments.ts';
import { unpack } from '../src/engine/perceptual.ts';
import { mixerFor } from '../src/engine/color-search.ts';
import { average, compact } from './registration.mjs';
import { cases } from './cases.mjs';
import { inputFor } from './matching.mjs';

const label = process.argv[2],
  check = process.argv[3] === 'check';
assert.ok(/^[a-zA-Z0-9-]+$/.test(label ?? '') && ['study', 'check'].includes(process.argv[3]));
const dir = 'reports/' + label;
await mkdir(dir);
const { min, max, round } = Math;
const colors = pencils.map(([, hex]) => unpack(hex));
const reference = pencilMixer();
function baseline(r, g, b) {
  const { first, second, base, coat } = reference(r * 255, g * 255, b * 255);
  const a = -Math.expm1(-base),
    v = -Math.expm1(-coat);
  return {
    pigments: [
      { id: first, fraction: a * (1 - v) },
      { id: second, fraction: v },
    ].filter((p) => p.fraction > 1e-7),
    rgb: colors[first].map((u, k) => (1 - v) * (1 - a + a * u) + v * colors[second][k]),
  };
}
const configs = {
  Original: baseline,
  RGB2: mixerFor('studio', 2, 'rgb', 0),
  OK2: mixerFor('studio', 2, 'ok', 0),
  OK3: mixerFor('studio', 3, 'ok', 0),
  OK5: mixerFor('studio', 5, 'ok', 0),
  Pair: mixerFor('studio', 2),
  Studio: mixerFor('studio', 3),
  Many: mixerFor('studio', 5),
  Compact: mixerFor('compact', 3, 'ok', 0.15),
  Extended: mixerFor('extended', 3, 'ok', 0.15),
  Large5: mixerFor('extended', 5, 'ok', 0.15),
  FinalPair: mixerFor('studio', 2, 'ok', 0.15),
  FinalStudio: mixerFor('studio', 3, 'ok', 0.15),
  FinalMany: mixerFor('studio', 5, 'ok', 0.15),
};
const patches = {};
const neutral = Array.from({ length: 128 }, (_, j) => Array(3).fill(2 * j + Number(check)));
patches.grey = neutral;
let seed = check ? 12782 : 409136;
const unit = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
patches.rgb = Array.from({ length: 4096 }, () =>
  Array.from({ length: 3 }, () => Math.floor(unit() * 256)),
);
// Register cheek and forehead blocks once, using separate faces for
// development and check. They stay out of every automatic color choice.
const skin = check
  ? [
      [
        'canopy',
        [
          [271, 184],
          [250, 245],
          [321, 245],
        ],
      ],
      [
        'cascade',
        [
          [316, 217],
          [320, 110],
          [226, 182],
        ],
      ],
    ]
  : [
      [
        'burnish',
        [
          [258, 280],
          [367, 292],
          [310, 198],
        ],
      ],
      [
        'timber',
        [
          [280, 261],
          [319, 257],
          [301, 217],
        ],
      ],
    ];
patches.skin = [];
for (const [id, centers] of skin) {
  const { pixels, w, h } = await inputFor(cases.find((s) => s.id === id));
  for (const [x, y] of centers)
    for (let i = -5; i <= 5; i++)
      for (let j = -5; j <= 5; j++) {
        assert(x + i >= 0 && x + i < w && y + j >= 0 && y + j < h);
        const k = ((y + j) * w + x + i) * 4;
        patches.skin.push(Array.from(pixels.subarray(k, k + 3)));
      }
}
const results = {};
for (const [set, rows] of Object.entries(patches)) {
  const series = (results[set] = {});
  const ref = rows.map((p) => fromBytes(...p));
  for (const [name, mix] of Object.entries(configs)) {
    const start = performance.now();
    const out = rows.map(([r, g, b]) => mix(r / 255, g / 255, b / 255));
    const ms = performance.now() - start;
    const error = out.map(({ rgb }, i) =>
      delta2000(ref[i], fromBytes(...rgb.map((v) => min(255, max(0, round(v * 255)))))),
    );
    const sorted = error.toSorted((a, b) => a - b);
    const used = out.map((r) => r.pigments.filter((p) => p.fraction > 0.001).length);
    const total = out.map((r) => r.pigments.reduce((sum, p) => sum + p.fraction, 0));
    const j = error.indexOf(max(...error));
    series[name] = {
      n: rows.length,
      mean: average(error),
      p95: sorted[Math.floor(0.95 * error.length)],
      worst: error[j],
      target: rows[j],
      result: out[j].rgb,
      colors: average(used),
      overTwo: used.filter((n) => n > 2).length,
      overThree: used.filter((n) => n > 3).length,
      load: average(total),
      ms,
    };
    assert.ok(total.every((u) => u >= 0 && u <= 1.00000001) && error.every(Number.isFinite));
  }
}
await writeFile(
  dir + '/patches.json',
  JSON.stringify(compact({ skin, results, patches, peak: process.resourceUsage().maxRSS })),
);
for (const name of Object.keys(configs))
  console.log(
    name,
    ...['rgb', 'grey', 'skin'].map((q) => results[q][name].mean.toFixed(3)),
    results.rgb[name].colors.toFixed(2),
    results.rgb[name].overThree,
    results.rgb[name].ms.toFixed(1),
  );
