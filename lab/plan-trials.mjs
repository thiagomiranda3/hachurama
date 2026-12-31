// Candidate stage. Run matched-proof first and inspect the pages.
import {
  workspace,
  snapshot,
  settings,
  inputFor,
  directed,
  verifyPage,
  raster,
  digest,
} from './matching.mjs';
import {
  measurements,
  differences,
  route,
  compact,
  turns,
  observedTurns,
  average,
} from './registration.mjs';
import { emphasizePortrait } from '../src/engine/emphasis.ts';
import { composePlan } from '../src/engine/page-plan.ts';
import { draw } from '../src/engine/draw.ts';
import { frameData, analyze } from '../src/engine/analysis.ts';
import { resolve } from '../src/engine/profiles.ts';
import { separate } from '../src/engine/background.ts';
import { estimate } from '../src/engine/expression.ts';
import { paint, svg } from '../src/engine/render.ts';
import { timeline } from '../src/engine/timeline.ts';
import { createCanvas } from '@napi-rs/canvas';
import { writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const variants = {
  R001: { breaks: true },
  R002: { masses: true },
  R003: { priority: true },
  R004: { axes: true },
  R005: { gestures: true },
  R006: { detail: true },
  Person: { studio: 0 },
  Studio: { studio: 1 },
  Emphasis: { priority: true, breaks: true, masses: settings.instrument !== 'colored pencil' },
  AllValues: { priority: true, breaks: true, masses: true },
  Focus: { priority: true, breaks: true, masses: true, detail: true },
  Stage: { priority: true, breaks: true, masses: true, detail: true, axes: true, gestures: true },
};
const defaults =
  settings.instrument === 'colored pencil'
    ? ['R001', 'R002', 'R003', 'AllValues', 'Emphasis', 'Person', 'Studio']
    : Object.keys(variants).filter((k) => k !== 'AllValues');
const requested = (process.env.TRIALS || defaults.join(',')).split(',');
assert.ok(
  requested.every((k) => Object.hasOwn(variants, k)) && new Set(requested).size === requested.length,
);
if (settings.instrument === 'colored pencil')
  assert.ok(
    requested.every((k) =>
      ['Person', 'Studio', 'Emphasis', 'AllValues', 'R001', 'R002', 'R003'].includes(k),
    ),
    'Choose pressure-only color trials.',
  );
const reviewed = process.env.REVIEW_PROOF;
assert.ok(reviewed, 'Choose the reviewed folder with REVIEW_PROOF.');
const { records, dir, manifest, finish } = await workspace(process.argv[2]);
const fixed = await snapshot(dir);
const now = () => performance.now();
for (const s of records) {
  const { w, h, pixels } = await inputFor(s);
  const art = directed(s, fixed.draw(pixels, w, h, settings), pixels, fixed.draw);
  const proof = raster(art, fixed.paint);
  const data = proof.toBuffer('image/png');
  await verifyPage(reviewed, s, data);
  const goal = measurements(s, art, proof);
  const t = now();
  const base = draw(pixels, w, h, settings);
  const drawMs = now() - t;
  assert.equal(art.count, base.count, 'The fixed underdrawing no longer matches the budget.');
  assert.deepEqual(art.box, base.box);
  const prep = now();
  const opts = resolve(pixels, w, h, settings);
  const frame = frameData(pixels, w, h, opts);
  const light = analyze(frame, opts);
  const face = estimate(pixels, w, h, frame.box, frame.w, frame.h);
  const estimateMs = now() - prep;
  const start = now();
  const matte = separate(pixels, w, h);
  const cutMs = now() - start;
  const result = {
    id: s.id,
    group: s.group,
    split: s.split,
    crop: s.crop,
    digest: s.digest,
    windows: s.windows,
    count: art.count,
    guides: s.guides.length,
    proofDigest: digest(data),
    proof: route(art),
    target: differences(s, goal, goal),
    confident: !!face,
    cut: !!matte,
    drawMs,
    estimateMs,
    cutMs,
    results: [],
  };
  const { w: W, h: H } = frame;
  for (const name of ['Universal', ...requested]) {
    const options = variants[name];
    const started = now();
    const plan =
      options?.studio !== undefined
        ? { art: draw(pixels, w, h, { ...settings, subject: 'person', emphasis: options.studio }) }
        : options
          ? composePlan(base, frame, light, { ...options, face, matte })
          : { art: base };
    const elapsed = now() - started;
    const candidate = plan.art;
    assert.equal(base.count, candidate.count);
    assert.deepEqual(base.layers, candidate.layers);
    assert.ok(candidate.points.every(Number.isFinite));
    if (name === 'Studio') assert.ok(candidate.emphasized !== undefined);
    if (name === 'Emphasis') {
      const copy = { ...base, points: base.points.slice() };
      emphasizePortrait(copy, frame, light, { face, matte });
      assert.ok(Buffer.from(copy.points.buffer).equals(Buffer.from(candidate.points.buffer)));
    }
    const stamp = now(),
      page = raster(candidate, paint);
    const paintMs = now() - stamp;
    const bytes = page.toBuffer('image/png');
    const file = s.id + '-' + name + '.png';
    await writeFile(dir + '/' + file, bytes);
    const regions = differences(s, goal, measurements(s, candidate, page));
    const keys = ['left', 'right', 'nose', 'smile'];
    const datum = {
      name,
      file,
      sha256: digest(bytes),
      stats: plan.stats,
      count: candidate.count,
      planMs: options?.studio !== undefined ? 0 : elapsed,
      totalDrawMs:
        options?.studio !== undefined ? elapsed : drawMs + (options ? elapsed + estimateMs + cutMs : 0),
      paintMs,
      route: route(candidate),
      regions,
      portrait: average(keys.map((k) => regions[k].mae)),
      displacement: average(keys.map((k) => regions[k].shift).filter((n) => n !== null)),
      missing: keys.filter((k) => regions[k].shift === null).length,
    };
    if (!options || options.axes) {
      datum.turns = turns(W, H, light, (x, y, p) => plan.field?.read(x, y).angle ?? light.flow[p]);
      datum.marks = observedTurns(candidate, frame, light);
    }
    if (options?.gestures) {
      const layers = candidate.layers;
      const seen = new Set(plan.runs.order);
      assert.equal(seen.size, base.count);
      const clock = timeline(candidate);
      assert.equal(clock(1), candidate.count);
      const surface = createCanvas(1, 1);
      let previous = 0;
      for (const stop of [0.21, 0.573, 0.85, 1]) {
        const end = clock(stop);
        paint(surface, candidate, 2400, 'blue', previous, end);
        previous = end;
      }
      assert.ok(bytes.equals(surface.toBuffer('image/png')), 'Seeking to the end changed the page.');
      datum.replay = true;
      // View incremental paint changes, including darker new contacts.
      const before = raster(base, paint)
        .getContext('2d')
        .getImageData(0, 0, page.width, page.height).data;
      const after = page.getContext('2d').getImageData(0, 0, page.width, page.height).data;
      let darkened = 0,
        changed = 0;
      for (let i = 0; i < after.length; i += 4) {
        const v = before[i + 1] - after[i + 1];
        darkened += Number(v >= 12);
        changed += Math.abs(v);
      }
      datum.overlap = {
        darkerFraction: (darkened * 4) / after.length,
        meanChange: (changed * 4) / (after.length * 255),
      };
      let from = 0;
      for (const { end } of layers) {
        for (let j = from; j < end; j++) {
          const prior = plan.runs.order[j];
          assert.ok(prior >= from && prior < end);
          if (plan.guarded[j] || base.points[11 * j + 10] === 3) assert.equal(prior, j);
        }
        from = end;
      }
    }
    if (process.env.MEASURE_SVG === '1') {
      const t = now();
      datum.svgBytes = Buffer.byteLength(svg(candidate));
      datum.svgMs = now() - t;
    }
    datum.peakKiB = process.resourceUsage().maxRSS;
    console.log(
      s.id,
      name,
      base.count,
      compact([regions.thumbnail.mae, datum.portrait, regions.foliage.mae, datum.displacement]),
    );
    result.results.push(datum);
  }
  manifest.studies.push(compact(result));
}
await finish('plans');
