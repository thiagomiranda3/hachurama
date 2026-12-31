import { createCanvas, loadImage } from '@napi-rs/canvas';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { cpus } from 'node:os';
import { execFileSync } from 'node:child_process';
import { draw } from '../src/engine/draw.ts';
import { paint, svg } from '../src/engine/render.ts';
import { budgets } from '../src/engine/profiles.ts';

const img = await loadImage(await readFile('public/chelsea.png'));
const canvas = createCanvas(img.width, img.height),
  ctx = canvas.getContext('2d');
ctx.drawImage(img, 0, 0);
const pixels = ctx.getImageData(0, 0, img.width, img.height).data;
const output = {
  cpu: cpus()[0].model,
  node: process.version,
  hash: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  source: 'Chelsea',
  runs: [],
};
const clock = () => performance.now();
for (const [quality, [side, cap]] of Object.entries(budgets)) {
  const start = clock(),
    stages = [];
  const art = draw(pixels, img.width, img.height, { scene: true, seed: 928371, quality }, (stage) =>
    stages.push({ stage, time: clock() - start }),
  );
  const end = clock();
  paint(canvas, art, 1850);
  const rendered = clock();
  const bytes = Buffer.byteLength(svg(art)),
    compact = clock();
  const fullBytes = Buffer.byteLength(svg(art, 'blue', true)),
    full = clock();
  const results = {
    quality,
    side,
    cap,
    stages,
    iterations: art.iterations,
    count: art.count,
    engineMs: end - start,
    previewMs: rendered - end,
    compactMs: compact - rendered,
    fullMs: full - compact,
    bytes,
    fullBytes,
    peakKiB: process.resourceUsage().maxRSS,
  };
  output.runs.push(results);
  console.log(
    quality,
    art.count,
    art.iterations.length ? art.iterations.length - 1 : 0,
    ...[
      results.engineMs,
      results.previewMs,
      results.compactMs,
      results.fullMs,
      bytes / 1048576,
      fullBytes / 1048576,
    ].map(Math.round),
  );
}
await mkdir('reports', { recursive: true });
await writeFile('reports/bench-' + Date.now() + '.json', JSON.stringify(output, null, 2));
