import { compare } from './proof-suite.mjs';
import { route } from './registration.mjs';
import { planMotion, move, grip } from '../src/engine/motor-plan.ts';
import { strict as assert } from 'node:assert';
const options = {
  Solo: 'independent',
  R012: 'memory',
  Right: 'right',
  Left: 'left',
  R046: 'wrist',
  R047: 'arm',
  Miss: 'miss',
  R048: 'correct',
  R049: 'fatigue',
  Together: 'linked',
};
function setup(input) {
  const plan = planMotion(input.base, input.settings.seed, input);
  return plan;
}
const trials = Object.fromEntries(
  Object.entries(options).map(([name, choice]) => [name, (_, plan) => move(plan, choice)]),
);
// A fixed exposure control isolates the mean pressure change from
// temporal drift, trajectory changes and the order of individual marks.
trials.Level = (_, plan) => {
  const base = plan.base,
    p = base.points;
  const tired = move(plan, 'fatigue').art.points;
  let original = 0,
    weighted = 0;
  for (let j = 0; j < base.count; j++) {
    if (plan.lock[j]) continue;
    const i = j * 11;
    const area = p[i + 8] * Math.hypot(p[i] - p[i + 6], p[i + 1] - p[i + 7]);
    original += p[i + 9] * area;
    weighted += tired[i + 9] * area;
  }
  const scale = original ? weighted / original : 1;
  const points = p.slice();
  for (let j = 0; j < base.count; j++) if (!plan.lock[j]) points[11 * j + 9] *= scale;
  return { art: { ...base, points }, stats: { scale } };
};
function measure({ input, name, shared, trial }) {
  const { points: p, layers } = trial.art,
    base = input.base.points;
  const direction = name === 'Right' ? 1 : name === 'Left' ? -1 : 0;
  assert.deepEqual(layers, input.base.layers);
  for (let j = 0, i = 0; j < shared.lock.length; j++, i += 11) {
    const fixed = shared.lock[j];
    assert.equal(p[i + 10], base[i + 10]);
    assert.equal(p[i + 8], base[i + 8]);
    if (fixed) for (let k = 0; k < 10; k++) assert.equal(p[i + k], base[i + k]);
    if (direction) {
      let flip = p[i] !== base[i] || p[i + 1] !== base[i + 1];
      if (flip)
        for (let k = 0; k < 8; k += 2) {
          assert.equal(p[i + k], base[i + 6 - k]);
          assert.equal(p[i + 1 + k], base[i + 7 - k]);
        }
    } else if (name !== 'Miss') for (const k of [0, 1, 6, 7]) assert.equal(p[i + k], base[i + k]);
  }
  return { grip: grip(shared, p, direction), route: route(trial.art) };
}
await compare(process.argv[2], trials, setup, { measure });
