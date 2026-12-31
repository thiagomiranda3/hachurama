import assert from 'node:assert/strict';
import { draw } from '../src/engine/draw.ts';
import { softenHands } from '../src/engine/hand-light.ts';
import { porcelain } from '../src/engine/porcelain.ts';
import { compare } from './proof-suite.mjs';
import { resolve } from '../src/engine/profiles.ts';
import { analyze, frameData } from '../src/engine/analysis.ts';
import { estimate } from '../src/engine/expression.ts';
import { decompose } from '../src/engine/illumination.ts';
import { surface } from '../src/engine/surface.ts';
import { bendPasses } from '../src/engine/bending.ts';
import { observedTurns } from './registration.mjs';

function setup({ w, h, pixels, settings }, variants) {
  const opts = resolve(pixels, w, h, settings);
  const frame = frameData(pixels, w, h, opts),
    light = analyze(frame, opts);
  const face = estimate(pixels, w, h, frame.box, frame.w, frame.h);
  const input = decompose(pixels, w, h, frame.box);
  const raw = variants.some((v) => ['R007', 'R008', 'R032'].includes(v)) ? surface(input, false) : null;
  const field = surface(input, true);
  return { frame, light, plan: { input, field, face }, raw };
}
const move =
  (kind, split = false) =>
  ({ base }, { frame, light, plan, raw }) =>
    bendPasses(base, frame, light, split ? plan : { ...plan, field: raw }, kind, split);
const clone = (base) => ({
  ...base,
  points: base.points.slice(),
  tipPressure: base.tipPressure?.slice(),
  toneMix: base.toneMix?.slice(),
});
const hands =
  (a, b) =>
  ({ base }, { plan, frame, light }) => {
    const art = clone(base);
    return { art, stats: softenHands(art, frame, light, plan.input, plan.face, a, b) };
  };
const trials = {
  P21: hands(true, true),
  Texture: hands(true, false),
  Relief: hands(false, true),
  P22: ({ base, settings }, { plan }) => {
    const art = clone(base);
    return { art, stats: porcelain(art, plan.input, settings.seed) };
  },
  R007: move('normal'),
  R008: move('principal'),
  R032: move('isophote'),
  R009: move('isophote', true),
};
const measure = ({ trial, shared, input, name }) => {
  const result = {
    turns: observedTurns(trial.art, shared.frame, shared.light),
    face: !!shared.plan.face,
  };
  assert.deepEqual(trial.art.layers, input.base.layers);
  const form = name === 'P21' ? 'hands' : name === 'P22' ? 'vessels' : undefined;
  if (form && process.env.STUDIO === '1') {
    const started = performance.now();
    const current = draw(input.pixels, input.w, input.h, { ...input.settings, form });
    result.studioMs = performance.now() - started;
    assert.equal(current.formPass?.kind, form);
    for (const key of ['points', 'tipPressure', 'toneMix']) {
      const source = current[key],
        ref = trial.art[key];
      if (source === undefined) assert.equal(ref, undefined);
      else
        assert.ok(
          Buffer.from(source.buffer, source.byteOffset, source.byteLength).equals(
            Buffer.from(ref.buffer, ref.byteOffset, ref.byteLength),
          ),
          'Different studio ' + key,
        );
    }
  }
  return result;
};
await compare(process.argv[2], trials, setup, { measure });
