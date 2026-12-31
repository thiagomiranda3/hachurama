// Run different path or rendering experiments against an inspected plate.
// Never expose the reference, crop annotations or ID to candidate code.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import {
  workspace,
  snapshot,
  inputFor,
  settings,
  directed,
  raster,
  verifyPage,
  digest,
} from './matching.mjs';
import { measurements, differences, average, compact } from './registration.mjs';
import { draw } from '../src/engine/draw.ts';
import { paint, svg } from '../src/engine/render.ts';

export async function compare(label, plans, setup, options = {}) {
  const { dir, records, finish, manifest } = await workspace(label);
  const frozen = await snapshot(dir);
  const proof = process.env.REVIEW_PROOF;
  assert.ok(proof, 'Supply the inspected folder with REVIEW_PROOF.');
  const variants = (process.env.TRIALS || Object.keys(plans).join(',')).split(',').filter(Boolean);
  assert.equal(new Set(variants).size, variants.length);
  for (const k of variants)
    assert.ok(Object.hasOwn(plans, k) && /^[a-zA-Z0-9-]+$/.test(k) && k !== 'Universal');
  const now = () => performance.now();
  for (const s of records) {
    const { w, h, pixels } = await inputFor(s);
    const art = directed(s, frozen.draw(pixels, w, h, settings), pixels, frozen.draw);
    const reference = raster(art, frozen.paint),
      data = reference.toBuffer('image/png');
    await verifyPage(proof, s, data);
    const goal = measurements(s, art, reference);
    const start = now(),
      base = draw(pixels, w, h, settings),
      baseMs = now() - start;
    assert.equal(base.count, art.count);
    assert.deepEqual(base.box, art.box);
    const pristine = digest(
      Buffer.from(base.points.buffer, base.points.byteOffset, base.points.byteLength),
    );
    const entry = {
      id: s.id,
      split: s.split,
      group: s.group,
      digest: s.digest,
      crop: s.crop,
      windows: s.windows,
      count: base.count,
      proofDigest: digest(data),
      target: differences(s, goal, goal),
      baseMs,
      results: [],
    };
    const input = { w, h, pixels, settings: { ...settings }, base };
    const prep = now(),
      shared = setup ? await setup(input, variants) : {};
    entry.prepMs = now() - prep;
    for (const name of ['Universal', ...variants]) {
      const t = now();
      const trial = name === 'Universal' ? { art: base } : await plans[name](input, shared);
      const planMs = now() - t;
      const pageArt = trial.art;
      assert.equal(pageArt.count, base.count);
      assert.deepEqual(pageArt.box, base.box);
      assert.equal(pageArt.points.length, 11 * base.count);
      assert.ok(pageArt.points.every(Number.isFinite));
      assert.equal(
        digest(Buffer.from(base.points.buffer, base.points.byteOffset, base.points.byteLength)),
        pristine,
        'Changed the control.',
      );
      const begin = now(),
        page = trial.render ? await trial.render(pageArt, 2400) : raster(pageArt, paint),
        paintMs = now() - begin;
      assert.equal(page.width, reference.width);
      assert.equal(page.height, reference.height);
      const bytes = page.toBuffer('image/png'),
        file = s.id + '-' + name + '.png';
      await writeFile(dir + '/' + file, bytes);
      const regions = differences(s, goal, measurements(s, pageArt, page));
      const detail = average(Object.keys(s.windows).map((k) => regions[k].mae));
      const row = {
        name,
        count: pageArt.count,
        file,
        sha256: digest(bytes),
        planMs,
        paintMs,
        regions,
        detail,
        stats: trial.stats,
      };
      if (options.measure)
        row.measurements = await options.measure({
          name,
          input,
          shared,
          trial,
          s,
          goal,
          art,
          page,
          reference,
        });
      if (process.env.MEASURE_SVG === '1' && !trial.render) {
        const timer = now();
        row.svgBytes = Buffer.byteLength(svg(pageArt, pageArt.nib === 'graphite' ? 'black' : 'blue'));
        row.svgMs = now() - timer;
      }
      row.peakKiB = process.resourceUsage().maxRSS;
      entry.results.push(compact(row));
      console.log(s.id, name, base.count, compact([regions.thumbnail.mae, detail, planMs, paintMs]));
    }
    manifest.studies.push(compact(entry));
  }
  await finish('comparisons');
}
