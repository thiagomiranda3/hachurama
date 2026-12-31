import { plates } from './pencil-plans.mjs';
import { proof as pencilProof } from './pencil-proof.mjs';
import { transversal } from './swell-metrics.mjs';
import { guided } from './guide-trials.mjs';
import { crossingAngles } from '../src/engine/crossing.ts';
import { lineBalance, validBalance } from '../src/engine/balance.ts';
import { visibleLayers } from '../src/engine/edits.ts';
import { fibers, exposure } from './fibers.ts';
import { blur } from '../src/engine/focus.ts';
import { locate } from '../src/engine/expression.ts';
import { optimize } from './geometry.mjs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { mkdir, readFile, writeFile, appendFile, readdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { draw } from '../src/engine/draw.ts';
import { profiles, styles, budgets } from '../src/engine/profiles.ts';
import { paint, svg } from '../src/engine/render.ts';
import { cases, assist } from './cases.mjs';
import { metrics } from './metrics.mjs';
const label = process.argv[2] || 'study';
if (!/^[a-z0-9-]+$/i.test(label)) throw Error('Choose an alphanumeric study name');
const hash = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
const dir = 'reports/' + hash + '-' + label + '-' + Date.now();
await mkdir(dir, { recursive: true });
const baseline = '049d6ff6b23895519050f40ad76d5c17cc84cf0e';
const snapshot = dir + '/study-engine';
await mkdir(snapshot);
for (const file of ['draw', 'framing', 'focus', 'render', 'types']) {
  const source = execFileSync('git', ['show', baseline + ':src/engine/' + file + '.ts']);
  await writeFile(snapshot + '/' + file + '.ts', source);
}
const { draw: original } = await import(pathToFileURL(snapshot + '/draw.ts'));
const { paint: paintOriginal } = await import(pathToFileURL(snapshot + '/render.ts'));
// Capture the actual code under test, including uncommitted candidates.
// A HEAD label alone cannot distinguish two iterations in one checkout.
const sourceHash = createHash('sha256');
for (const directory of ['src/engine', 'lab']) {
  for (const name of (await readdir(directory)).filter((file) => /\.(?:ts|mjs)$/.test(file)).sort()) {
    const file = directory + '/' + name;
    sourceHash
      .update(file + '\0')
      .update(await readFile(file))
      .update('\0');
  }
}
const sourceDigest = sourceHash.digest('hex');
const modified = Boolean(
  execFileSync('git', ['status', '--porcelain', '--', 'src/engine', 'lab'], {
    encoding: 'utf8',
  }).trim(),
);
const colored = process.env.PENCILS === '1';
if (colored && (!process.env.CASES || process.env.REVIEW === '1' || process.env.BLIND === '1'))
  throw Error('Name the directed color plates with CASES.');
if (colored) {
  for (const id of process.env.CASES.split(',')) {
    const entry = cases.find((s) => s.id === id);
    if (!entry || entry.split === 'blind' || !Object.hasOwn(plates, id))
      throw Error('No eligible directed color plate for ' + id);
  }
}
const compareAs = process.env.COMPARE_AS;
if (
  compareAs &&
  (!Object.hasOwn(profiles, compareAs) ||
    compareAs === 'universal' ||
    !process.env.CASES ||
    process.env.REVIEW === '1' ||
    process.env.BLIND === '1')
)
  throw Error('Choose an explicit subject with named, non-blind studies.');
const manifest = {
  compareAs,
  instrument: colored ? 'colored pencil' : undefined,
  hash,
  sourceDigest,
  modified,
  label,
  baseline,
  quality: process.env.QUALITY || 'normal',
  settings: { scene: true, seed: 928371 },
  fibers: process.env.FIBERS,
  style: process.env.STYLE ?? 'realistic',
  lightTones: process.env.LIGHT_TONES === '1' || undefined,
  expression: process.env.EXPRESSION === '1',
  geometry: process.env.GEOMETRY === '1',
  pattern: Number(process.env.PATTERN ?? 0) / 100,
  quiet: Number(process.env.QUIET ?? 0) / 100,
  balance: process.env.BALANCE ? JSON.parse(process.env.BALANCE) : undefined,
  guidance: process.env.GUIDANCE,
  crossing: Number(process.env.CROSSING ?? 0),
  contours: process.env.CONTOURS === '1',
  breakers: process.env.BREAKERS === '1' || undefined,
  coast: process.env.COAST === '1',
  fringe: process.env.FRINGE === '1',
  coat: process.env.COAT === '1',
  surfaceLines: process.env.MATERIALS === '1',
  adaptive: process.env.ADAPTIVE === '1' || process.env.MATERIALS === '1',
  studies: [],
};
if (manifest.guidance && !['guide', 'direction'].includes(manifest.guidance))
  throw Error('Unknown gesture');
