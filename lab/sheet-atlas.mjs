// Physical patches are intentionally small. Recreate them from gestures.
// Report roughness, optical mass, movement and memory independently.
import { Sheet } from '../src/engine/tooth-map.ts';
import { Point, lead, grades } from '../src/engine/lead.ts';
import { line, knead, smudge, Stump } from '../src/engine/tooth-tools.ts';
import { createCanvas } from '@napi-rs/canvas';
import { average, compact } from './registration.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const { PI, max, min, ceil, hypot, sqrt, abs, round } = Math;
const label = process.argv[2];
assert.ok(label && /^[a-z0-9-]+$/i.test(label), 'Choose a new label.');
const dir = 'reports/' + label;
await mkdir(dir);
const start = performance.now();
const output = { images: [], tools: [], geometry: [], surface: [], errors: [], mechanics: [] };
const w = 352,
  h = 112,
  a = 0.025;
const fx = lead('5B');
function stats(g, pixels, entry, scale = 1) {
  const values = [];
  let dx = 0,
    dy = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const v = 1 - (0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2]) / 255;
    values.push(v);
    if (i % (4 * w)) dx += abs(pixels[i] - pixels[i - 4]) / 255;
    if (i >= w * 4) dy += abs(pixels[i] - pixels[i - 4 * w]) / 255;
  }
  const mean = average(values);
  output.images.push({
    ...entry,
    mean,
    white: average(values.map((v) => +(v < 0.035))),
    sd: sqrt(average(values.map((v) => (v - mean) ** 2))),
    crisscross: [dx / ((w - 1) * h), dy / (w * (h - 1))],
    pitch: g.pitch,
    scale,
    digest: createHash('sha256').update(pixels).digest('hex'),
    bytes: g.bytes,
  });
}
const gap = 18,
  cw = w + gap,
  ch = h + 43;
