import test from 'node:test';
import assert from 'node:assert/strict';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { specimen } from '../lab/ink-proof.mjs';
import { paint, svg } from '../src/engine/render.ts';
import {
  paletteFor,
  colorChoice,
  validColor,
  colors,
  palettes,
  toneDifference,
} from '../src/engine/colors.ts';
import { decodeLook, encodeLook } from '../src/engine/look.ts';
import { defaults } from '../src/engine/settings.ts';
import { neutral } from '../src/engine/balance.ts';
import { sequence } from '../src/engine/timeline.ts';

const samples = [
  { ink: '#121b64', paper: '#fff1d4' },
  { ink: '#ffffff', paper: '#121b64' },
  { ink: '#ffe7b2', paper: '#263247' },
];
const rgb = (color) => [1, 3, 5].map((k) => parseInt(color.slice(k, k + 2), 16));

test('legacy colors are exact and portable colors contain two hex values only', () => {
  for (const [key, tones] of Object.entries(palettes)) {
    const { ink, paper } = colors(key);
    assert.equal(colorChoice(ink, paper), key);
    assert.deepEqual(paletteFor({ ink, paper }), tones);
    assert.deepEqual(paletteFor(key), tones);
  }
  const look = { settings: defaults, balance: neutral, color: samples[2] };
  const serial = encodeLook(look);
  assert.deepEqual(decodeLook(serial).color, look.color);
  for (const color of [
    'none',
    'constructor',
    { ink: '#ffe7b2', paper: 'url(#wrong)' },
    { ...samples[0], name: 'unknown' },
    { ink: '#fff', paper: '#ffffff' },
    { ...samples[0], ink: ['#121b64'] },
    null,
  ]) {
    assert.equal(validColor(color), false);
    assert.throws(() => encodeLook({ ...look, color }));
    assert.throws(() => decodeLook(JSON.stringify({ ...JSON.parse(serial), color })));
  }
  for (const color of samples) {
    const [ink, light, dark, paper] = paletteFor(color);
    assert.equal(paper, color.paper);
    assert.equal(ink, color.ink);
    const delta = (x) => Math.abs(toneDifference({ ink: x, paper }));
    assert.ok(delta(light) < delta(ink));
    assert.ok(delta(dark) >= delta(ink));
  }
});

test('custom paper matches the blank margin, partial playback and SVG for all six natural tips', async () => {
  for (const nib of ['ballpoint', 'graphite', 'fountain', 'gel', 'fineliner', 'india ink']) {
    const art = specimen(nib),
      original = art.points.slice();
    const geometry = (x) => [...x.split('<defs>')[0].matchAll(/ d="([^"]+)"/g)].map((m) => m[1]);
    const reference = geometry(svg(art, 'blue', true));
    assert.equal(reference.length, 4);
    for (const pair of samples) {
      const bg = rgb(pair.paper),
        canvas = createCanvas(1, 1),
        replay = createCanvas(1, 1),
        vector = createCanvas(260, 260);
      paint(canvas, art, 260, pair);
      for (let i = 0; i < art.count; i++) paint(replay, art, 260, pair, i, i + 1);
      assert.ok(canvas.data().equals(replay.data()), nib + ' replay');
      const source = svg(art, pair, true);
      assert.deepEqual(geometry(source), reference);
      const img = await loadImage(
        Buffer.from(source.replace('width="26" height="26"', 'width="260" height="260"')),
      );
      vector.getContext('2d').drawImage(img, 0, 0);
      const a = canvas.data(),
        b = vector.data();
      let diff = 0,
        total = 0,
        mass = 0;
      for (let i = 0; i < a.length; i += 4)
        for (let k = 0; k < 3; k++) {
          diff += Math.abs(a[i + k] - b[i + k]);
          mass += Math.abs(b[i + k] - bg[k]);
          total += Math.abs(a[i + k] - bg[k]);
          if (i % 1040 < 52) {
            assert.equal(a[i + k], bg[k]);
            assert.equal(b[i + k], bg[k]);
          }
        }
      assert.ok(total > 10000 && diff / total < 0.035, nib + ' mean difference ' + diff / total);
      assert.ok(Math.abs(mass / total - 1) < 0.015, nib + ' amount');
      const animation = JSON.parse(await sequence(art, pair).text());
      assert.deepEqual(animation.palette, paletteFor(pair));
      assert.deepEqual(
        animation.strokes.flatMap((row) => row.slice(2)),
        [...original],
      );
      assert.deepEqual(art.points, original);
    }
  }
});

test('full recovery lifts ink and later strokes can draw over the opening', () => {
  const points = new Float32Array([
    2, 10, 6, 10, 14, 10, 18, 10, 4, 1, 0, 10, 2, 10, 6, 10, 14, 10, 18, 3, 1, 3, 10, 2, 10, 6, 10, 14,
    10, 18, 0.8, 1, 0,
  ]);
  for (const color of samples)
    for (const mode of [{}, { continuous: true }, { dry: true }]) {
      const art = { w: 20, h: 20, count: 3, margin: 0, points, ...mode };
      const c = createCanvas(1, 1);
      const center = () => [...c.getContext('2d').getImageData(100, 100, 1, 1).data].slice(0, 3);
      paint(c, art, 200, color, 0, 1);
      assert.deepEqual(center(), rgb(color.ink));
      paint(c, art, 200, color, 1, 2);
      assert.deepEqual(center(), rgb(color.paper));
      paint(c, art, 200, color, 2, 3);
      assert.deepEqual(center(), rgb(color.ink));
    }
});