if (!Number.isFinite(manifest.pattern) || manifest.pattern < 0 || manifest.pattern > 1)
  throw Error('Expected PATTERN between 0 and 100.');
if (!crossingAngles.includes(manifest.crossing)) throw Error('Unknown crossing angle');
if (manifest.balance !== undefined && !validBalance(manifest.balance))
  throw Error('Invalid line balance');
if (!styles.includes(manifest.style) || !Object.hasOwn(budgets, manifest.quality))
  throw Error('Unknown style or quality');
function crop(source, [x, y, w, h], width = w, height = h) {
  const c = createCanvas(width, height),
    ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, x, y, w, h, 0, 0, width, height);
  return c;
}
const pixels = (c) => c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
function map(c) {
  const rgba = pixels(c);
  return Float32Array.from(
    { length: rgba.length / 4 },
    (_, i) => 1 - (rgba[4 * i] * 0.34 + rgba[4 * i + 1] * 0.57 + rgba[4 * i + 2] * 0.09) / 255,
  );
}
async function save(c, id) {
  await writeFile(dir + '/' + id + '.png', c.toBuffer('image/png'));
}
const review =
  process.env.REVIEW === '1'
    ? await (
        await import('./review.mjs')
      ).reserve(cases, manifest, process.env.PROOF === '1', process.env.REVIEW_PROOF)
    : undefined;
if (review && process.env.CASES) throw Error('A review must include the full set.');
const compareFur =
  process.env.FUR === '1'
    ? await (await import('./fur-comparison.mjs')).compareFur(dir, manifest)
    : null;