const canvas = createCanvas(4 * cw + gap, 14 * ch + 64);
const ct = canvas.getContext('2d');
ct.fillStyle = '#f2f0eb';
ct.fillRect(0, 0, canvas.width, canvas.height);
ct.fillStyle = '#1a243b';
ct.font = '24px Georgia';
ct.fillText('Hachurama   /   Graphite, pressure and paper', gap, 36);
ct.font = '15px Helvetica';
ct.fillText(
  'Original patch     8.8 × 2.8 mm    /    25 µm sampling unless indicated',
  canvas.width - 518,
  34,
);
let n = 0;
function panel(sheet, name, mode = 0, color = false) {
  const x = gap + cw * (n % 4),
    y = 78 + ch * Math.floor(n / 4);
  n++;
  const pixels = ct.createImageData(w, h);
  const data = pixels.data;
  for (let j = 0, i = 0; j < h; j++)
    for (let k = 0; k < w; k++, i += 4) {
      const rgb = color ? sheet.reflectance(k, j) : null;
      const v = rgb ? 0 : 1 - sheet.darkness(k, j, mode);
      for (let c = 0; c < 3; c++) data[i + c] = 255 * (rgb ? Math.pow(rgb[c], 1 / 2.2) : v);
      data[i + 3] = 255;
    }
  stats(sheet, data, { name });
  ct.fillText(name, x, y - 9);
  ct.putImageData(pixels, x, y);
}
function field(t, pressure, passes = 1, material = fx, where = () => true) {
  let sum = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (where(x, y)) for (let i = 0; i < passes; i++) sum += t.deposit(x, y, material, pressure);
  return sum;
}
const polish = (t, strength = 1, n = 2) => {
  for (let i = 0; i < n; i++)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) t.polish(x, y, strength);
};
function moments(t) {
  let mass = 0,
    cx = 0,
    cy = 0,
    blank = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = t.read(x, y).mass;
      mass += v;
      cx += x * v;
      cy += y * v;
      if (x > 194) blank += v;
    }
  return { mass, cx: (cx * t.pitch) / mass, cy: (cy * t.pitch) / mass, blank };
}
const audit = (before, after, lift = 0) => {
  const err = abs(before - after - lift) / max(1, before);
  assert.ok(err < 2e-10, String(err));
  output.errors.push(err);
};
for (const pressure of [0.28, 0.53, 0.85]) {
  for (const [pitch, angle, passes, title] of [
    [a, 0, 1, '1 pass'],
    [a, 0, 4, '4 passes'],
    [a, PI / 2, 4, '90°  /  4 passes'],
    [a * 0.5, 0, 4, '2× magnification  /  4 passes'],
  ]) {
    const t = new Sheet({ pitch, angle });
    field(t, pressure, passes);
    panel(t, 'Load ' + pressure + '    ·    ' + title);
  }
}
for (const n of [0, 1, 3, 6]) {
  const t = new Sheet();
  field(t, 0.44, 3);
  const mass = t.mass();
  polish(t, 0.82, n);
  audit(mass, t.mass());
  const delta = field(t, 0.75, 1, fx, (x, y) => y > h * 0.45 && y < h * 0.8);
  output.surface.push({ n, mass, delta, relief: t.read(10, 10).polish });
  panel(t, n + ' burnishing passes    ·    later graphite');
}
for (const n of [0, 1, 3, 6]) {
  const t = new Sheet();
  let added = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (hypot(x - 245, y - 50) < 18) continue;
      for (let i = 0; i < 3; i++) t.stain(x, y, [0.025, 0.23, 0.88], 0.59);
      for (let i = 0; i < n; i++) t.polish(x, y, 0.82);
      if (y > h * 0.45 && y < h * 0.8) added += t.stain(x, y, [1, 0.25, 0.01], 0.85);
    }
  assert.deepEqual(t.reflectance(245, 50), [1, 1, 1]);
  output.surface[n === 0 ? 0 : n === 1 ? 1 : n === 3 ? 2 : 3].color = added;
  panel(t, n + ' burnishing passes    ·    later pigment', 0, true);
}
for (const grade of grades) {
  const pencil = new Point(grade);
  const sheet = new Sheet();
  const one = field(sheet, 0.83, 1, pencil.lead, (x, y) => x < 100 && y < 16);
  const two = field(sheet, 0.83, 1, pencil.lead, (x, y) => x < 100 && y < 16);
  const fresh = 2 * pencil.contact(0, 0.8);
  pencil.advance(2000, 0.74);
  const after = 2 * pencil.contact(0, 0.8);
  pencil.turn(PI / 2);
  sheet.deposit(50, 32, pencil.lead, 1);
  output.mechanics.push({
    grade,
    lead: pencil.lead,
    first: one / 1600,
    next: two / 1600,
    fresh,
    after,
    volume: pencil.volume,
    rolled: 2 * pencil.contact(0, 0.8),
    indent: sheet.read(50, 32).dent,
  });
}
for (const grade of ['4H', 'HB', '2B', '6B']) {
  const t = new Sheet();
  const options = { tilt: 1 };
  for (let row = 0; row < 3; row++) {
    const pencil = new Point(grade);
    if (row) pencil.advance(550, 0.72);
    const y = 0.32 + row * 0.84;
    line(
      t,
      pencil,
      { x: 0.36, y, u: 8.4, v: y, pressure: 0.83 },
      { ...options, rotate: row === 2 ? PI : 0 },
    );
  }
  panel(t, grade + '    ·    fresh, worn, half-turn');
}
for (const pressure of [0.31, 0.48, 0.64, 0.92]) {
  const t = new Sheet(),
    s = new Sheet();
  const grooves = (x) => (x > 97 && x < 116) || (x > 167 && x < 187) || (x > 245 && x < 265);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (grooves(x)) t.impress(x, y, 0.97);
  const p = field(t, pressure, 4, fx, (x) => grooves(x));
  const q = field(s, pressure, 4, fx, (x) => grooves(x));
  field(t, pressure, 4, fx, (x) => !grooves(x));
  output.geometry.push({ pressure, ratio: p / q });
  panel(t, 'Indented    ·    crossing at ' + pressure);
}
function block(passes) {
  const t = new Sheet();
  field(
    t,
    0.77,
    passes,
    fx,
    (x, y) => x > 46 && x < 175 && y > 16 && y < 96 && (passes > 1 || x % 12 < 5),
  );
  return t;
}
for (const count of [1, 7]) {
  for (const [kind, delta] of [
    ['Before', 0],
    ['Short rub', 0.48],
    ['Long rub', 1.08],
    ['Return', -1.08],
  ]) {
    const t = block(count),
      old = moments(t);
    const moved = !delta
      ? 0
      : smudge(t, {
          x: delta < 0 ? 8 : 0.65,
          y: 1.4,
          u: delta < 0 ? 0.65 : 8,
          v: 1.4,
          pressure: 0.87,
          radius: abs(delta),
        });
    const now = moments(t);
    audit(old.mass, t.mass());
    if (delta) assert.ok((now.cx - old.cx) * delta > 0);
    output.tools.push({ kind, count, moved, centroid: now.cx - old.cx, carry: now.blank });
    panel(t, (count > 1 ? 'Dense' : 'Sparse') + '    ·    ' + kind);
  }
}

