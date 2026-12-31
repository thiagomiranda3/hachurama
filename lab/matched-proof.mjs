// Stage one. Inspect these pages and registered details before trying any
// automatic variants. No candidate or general-purpose drawing is displayed.
import { workspace, snapshot, inputFor, directed, raster, digest, settings } from './matching.mjs';
import { writeFile } from 'node:fs/promises';
const { records, dir, manifest, finish } = await workspace(process.argv[2]);
const frozen = await snapshot(dir);
for (const study of records) {
  const { w, h, pixels } = await inputFor(study);
  const drawing = directed(study, frozen.draw(pixels, w, h, settings), pixels, frozen.draw);
  const data = raster(drawing, frozen.paint).toBuffer('image/png');
  await writeFile(dir + '/' + study.id + '-proof.png', data);
  manifest.studies.push({ ...study, proofDigest: digest(data), count: drawing.count });
  console.log(study.id, drawing.count, 'marks', study.guides.length, 'hand-directed');
}
await finish('proof');