for (const study of review?.entries ?? cases) {
  if (!review && study.split === 'blind' && process.env.BLIND !== '1') continue;
  if (process.env.CASES && !process.env.CASES.split(',').includes(study.id)) continue;
  const { id, file, region } = study;
  const subject = compareAs ? compareAs[0].toUpperCase() + compareAs.slice(1) : study.subject;
  const bytes = await readFile(file);
  const digest = createHash('sha256').update(bytes).digest('hex');
  if (digest !== study.digest) throw Error('Unexpected source file for ' + id);
  const originalPhoto = await loadImage(bytes);
  const photo = crop(originalPhoto, study.sourceCrop ?? study.crop, study.crop[2], study.crop[3]);
  const { width: w, height: h } = photo;
  const roi = [region[0] - study.crop[0], region[1] - study.crop[1], ...region.slice(2)];
  const darkness = map(photo);
  const regionEstimate = locate(darkness, w, h);
  const row = {
    regionEstimate,
    ...study,
    ...(compareAs ? { registeredSubject: study.subject, subject } : {}),
    sourceSize: [originalPhoto.width, originalPhoto.height],
    studyCropLoss:
      1 -
      ((study.sourceCrop?.[2] ?? w) * (study.sourceCrop?.[3] ?? h)) /
        (originalPhoto.width * originalPhoto.height),
    results: [],
  };
  manifest.studies.push(row);
  let fields;
  const method = manifest.fibers;
  if (method && !['exposure', 'tensor', 'smooth', 'tangent', 'lic', 'midpoint'].includes(method))
    throw Error('Unknown field variant');
  const experiment =
    method && ['Animal', 'Person'].includes(subject)
      ? {
          prepare: subject === 'Animal' ? exposure : undefined,
          finish:
            method === 'exposure'
              ? undefined
              : (points, fields, w, h, seed) =>
                  fibers(points, fields, w, h, method, seed, subject === 'Person'),
        }
      : undefined;
  const render = (options) =>
    draw(
      pixels(photo),
      w,
      h,
      { ...manifest.settings, ...options },
      undefined,
      manifest.geometry
        ? (value) => {
            fields = value;
          }
        : undefined,
      options.subject === 'universal' ? undefined : experiment,
    );
  const directed = pixels(photo);
  if (study.gamma)
    for (let i = 0; i < directed.length; i++)
      if (i % 4 !== 3) directed[i] = 255 * (directed[i] / 255) ** study.gamma;
  if (study.relief) {
    const high = Float32Array.from(
      { length: w * h },
      (_, i) => 0.34 * directed[i * 4] + 0.57 * directed[i * 4 + 1] + 0.09 * directed[i * 4 + 2],
    );
    const low = blur(high, w, h, 12);
    for (let i = 0; i < w * h; i++)
      for (let c = 0; c < 3; c++)
        directed[4 * i + c] += Math.max(-40, Math.min(40, (high[i] - low[i]) * study.relief));
  }
  // Hand masks are confined to the reference branch. Remove distractors before
  // estimating stroke directions so that a nearby fence cannot become whiskers.
  if (study.paper) {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const amount = study.paper(study.crop[0] + x, study.crop[1] + y);
        for (let c = 0; c < 3; c++) {
          const k = 4 * (x + y * w) + c;
          directed[k] = 255 - (255 - directed[k]) * amount;
        }
      }
  }
  const base = original(directed, w, h, manifest.settings);
  const reference = colored
    ? pencilProof(study, base, directed, manifest.settings.seed)
    : assist(study, base);
  const paintReference = colored ? paint : paintOriginal;
  if (process.env.PROOF === '1' || review || ((colored || compareFur) && process.env.REVIEW_PROOF)) {
    const c = createCanvas(reference.w * 2, reference.h * 2);
    paintReference(c, reference, 2400);
    if (process.env.PROOF === '1') {
      await save(c, id + '-proof');
      continue;
    }
    if (colored || compareFur) {
      const proof = await readFile(process.env.REVIEW_PROOF + '/' + id + '-proof.png');
      if (!proof.equals(c.toBuffer('image/png')))
        throw Error('Inspected proof changed for ' + id + '. Inspect it again.');
      row.proofDigest = createHash('sha256').update(proof).digest('hex');
      if (compareFur) {
        await compareFur(study, row, pixels(photo), c, reference);
        continue;
      }
    } else {
      await review.verify(study, c);
      row.methods = review.trials(subject);
    }
  }
  const images = [photo],
    zooms = [crop(photo, roi, roi[2] * 4, roi[3] * 4)];
  let target;
  for (const variant of ['assisted', 'universal', ...Object.keys(row.methods ?? { [subject]: true })]) {
    const start = performance.now();
    let art =
      variant === 'assisted'
        ? reference
        : render({
            instrument: manifest.instrument ?? 'ballpoint',
            style: variant === 'universal' ? 'realistic' : manifest.style,
            lightTones: variant !== 'universal' && manifest.lightTones,
            expression: variant !== 'universal' && manifest.expression,
            pattern: variant === 'universal' ? 0 : manifest.pattern,
            quiet: variant === 'universal' ? 0 : manifest.quiet,
            crossing: variant === 'universal' ? 0 : manifest.crossing,
            contours: variant !== 'universal' && manifest.contours,
            breakers: variant !== 'universal' && manifest.breakers,
            coast: variant !== 'universal' && manifest.coast,
            fringe: variant !== 'universal' && manifest.fringe,
            coat: variant !== 'universal' && manifest.coat,
            surfaceLines: variant !== 'universal' && manifest.surfaceLines,
            adaptive: variant !== 'universal' && manifest.adaptive,
            subject: variant.toLowerCase(),
            quality: process.env.QUALITY || 'normal',
            ...row.methods?.[variant],
          });
    if (variant === subject && manifest.balance) art = lineBalance(art, manifest.balance);
    let brush;
    if (variant === subject && manifest.guidance) {
      ({ art, brush } = guided(study, art, { pixels: pixels(photo), w, h }, manifest.guidance));
      console.log(id, JSON.stringify(brush));
    }
    let geometry;
    if (manifest.geometry && variant === subject) {
      const step = optimize(art, fields);
      geometry = { accepted: step.accepted, errors: step.errors, rolledBack: step.rolledBack };
      art = step.art;
    }
    fields = undefined;
    const elapsed = performance.now() - start;
    const canvas = createCanvas(1, 1);
    const painter = variant === 'assisted' ? paintReference : paint;
    painter(canvas, art, 2100);
    const ratio = 2100 / Math.max(art.w, art.h);
    const frame = [art.margin, art.margin, art.w - art.margin * 2, art.h - art.margin * 2].map(
      (x) => x * ratio,
    );
    const aligned = crop(canvas, frame, w, h);
    await save(aligned, id + '-' + variant + '-aligned');
    const zoom = crop(
      canvas,
      [
        frame[0] + (roi[0] * frame[2]) / w,
        frame[1] + (roi[1] * frame[3]) / h,
        (roi[2] * frame[2]) / w,
        (roi[3] * frame[3]) / h,
      ],
      roi[2] * 4,
      roi[3] * 4,
    );
    images.push(aligned);
    zooms.push(zoom);
    await save(canvas, id + '-' + variant);
    const value = map(aligned);
    target ??= value;
    const diff = createCanvas(w, h),
      ctx = diff.getContext('2d'),
      data = ctx.createImageData(w, h);
    for (let i = 0; i < value.length; i++)
      data.data.set(
        [Math.max(0, value[i] - target[i]) * 800, 0, Math.max(0, target[i] - value[i]) * 800, 255],
        4 * i,
      );
    ctx.putImageData(data, 0, 0);
    await save(diff, id + '-' + variant + '-error');
    const score = metrics(target, value, w, h);
    let fragments = 0;
    for (let i = 0; i < art.points.length; i += 11)
      fragments += Number(
        Math.hypot(art.points[i] - art.points[i + 6], art.points[i + 1] - art.points[i + 7]) < 5,
      );
    if (manifest.contours && variant === subject) {
      const outline = visibleLayers(
        art,
        art.layers.map((l) => l.name).filter((name) => name !== 'Edges'),
      );
      const canvas = createCanvas(1, 1);
      paint(canvas, outline, 2100);
      await save(canvas, id + '-outline');
      await save(crop(canvas, frame, w, h), id + '-outline-aligned');
    }
    let undercoat;
    if ((manifest.coat || manifest.fringe) && variant === subject) {
      const base = visibleLayers(art, ['Strands', 'Flyaways']);
      const plain = createCanvas(1, 1);
      paint(plain, base, 2100);
      const registered = map(crop(plain, frame, w, h));
      undercoat = {
        added: art.count - base.count,
        score: metrics(target, registered, w, h),
        photo: metrics(darkness, registered, w, h),
        change: metrics(registered, value, w, h),
      };
      await save(plain, id + '-undercoat');
    }
    row.results.push({
      undercoat,
      brush,
      variant,
      ...(review
        ? {
            resolved: art.subject,
            protected: art.protectedFace === undefined ? undefined : !!art.protectedFace,
          }
        : {}),
      geometry,
      elapsed: variant === 'assisted' ? null : elapsed,
      frame,
      crossings: art.crossings,
      breakers: art.breakers,
      transversal: transversal(art, study),
      seascape: art.seascape,
      foreground: art.foreground,
      patterned: art.patterned,
      box: art.box,
      cropLoss: 1 - (art.box[2] - art.box[0]) * (art.box[3] - art.box[1]),
      score,
      photo: metrics(map(photo), value, w, h),
      detail: metrics(map(zooms[1]), map(zoom), zoom.width, zoom.height),
      count: art.count,
      layers: art.layers,
      fragments,
      svgBytes: Buffer.byteLength(svg(art)),
      peakRSSKiB: process.resourceUsage().maxRSS,
      iterations: art.iterations,
      materialConfidence: art.materialConfidence,
      materialUse: art.materialUse,
      expressionConfidence: art.expressionConfidence,
    });
    console.log(id, variant, Math.round(elapsed), 'ms', art.count, 'strokes', score.mae.toFixed(5));
  }
  for (const [name, list] of [
    ['overview', images],
    ['detail', zooms],
  ]) {
    const width = 350,
      height = Math.round((width * list[0].height) / list[0].width),
      panel = createCanvas(width * list.length, height + 36),
      ctx = panel.getContext('2d');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, panel.width, panel.height);
    ctx.fillStyle = '#172365';
    ctx.font = '16px sans-serif';
    list.forEach((c, i) => {
      ctx.fillText(
        [
          'Photo',
          'Assisted',
          'Universal',
          (manifest.style === 'realistic' ? subject : subject + ' · ' + manifest.style) +
            (colored ? ' · pencils' : '') +
            (manifest.coat ? ' · strands' : '') +
            (manifest.balance ? ' · line balance' : '') +
            (manifest.guidance ? ' · ' + manifest.guidance : '') +
            (manifest.crossing ? ' · ' + manifest.crossing + '° crossing' : '') +
            (manifest.pattern ? ' · walls ' + Math.round(100 * manifest.pattern) + '%' : '') +
            (manifest.contours ? ' · connected edges' : '') +
            (manifest.coast ? ' · sea and sky' : '') +
            (manifest.breakers ? ' · breaking waves' : '') +
            (manifest.fringe ? ' · fur edge' : '') +
            (manifest.surfaceLines ? ' · materials' : ''),
          'Auto · ' + row.results[3]?.resolved,
          'Subject + tools',
          'Subject + surfaces',
        ][i],
        i * width + 12,
        23,
      );
      ctx.drawImage(c, i * width, 36, width, height);
    });
    await save(panel, id + '-' + name);
  }
}
if (!manifest.studies.length) throw Error('No matching studies. Blind controls require BLIND=1.');
if (compareFur) {
  await writeFile(dir + '/comparison.json', JSON.stringify(manifest, null, 2));
  console.log(dir);
  process.exit(0);
}
if (process.env.PROOF === '1') {
  await writeFile(dir + '/proof.json', JSON.stringify(manifest, null, 2));
  console.log(dir);
  process.exit(0);
}
manifest.summary = manifest.studies
  .map(({ subject, id, split, results }) => {
    const [, before, after] = results;
    const gain = after.detail.msSSIM - before.detail.msSSIM;
    return {
      subject,
      id,
      split,
      gain,
      photoGain: after.photo.msSSIM - before.photo.msSSIM,
      edgeGain: after.photo.fineEdgeF1 - before.photo.fineEdgeF1,
      recallGain: after.photo.recall - before.photo.recall,
      elapsed: after.elapsed,
      peakRSSKiB: after.peakRSSKiB,
      svgBytes: after.svgBytes,
      strokes: after.count,
    };
  })
  .sort((a, b) => a.gain - b.gain);