{
  const t = block(9);
  const before = t.mass(),
    tool = new Stump();
  panel(t, 'Stump    ·    starting patch');
  const first = tool.stroke(t, { x: 1.05, y: 1.4, u: 4.25, v: 1.4, pressure: 0.85, radius: 1.02 });
  audit(before, t.mass(), tool.load);
  panel(t, 'Stump    ·    pickup along patch');
  const second = tool.stroke(t, { x: 6.4, y: 1.4, u: 7.74, v: 1.4, pressure: 0.85, radius: 1.02 });
  audit(before, t.mass(), tool.load);
  assert.ok(second.pickup === 0 && second.release > 0);
  panel(t, 'Stump    ·    release on clear paper');
  const blank = new Sheet();
  const third = tool.stroke(blank, { x: 0.87, y: 1.4, u: 7.75, v: 1.4, pressure: 0.85, radius: 0.66 });
  audit(before, t.mass() + blank.mass(), tool.load);
  panel(blank, 'Stump    ·    carry to another sheet');
  output.tools.push({ kind: 'stump', before, first, second, third });
}
{
  const t = new Sheet();
  field(t, 0.8, 8);
  const before = t.mass(),
    initial = t.darkness(176, 55);
  let lifted = 0;
  const readings = [];
  for (let j = 0; j <= 6; j++) {
    if (j) lifted += knead(t, 4.4, 1.4, 1.26, 0.78);
    const center = t.darkness(176, 55);
    const grain = t.read(176, 55);
    audit(before, t.mass(), lifted);
    // The two flat reference operations both remove .78 of the
    // darkness each time over white. Only knockout leaves it clear.
    const left = 0.22 ** j;
    readings.push({
      j,
      center,
      lifted,
      white: initial * left,
      knockoutAlpha: left,
      whiteAlpha: 1,
      polish: grain.polish,
    });
    if ([0, 1, 2, 6].includes(j)) panel(t, 'Putty eraser    ·    ' + j + ' dabs');
  }
  output.tools.push({ kind: 'knead', before, readings });
}
for (const n of [2, 16]) {
  const t = new Sheet();
  for (let band = 0; band < 8; band++)
    field(t, 0.28 + 0.1 * band, n, fx, (x) => Math.floor(x / 44) === band);
  const before = t.mass();
  if (n === 16) polish(t, 0.9, 2);
  audit(before, t.mass());
  for (const gloss of [0, 1])
    panel(t, (n > 2 ? 'Compacted' : 'Matte') + '    ·    ' + (gloss ? 'fixed light' : 'flat'), gloss);
}
function breaks(seed, protect, newtons) {
  const t = new Sheet();
  const result = [];
  for (let i = 0; i < 6; i++) {
    const tip = new Point('5B', 0.116, seed + i * 37);
    const y = 0.3 + i * 0.44;
    const info = line(
      t,
      tip,
      { x: 0.3, y, u: 8.45, v: y - 0.078, pressure: 0.94 },
      { newtons, chip: true, protect },
    );
    result.push(info.skips);
  }
  return { t, result };
}
for (const [stress, protect, seed] of [
  [0.12, false, 42],
  [2.6, false, 42],
  [2.6, false, 777],
  [2.6, true, 42],
]) {
  const { t, result } = breaks(seed, protect, stress);
  assert.deepEqual(result, breaks(seed, protect, stress).result);
  output.tools.push({ kind: 'breaks', stress, protect, seed, result });
  panel(t, (protect ? 'Protected' : 'Chips') + '    ·    ' + stress + ' N    ·    seed ' + seed);
}
for (const passes of [1, 6])
  for (const push of [false, true]) {
    const t = block(passes),
      before = t.mass();
    const tip = new Point('4B', 0.36);
    let displaced = 0,
      added = 0;
    for (let i = 0; i < 4; i++) {
      const y = 0.54 + i * 0.59;
      const d = line(t, tip, { x: 0.57, y, u: 8.25, v: y + 0.25, pressure: 0.74 }, { push });
      displaced += d.displaced;
      added += d.deposited;
    }
    audit(before + added, t.mass());
    output.tools.push({ kind: 'shift', passes, push, before, displaced, added });
    panel(
      t,
      (passes > 1 ? 'Dense' : 'Sparse') + '    ·    ' + (push ? 'displacement' : 'no displacement'),
    );
  }
assert.equal(n, 56);
await writeFile(dir + '/patches.png', canvas.toBuffer('image/png'));
output.time = performance.now() - start;
output.peakKiB = process.resourceUsage().maxRSS;
output.maxError = Math.max(...output.errors);
await writeFile(dir + '/results.json', JSON.stringify(compact(output), null, 2) + '\n');
console.log(dir, n, output.time, output.peakKiB, output.maxError);
