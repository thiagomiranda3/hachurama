// A single independent assessment of the engine shipped in 3.29. No
// selection depends on an image identifier, a feature location or a score.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { catalog } from './catalog.mjs';
import { reviewStudies } from './review-studies.mjs';

export const engineVersion = '57d2a05c0da50b25febedb298aae814ba93e2fdd';
export const reviewHash = '4bddf2a15de0631346616530100853deb413ef1a684b61d8d4bc5b0005b051a9';
const methods = {
  Person: { expression: true },
  Animal: { coat: true, quiet: 1, fringe: true },
  Landscape: { coast: true },
  Architecture: { contours: true },
  Vehicle: { contours: true },
  Objects: { contours: true },
  Food: { crossing: 45 },
  Botanical: { crossing: 45 },
};
export function trials(subject) {
  const selected = subject.toLowerCase();
  assert.ok(Object.hasOwn(methods, subject));
  return {
    [subject]: { subject: selected },
    Auto: { subject: 'auto' },
    Tools: { subject: selected, ...methods[subject] },
    Surfaces: { subject: selected, adaptive: true, surfaceLines: true },
  };
}

export async function reserve(cases, manifest, proofMode, proofDir) {
  for (const k of [
    'fibers',
    'quiet',
    'guidance',
    'geometry',
    'expression',
    'lightTones',
    'fringe',
    'coat',
    'surfaceLines',
    'adaptive',
    'coast',
    'crossing',
    'contours',
    'balance',
  ])
    assert.ok(!manifest[k], 'Remove other lab settings for the review');
  assert.equal(manifest.quality, 'normal');
  assert.equal(manifest.style, 'realistic');
  assert.deepEqual(manifest.settings, { scene: true, seed: 928371 });
  const hash = createHash('sha256');
  for (const name of (await readdir('src/engine')).filter((f) => /\.ts$/.test(f)).sort())
    hash
      .update(name + '\0')
      .update(await readFile('src/engine/' + name))
      .update('\0');
  assert.equal(
    hash.digest('hex'),
    reviewHash,
    'Use the engine from ' + engineVersion + ' for these independent controls',
  );
  const entries = catalog([...cases, ...reviewStudies]).slice(cases.length);
  assert.ok(entries.every((e) => e.split === 'blind'));
  assert.deepEqual(new Set(entries.map((e) => e.subject)), new Set(Object.keys(methods)));
  const result = { entries, trials };
  if (!proofMode) {
    if (!proofDir)
      throw Error('Inspect all directed proofs first and pass the folder in REVIEW_PROOF.');
    const proof = JSON.parse(await readFile(join(proofDir, 'proof.json')));
    assert.equal(proof.review?.hash, reviewHash);
    assert.deepEqual(
      entries.map((e) => e.id),
      proof.studies.map((e) => e.id),
    );
    result.verify = async (study, canvas) => {
      const prior = proof.studies.find((e) => e.id === study.id);
      for (const k of ['crop', 'sourceCrop', 'region', 'digest', 'subject', 'split', 'group'])
        assert.deepEqual(study[k], prior[k], study.id + ' ' + k);
      const bytes = await readFile(join(proofDir, study.id + '-proof.png'));
      assert.ok(bytes.equals(canvas.toBuffer('image/png')), study.id + ' proof changed');
    };
  }
  manifest.review = { engineVersion, hash: reviewHash };
  return result;
}