const summary =
  '<h2>Changes from Universal</h2><p>Sorted by detail similarity to the assisted drawing, worst first. The other three changes compare each rendering with the photograph. Peak memory is cumulative for this process.</p><table><thead><tr>' +
  [
    'Case',
    'Split',
    'Profile',
    'Detail MS-SSIM',
    'Photo MS-SSIM',
    'Edge F1',
    'Recall',
    'Engine (ms)',
    'Peak (MiB)',
    'SVG (MiB)',
    'Strokes',
  ]
    .map((label) => '<th>' + label + '</th>')
    .join('') +
  '</tr></thead><tbody>' +
  manifest.summary
    .map(
      (r) =>
        '<tr>' +
        [
          r.id,
          r.split,
          r.subject,
          r.gain.toFixed(5),
          r.photoGain.toFixed(5),
          r.edgeGain.toFixed(5),
          r.recallGain.toFixed(5),
          Math.round(r.elapsed),
          Math.round(r.peakRSSKiB / 1024),
          (r.svgBytes / 1048576).toFixed(2),
          r.strokes,
        ]
          .map((v) => '<td>' + v + '</td>')
          .join('') +
        '</tr>',
    )
    .join('') +
  '</tbody></table>';
await writeFile(dir + '/manifest.json', JSON.stringify(manifest, null, 2));
await writeFile(
  dir + '/index.html',
  '<!doctype html><html lang="en"><meta charset="utf-8"><title>Hachurama study</title><style>body{font:16px system-ui;margin:2rem auto;max-width:1400px;padding:0 1rem;color:#172365}img{max-width:100%}th,td{text-align:left;padding:8px;border-bottom:1px solid #ddd}table{border-collapse:collapse}</style><h1>' +
    label +
    '</h1><p>' +
    manifest.quality +
    ' · ' +
    manifest.style +
    ' · ' +
    hash +
    (modified ? ' with local changes' : '') +
    '</p><a href="manifest.json">Measurements</a>' +
    summary +
    manifest.studies
      .map(
        ({ id, subject }) =>
          '<h2>' +
          id +
          '</h2><img alt="Comparison" src="' +
          id +
          '-overview.png"><img alt="Detail" src="' +
          id +
          '-detail.png"><p>Inspect differences in <a href="' +
          id +
          '-universal-error.png">Universal</a> and <a href="' +
          id +
          '-' +
          subject +
          '-error.png">' +
          subject +
          '</a></p>',
      )
      .join('') +
    '</html>',
);
await appendFile(
  'reports/history.jsonl',
  JSON.stringify({
    dir,
    hash,
    sourceDigest,
    modified,
    label,
    quality: manifest.quality,
    style: manifest.style,
  }) + '\n',
);
console.log(dir);
