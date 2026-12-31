// Exaggerate transverse handle changes on a separate diagram to make
// sub-pixel deflections readable. The actual path comparisons use 1x.
import { writeFile, mkdir } from 'node:fs/promises';
import { createCanvas } from '@napi-rs/canvas';
import {
  divide,
  movements,
  distance,
  resample,
  byCurvature,
  minimumJerk,
} from '../src/engine/motion.ts';
import { planMotion, move, correction } from '../src/engine/motor-plan.ts';
import { average, compact } from './registration.mjs';
import { strict as assert } from 'node:assert';
const { cos, sin, abs, PI, hypot, max, sqrt, min } = Math;
const folder = process.argv[2];
assert.ok(/^[a-z0-9-]+$/i.test(folder ?? ''));
const dir = 'reports/' + folder;
await mkdir(dir);
const page = createCanvas(1656, 1648),
  c = page.getContext('2d');
const pen = '#102a68',
  accent = '#923f1c';
function word(text, x, y, font = '22px Helvetica', ink = pen) {
  c.fillStyle = ink;
  c.font = font;
  c.fillText(text, x, y);
}
function panel(x, y, w, h) {
  c.fillStyle = '#ffffff';
  c.fillRect(x, y, w, h);
}
function line(x, y, u, v, ink, width = 1) {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(u, v);
  c.lineWidth = width;
  c.strokeStyle = ink;
  c.stroke();
}
c.fillStyle = '#f4f2ed';
c.fillRect(0, 0, page.width, page.height);
word('Hachurama   /   Measuring hand movement', 38, 65, 'italic 45px Georgia');
word(
  'Illustrative curves    ·    geometry above, speed below    ·    same distance scale and duration',
  39,
  110,
);
const curve = Array.from({ length: 257 }, (_, i) => {
  const t = i / 256;
  return { x: 35 + 263 * t + 28 * sin(4 * PI * t), y: 80 - 51 * sin(PI * t * 3 - 0.65) };
});
const shape = divide(curve);
const paths = [
  ['Uniform', byCurvature(shape, 220, 0)],
  ['Minimum jerk', movements(shape, 220, 'quintic')],
  ['Curvature law', byCurvature(shape, 220)],
  ['Overlapping impulses', movements(shape, 220, 'pulse')],
];
const bottom = [];
for (const [j, [label, path]] of paths.entries()) {
  const left = 36 + j * 399,
    top = 161;
  word(label, left + 5, top, 'bold 25px Helvetica');
  panel(left, top + 19, 384, 389);
  const xy = (p) => [left + 18 + p.x, top + 45 + p.y];
  for (const [points, ink, width] of [
    [curve, '#c7c7cc', 7],
    [path, pen, 2.4],
  ]) {
    c.beginPath();
    points.forEach((p, i) => (i ? c.lineTo(...xy(p)) : c.moveTo(...xy(p))));
    c.strokeStyle = ink;
    c.lineWidth = width;
    c.stroke();
  }
  for (let i = 0; i < path.length; i += 11) {
    c.beginPath();
    c.arc(...xy(path[i]), 3.8, 0, PI * 2);
    c.fillStyle = accent;
    c.fill();
  }
  line(left + 24, top + 380, left + 353, top + 380, '#9ba0b2');
  const graph = path.slice(1).map((z, i) => (distance(z, path[i]) * 220) / shape.length);
  c.beginPath();
  graph.forEach((value, k) => {
    const x = left + 24 + k * 1.5,
      y = top + 380 - 40 * value;
    if (!k) c.moveTo(x, y);
    else c.lineTo(x, y);
  });
  c.lineWidth = 2.4;
  c.strokeStyle = pen;
  c.stroke();
  bottom.push({
    label,
    peak: max(...graph),
    lengthRatio: average(graph),
    drift: average(resample(path, 128).path.map((p, j) => distance(p, shape.path[j]) / shape.length)),
  });
}
word('Moving pivots    /    shared pull and pressure', 38, 644, 'italic 36px Georgia');
word(
  'Each column uses the same endpoints. Changes in bending and pressure are enlarged for inspection.',
  39,
  684,
);
function strip(length) {
  const p = [];
  for (let k = 0; k < 10; k++) {
    const x = 6 + (k % 2) * 0.2,
      y = 7 + k * 1.23;
    for (let i = 0; i < 4; i++) p.push(x + (length * i) / 3, y - (0.012 * length * i) / 3);
    p.push(1.38, 0.47, 0);
  }
  return {
    count: p.length / 11,
    w: 1480,
    h: 880,
    box: [0, 0, 1, 1],
    margin: 0,
    points: Float32Array.from(p),
    layers: [{ name: 'Texture', end: p.length / 11 }],
  };
}
const cases = [];
for (const [j, [label, mode]] of [
  ['Independent', 'independent'],
  ['Motor memory', 'memory'],
  ['Wrist only', 'wrist'],
  ['Wrist and arm', 'arm'],
].entries()) {
  const left = 36 + j * 399;
  word(label, left + 5, 735, 'bold 25px Helvetica');
  for (const [row, len] of [11, 42, 154].entries()) {
    const top = 764 + row * 191;
    const art = strip(len),
      plan = planMotion(art, 1234 + row * 77),
      out = move(plan, mode);
    const a = art.points,
      b = out.art.points;
    panel(left, top, 384, 174);
    const drifts = [];
    for (let i = 0; i < b.length; i += 11) {
      const path = [];
      for (let q = i; q < i + 8; q += 2) {
        path.push(
          left + 30 + ((b[q] - 6) * 315) / len,
          top + 24 + (a[q + 1] - 7 + 0.012 * (a[q] - a[i])) * 10 + 31 * (b[q + 1] - a[q + 1]),
        );
      }
      c.beginPath();
      c.moveTo(...path.slice(0, 2));
      c.bezierCurveTo(...path.slice(2));
      c.strokeStyle = pen;
      c.lineWidth = 2.2;
      c.globalAlpha = min(1, max(0.12, 0.68 + 6 * (b[i + 9] - a[i + 9])));
      c.stroke();
      c.globalAlpha = 1;
      drifts.push(0.375 * (b[i + 3] + b[i + 5] - a[i + 3] - a[i + 5]));
    }
    word(((len * 245) / 1480).toFixed(1) + ' mm', left + 22, top + 163, '18px Helvetica', '#46516d');
    const mean = average(drifts);
    cases.push({
      mode,
      len,
      mean,
      spread: sqrt(average(drifts.map((v) => (v - mean) ** 2))),
      ...out.stats,
    });
  }
}
word('A correction inside one stroke', 38, 1380, 'italic 36px Georgia');
word(
  'Lateral deviation over time. Orange shows a projected miss. Blue shows a late correction toward the original endpoint.',
  38,
  1424,
);
panel(37, 1446, 1581, 163);
line(71, 1588, 1580, 1588, '#9da2aa');
for (let i = 0; i < 320; i++) {
  const t = i / 320,
    u = (i + 1) / 320;
  for (const [fn, ink] of [
    [(p) => p * p * (3 - 2 * p), accent],
    [correction, pen],
  ])
    line(72 + 1500 * t, 1588 - fn(t) * 117, 72 + 1500 * u, 1588 - fn(u) * 117, ink, 3);
}
const counts = [0, 1, 2, 3, 4, 5].map((j) => {
  const t = j / 5;
  return [t, minimumJerk(t), correction(t)];
});
const endpoint = {
  measurements: counts,
  peak: max(...Array.from({ length: 101 }, (_, i) => correction(i / 100))),
};
await writeFile(dir + '/movement.webp', await page.encode('webp', 96));
await writeFile(dir + '/movement.json', JSON.stringify(compact({ cases, bottom, endpoint }), null, 2));
console.log(dir);
