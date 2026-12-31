import assert from 'node:assert/strict';
import test from 'node:test';
import {
  encodeLook,
  decodeLook,
  lookOf,
  withLook,
  variations,
  maxLookBytes,
} from '../src/engine/look.ts';
import { defaults, decodeRecipe } from '../src/engine/settings.ts';
import { choices, profileVersion } from '../src/engine/profiles.ts';

const state = {
  settings: {
    ...defaults,
    quality: 'master',
    style: 'fine hatching',
    subject: 'animal',
    quiet: 0.7,
    scene: true,
    autoFrame: false,
    cx: 0.32,
    cy: 0.64,
    reach: 1.12,
    backgroundHints: [[0.6, 0.2, 1]],
    expression: true,
    crossing: 75,
    natural: true,
    contours: true,
    adaptive: true,
    surfaceLines: true,
    fringe: true,
    coat: true,
    finish: 'intense',
    instrument: 'gel',
    length: 1.32,
    detail: 0.6,
    ink: 1.14,
  },
  edits: [{ tool: 'protect', path: [0, 0, 0, 1, 1, 1, 1, 0], amount: 1, radius: 0.12 }],
  balance: { line: 133, hatch: 72, shade: 40 },
  hidden: ['Shadows'],
  color: 'sepia',
  gesture: { width: 1.1, pressure: 1, slant: 0.03, variation: 0.8 },
  penAmount: 54,
};

test('looks project an explicit small set of visual options without source data', () => {
  const text = encodeLook({
    ...state,
    name: 'scan.jpg',
    original: [57, 35],
    box: [],
    settings: { ...state.settings, annotations: 'private' },
  });
  assert.ok(Buffer.byteLength(text) < maxLookBytes);
  assert.doesNotMatch(
    text,
    /scan|private|hint|seed|gesture|penAmount|width|box|original|hidden|path|edits|quality|reach|scene|autoFrame|cx|cy/i,
  );
  const look = decodeLook(text);
  assert.deepEqual(look, lookOf(state));
  assert.equal(look.style.subject, 'animal');
  const target = {
    ...state,
    settings: { ...defaults, quality: 'high' },
    penAmount: 43,
    keep: true,
    edits: [],
    color: 'black',
    hidden: [],
    balance: { line: 10, hatch: 20, shade: 45 },
  };
  const result = withLook(target, look);
  assert.deepEqual(result.settings, { ...target.settings, ...look.style });
  assert.deepEqual(result.balance, state.balance);
  assert.equal(result.color, 'sepia');
  for (const k of ['penAmount', 'keep', 'gesture', 'hidden', 'edits'])
    assert.deepEqual(result[k], target[k]);
  assert.equal(encodeLook(result), text);
  assert.equal(variations(target).length, 3);
  assert.deepEqual(withLook(target, variations(target)[0]), target);
});

test('looks cannot undo an active expression guard or silently switch to continuous', () => {
  const portrait = { ...state, settings: { ...defaults, subject: 'person', expression: true } };
  const alternate = lookOf(state);
  alternate.style.expression = false;
  const next = withLook(portrait, alternate);
  assert.ok(next.settings.expression);
  assert.equal(next.settings.subject, 'person');
  assert.equal(next.settings.style, 'fine hatching');
  alternate.style.style = 'continuous';
  assert.throws(() => withLook(portrait, alternate), /expression/);
  assert.equal(withLook(state, alternate).settings.style, 'continuous');
});

test('complete look files reject unknown properties, wrong types, invalid choices and larger inputs', () => {
  const look = lookOf(state);
  for (const failure of [
    null,
    [],
    {},
    state,
    { ...look, version: 2 },
    { ...look, color: 'toString' },
    { ...look, color: ['black'] },
    { ...look, name: 'other' },
    { ...look, balance: { ...look.balance, extra: 42 } },
    { ...look, style: null },
    { ...look, style: { ...look.style, quiet: undefined } },
    ...[
      { scene: true },
      { cx: 0.5 },
      { crossing: 63 },
      { subject: 'thing' },
      { style: 1 },
      { coat: 'true' },
      { ink: 0.1 },
      { quiet: 1.1 },
      { adaptive: null },
      { quality: 'draft' },
      { ink: undefined },
    ].map((bad) => ({ ...look, style: { ...look.style, ...bad } })),
  ]) {
    assert.throws(() => decodeLook(JSON.stringify(failure)));
  }
  assert.throws(() => decodeLook(encodeLook(state) + ' '.repeat(maxLookBytes)));
  for (const [key, options] of Object.entries(choices)) {
    if (key === 'quality') continue;
    for (const value of options) {
      const file = { ...look, style: { ...look.style, [key]: value } };
      assert.deepEqual(decodeLook(JSON.stringify(file)), file);
    }
  }
});

test('settings from versions 1 through 3 stay readable and omit unrecognized edit fields', () => {
  const full = {
    ...state,
    version: 3,
    settings: { ...state.settings, profileVersion, color: state.color },
  };
  assert.deepEqual(decodeRecipe(JSON.stringify(full)), state);
  const legacy = {
    cx: 0.64,
    cy: 0.45,
    reach: 0.81,
    ink: 1,
    detail: 1.2,
    length: 1.1,
    scene: false,
    color: 'blue',
    seed: defaults.seed,
  };
  const first = decodeRecipe(JSON.stringify({ version: 1, settings: legacy }));
  assert.equal(first.settings.autoFrame, false);
  assert.equal(first.settings.subject, 'universal');
  assert.equal(first.settings.crossing, 0);
  assert.deepEqual(first.settings.backgroundHints, []);
  const second = decodeRecipe(JSON.stringify({ version: 2, settings: { ...legacy, autoFrame: true } }));
  assert.equal(second.settings.autoFrame, true);
  const extras = { ...full, edits: [{ ...state.edits[0], file: 'secret' }] };
  assert.deepEqual(decodeRecipe(JSON.stringify(extras)), state);
  for (const failure of [
    { version: 4 },
    { hidden: ['Unknown'] },
    { penAmount: 120 },
    { edits: [{}] },
    ...[
      { cx: 3 },
      { profileVersion: 2 },
      { expression: null },
      { backgroundHints: [[0, 0, 1]] },
      { crossing: 57 },
      { quality: 'slow' },
      { length: undefined },
      { style: 'other' },
    ].map((bad) => ({ settings: { ...full.settings, ...bad } })),
  ]) {
    assert.throws(() => decodeRecipe(JSON.stringify({ ...full, ...failure })));
  }
});
