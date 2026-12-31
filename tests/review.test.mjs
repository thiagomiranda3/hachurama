import test from 'node:test';
import assert from 'node:assert/strict';
import { subjectTips } from '../src/subject-tips.ts';
import { choices } from '../src/engine/profiles.ts';
import { trials } from '../lab/review.mjs';
import { reviewStudies } from '../lab/review-studies.mjs';
import { cases } from '../lab/cases.mjs';
import { catalog } from '../lab/catalog.mjs';

test('the independent set is disjoint, complete and never included in the default lab runs', () => {
  const all = catalog([...cases, ...reviewStudies]);
  assert.equal(all.length - cases.length, 9);
  const other = new Set(cases.map((c) => c.digest));
  for (const entry of reviewStudies) {
    assert.equal(entry.split, 'blind');
    assert.equal(other.has(entry.digest), false);
    assert.ok(entry.license.startsWith('CC0, '));
    assert.ok(entry.guides.length > 100);
    for (const guide of entry.guides) {
      assert.equal(guide.length, 11);
      assert.ok(guide.every(Number.isFinite));
      assert.ok(guide[8] > 0 && guide[9] >= 0 && guide[9] <= 1);
    }
    const rows = trials(entry.subject);
    assert.deepEqual(rows.Auto, { subject: 'auto' });
    for (const settings of Object.values(rows)) {
      assert.ok(choices.subject.includes(settings.subject));
      assert.ok(
        Object.values(settings).every((value) =>
          ['string', 'number', 'boolean'].includes(typeof value),
        ),
      );
      for (const key of [
        'file',
        'id',
        'region',
        'guides',
        'backgroundHints',
        'cx',
        'cy',
        'reach',
        'box',
        'ink',
        'seed',
      ])
        assert.ok(!Object.hasOwn(settings, key));
    }
  }
  assert.throws(() => trials('alert'));
});
test('subject notes cover all controls and report only the resolved automatic profile', () => {
  for (const subject of choices.subject) {
    const { caption, note } = subjectTips(subject);
    assert.ok(note.length > 30 && caption.length > 5);
    if (subject !== 'auto') {
      assert.deepEqual(subjectTips(subject, 'animal'), { caption, note });
      assert.equal(subjectTips('auto', subject).caption.toLowerCase(), 'auto chose ' + subject);
    }
  }
  assert.equal(subjectTips('auto').caption, 'How Auto chooses');
});
