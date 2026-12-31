// Re-read registered PNGs. A separate thumbnail measurement prevents a
// face from passing solely because its page has more empty space.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { pencilAnimals } from './fur-color.mjs';

const mean = (values) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);
const round = (x) => (x === null ? null : Math.round(x * 1e5) / 1e5);
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const norms = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const input = process.argv.slice(2);
if (!input.length) throw Error('Name the folders of inspected fur comparisons.');
const rows = [],
  checked = new Set();
let digestKey;
for (const folder of input) {
  const run = JSON.parse(await readFile(folder + '/comparison.json', 'utf8'));
  const { settings, frame } = run.fur;
  const key = [run.fur.version, run.sourceDigest, settings.seed, settings.quality, settings.style].join(
    '/',
  );
  digestKey ??= key;
  assert.equal(key, digestKey, 'Use drawings from a single version and seed.');
  for (const {
    id,
    results,
    digest: hash,
    windows,
    crop: [, , w, h],
  } of run.studies) {
    const spec = pencilAnimals.find((a) => a.id === id);
    assert.equal(hash, spec.digest);
    assert.deepEqual(windows, spec.windows);
    const images = Object.fromEntries(results.map((r) => [r.label, r]));
    if (images.Universal && images.oldUniversal)
      assert.equal(images.oldUniversal.sha256, images.Universal.sha256);
    if (frame === 'scene') assert.equal(images.oldAnimal.sha256, images.Animal.sha256);
    const measure = async (r) => {
      assert.equal(r.file, id + '-' + r.label + '.png');
      const bytes = await readFile(folder + '/' + r.file);
      assert.equal(digest(bytes), r.sha256);
      const photo = await loadImage(bytes);
      const f = (2400 * 1376) / 1480 / Math.max(w, h),
        p = (2400 * 52) / 1480;
      const reduction = (rectangle, side) => {
        const [x, y, a, b] = rectangle;
        const k = side / Math.max(a, b);
        const dest = createCanvas(Math.round(k * a), Math.round(k * b)),
          ctx = dest.getContext('2d');
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(photo, p + x * f, p + y * f, a * f, b * f, 0, 0, dest.width, dest.height);
        const rgb = ctx.getImageData(0, 0, dest.width, dest.height).data;
        return Float32Array.from(
          { length: rgb.length / 4 },
          (_, i) => 1 - (0.31 * rgb[4 * i] + 0.58 * rgb[4 * i + 1] + 0.11 * rgb[4 * i + 2]) / 255,
        );
      };
      return {
        small: reduction([0, 0, w, h], 128),
        features: Object.fromEntries(
          Object.entries(windows).map(([name, rect]) => [name, reduction(rect, 120)]),
        ),
      };
    };
    const proof = images.proof,
      goal = await measure(proof);
    for (const r of results.slice(1)) {
      const family = [settings.instrument, frame, r.label].join('/');
      const unique = family + '/' + id;
      assert.ok(!checked.has(unique), 'Duplicate trial ' + unique);
      checked.add(unique);
      const actual = await measure(r);
      const mae = (a, b) => a.reduce((total, v, i) => total + Math.abs(v - b[i]), 0) / a.length;
      const features = Object.keys(windows).filter((k) =>
        ['eye', 'far', 'nose', 'tongue', 'orange'].includes(k),
      );
      const displacement = features.map((k) =>
        r.centers[k] && proof.centers[k] ? norms(r.centers[k], proof.centers[k]) : null,
      );
      const local = features.map((k) => mae(actual.features[k], goal.features[k]));
      rows.push({
        family,
        id,
        frame: r.frame,
        page: round(mae(actual.small, goal.small)),
        landmark: round(mean(local)),
        shift: round(mean(displacement.filter((x) => x !== null))),
        missing: displacement.filter((x) => x === null).length,
        rim: round(Math.abs(r.rim.mean - proof.rim.mean)),
        tail: round(Math.abs(r.tail.mean - proof.tail.mean)),
        count: r.count,
        proof: proof.count,
        drawMs: r.drawMs,
        paintMs: r.paintMs,
        svgBytes: r.svgBytes,
        peakKiB: r.processHighWaterKiB,
        layers: r.layers?.map((l) => l.name),
        coverage: round(r.interior.mean),
      });
    }
  }
}
const summary = [];
for (const family of [...new Set(rows.map((r) => r.family))]) {
  const trials = rows.filter((r) => r.family === family);
  const worst = trials.reduce((a, b) => (a.landmark > b.landmark ? a : b));
  const avg = (k) => round(mean(trials.map((t) => t[k]).filter(Number.isFinite)));
  summary.push({
    family,
    n: trials.length,
    portraits: trials.filter((r) => r.frame === 'isolated').length,
    worst: worst.id,
    missing: trials.reduce((s, t) => s + t.missing, 0),
    ...Object.fromEntries(
      [
        'page',
        'landmark',
        'shift',
        'rim',
        'tail',
        'count',
        'proof',
        'drawMs',
        'paintMs',
        'svgBytes',
      ].map((k) => [k, avg(k)]),
    ),
    peakKiB: Math.max(...trials.map((t) => t.peakKiB)),
  });
}
console.log(JSON.stringify({ version: digestKey, summary, rows }, null, 2));
