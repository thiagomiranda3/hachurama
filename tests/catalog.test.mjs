import test from 'node:test';
import assert from 'node:assert/strict';
import { catalog } from '../lab/catalog.mjs';
import { cases } from '../lab/cases.mjs';
import { profiles } from '../src/engine/profiles.ts';

test('every specialist has a registered study with provenance and a usable detail window', () => {
  const records = catalog(cases);
  for (const name of Object.keys(profiles))
    if (name !== 'universal') assert.ok(records.some((r) => r.subject.toLowerCase() === name));
  for (const study of records) {
    assert.match(study.source, /^https:/);
    assert.match(study.license, /CC0|Public domain/);
    const [x, y, w, h] = study.crop;
    assert.ok(Number.isFinite(study.pressure(x + w / 2, y + h / 2)), study.id);
    assert.ok(study.guides.length > 0);
    for (const guide of study.guides)
      assert.ok(guide.every(Number.isFinite), study.id + ' has a non-finite guide');
  }
});
test('crops from one source or scene must not cross splits', () => {
  const a = cases[0],
    b = cases.find((x) => x.split !== a.split);
  assert.throws(() => catalog([a, { ...b, group: a.group }]), /leakage/);
  assert.throws(() => catalog([a, { ...b, digest: a.digest }]), /leakage/);
});
test('a flattened, short or non-finite guide cannot enter a proof', () => {
  const a = cases[0];
  for (const guides of [[], a.guides[0], [[2, 3]], [[...a.guides[0].slice(0, 9), NaN]]])
    assert.throws(() => catalog([{ ...a, guides }]), /Invalid guide/);
});
