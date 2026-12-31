import { contactSheets } from './contact-sources.mjs';
import { sheets } from './scan-sources.mjs';
import { marks } from './mark-sources.mjs';
import { cases } from './cases.mjs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { basename } from 'node:path';

await mkdir('.local', { recursive: true });
for (const study of process.argv.includes('--contact')
  ? contactSheets
  : process.argv.includes('--marks')
    ? marks
    : process.argv.includes('--scans')
      ? sheets
      : process.argv.includes('--review')
        ? (await import('./review-studies.mjs')).reviewStudies
        : cases) {
  const name = basename(study.file);
  const root = 'https://upload.wikimedia.org/wikipedia/commons/';
  // Wikimedia stores file names in the first two levels of a content directory.
  const prefix = createHash('md5').update(name).digest('hex').slice(0, 2);
  const url =
    study.image ??
    (study.source.startsWith('https://commons.wikimedia.org/')
      ? root + prefix[0] + '/' + prefix + '/' + name
      : 'https://raw.githubusercontent.com/scikit-image/scikit-image/v0.24.0/skimage/data/' + name);
  let bytes = await readFile(study.file).catch((err) => {
    if (err.code !== 'ENOENT') throw err;
  });
  const exists = !!bytes;
  if (!exists) {
    if (!study.file.startsWith('.local/')) throw Error('Missing bundled sample');
    bytes = execFileSync('curl', ['--fail', '--silent', '--show-error', '--retry', '2', url], {
      maxBuffer: 72 * 1024 ** 2,
    });
  }
  if (createHash('sha256').update(bytes).digest('hex') !== study.digest)
    throw Error('Unexpected reference for ' + study.id);
  if (!exists) await writeFile(study.file, bytes, { flag: 'wx' });
  console.log(study.id, study.license, study.source);
}
