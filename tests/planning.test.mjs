import assert from 'node:assert/strict';
import test from 'node:test';
import { solveAxes } from '../src/engine/axis-field.ts';
import { planRuns } from '../src/engine/gesture-plan.ts';
import { composePlan, pinCurve } from '../src/engine/page-plan.ts';
import { emphasizePortrait } from '../src/engine/emphasis.ts';
import { timeline } from '../src/engine/timeline.ts';

function field(w = 128, h = 88) {
  const n = w * h,
    array = (fn) => Float32Array.from({ length: n }, (_, i) => fn(i % w, Math.floor(i / w)));
  const fine = array((x) => 0.34 + 0.17 * Math.sin(x * 0.031));
  const light = {
    flow: array(() => 0.31),
    angle: array(() => 0.31),
    fine,
    edge: array(() => 0.06),
    low: fine.slice(),
    mid: fine.map((t) => t - 0.004),
    fade: array(() => 1),
  };
  const frame = { w, h, n, mask: light.fade, raw: fine.slice() };
  return { frame, light };
}
function marks(list, width = 128, height = 88) {
  const points = Float32Array.from(
    list.flatMap(([x, y, dx = 9, dy = 0, ink = 1]) => [
      x,
      y,
      x + dx / 3,
      y + dy / 3,
      x + (dx * 2) / 3,
      y + (dy * 2) / 3,
      x + dx,
      y + dy,
      1.5,
      0.27,
      ink,
    ]),
  );
  return {
    points,
    count: list.length,
    w: width,
    h: height,
    margin: 0,
    box: [0, 0, 1, 1],
    layers: [{ name: 'Structure', end: list.length }],
  };
}
test('doubled angles respect fixed directions, axial symmetry and the global quadratic', () => {
  const { light } = field();
  for (let i = 1; i < light.flow.length; i += 2) {
    light.flow[i] += Math.PI;
    light.angle[i] += Math.PI;
  }
  const pins = [
    { x: 32, y: 32, radius: 7, angle: 1.36 },
    { x: 34, y: 32, radius: 0.25, angle: -0.81 },
  ];
  const out = solveAxes(128, 88, light, pins, 1);
  assert.ok(out.energy < out.energyBefore && out.residual < 2e-6);
  assert.ok(out.fixed.reduce((a, b) => a + b) > 135);
  assert.equal(out.read(32, 32).angle, 1.36);
  assert.equal(out.read(34, 32).angle, -0.81);
  assert.ok(Math.abs(out.read(112, 70).angle - 0.31) < 1e-4);
  for (let i = 0; i < out.x.length; i++)
    if (out.fixed[i]) {
      const phi = i === 34 + 32 * 128 ? -0.81 : 1.36;
      assert.ok(Math.abs(out.x[i] - Math.cos(2 * phi)) < 1e-6);
      assert.ok(Math.abs(out.y[i] - Math.sin(2 * phi)) < 1e-6);
    }
  assert.deepEqual(solveAxes(128, 88, light, pins, 1).x, out.x);
});
test('a value step blocks the influence of a direction brush', () => {
  const { light } = field();
  light.flow.fill(0);
  light.angle.fill(0);
  light.edge.fill(0);
  light.fine.fill(0.12);
  light.mid.fill(0.12);
  const pin = [{ x: 60, y: 42, radius: 3.3, angle: 0.68 }];
  const a = solveAxes(128, 88, light, pin, 1).read(64, 42);
  for (let i = 0; i < light.fine.length; i++) if (i % 128 >= 64) light.fine[i] = light.mid[i] = 0.82;
  const b = solveAxes(128, 88, light, pin, 1).read(64, 42);
  assert.ok(a.angle > 0.15 && Math.abs(b.angle) < 0.005);
});
test('gesture runs stop at layers, protected marks and paper and permute all metadata', () => {
  const list = [
    [4, 20],
    [42, 53],
    [13.12, 20],
    [22.22, 20],
    [31.26, 20],
    [35, 20, 9, 0, 3],
    [48, 48],
    [57.21, 48],
    [68, 48],
  ];
  const source = marks(list);
  source.nib = 'colored pencil';
  source.layers = [
    { name: 'Base', end: 7 },
    { name: 'Glaze', end: 9 },
  ];
  source.tipPressure = Float32Array.from(list, (_, i) => i / 9);
  source.toneMix = Float32Array.from(list, (_, i) => 1 - i / 11);
  const guard = new Uint8Array(list.length);
  guard[3] = 1;
  const saved = structuredClone(source);
  const out = planRuns(source, guard);
  assert.deepEqual(source, saved);
  assert.equal(out.stats.joins, 1);
  assert.deepEqual([...out.order], [0, 2, 1, 3, 4, 5, 6, 7, 8]);
  assert.equal(out.runs[1], 2);
  assert.equal(out.art.points[11], out.art.points[6]);
  assert.equal(out.art.points[12], out.art.points[7]);
  for (const [i, j] of out.order.entries()) {
    assert.equal(out.art.toneMix[i], source.toneMix[j]);
    assert.equal(out.art.tipPressure[i], source.tipPressure[j]);
  }
  assert.equal(timeline(out.art)(1), source.count);
  const diff = marks([
    [0, 5],
    [9.11, 5, 9, 0, 2],
  ]);
  diff.nib = 'colored pencil';
  assert.equal(planRuns(diff).stats.joins, 0);
});
test('fixed budgets respect even a fully peripheral protection stroke', () => {
  const { frame, light } = field(1376, 930);
  const pairs = Array.from({ length: 48 }, (_, i) => [i % 2 ? 612 + i : 21, 402 + i * 1.72]);
  const base = marks(pairs, 1376, 930);
  const protect = [{ x: 29, y: 414, radius: 16 }];
  const options = { detail: true, priority: true, breaks: true, masses: true, protect };
  const candidate = composePlan(base, frame, light, options);
  assert.ok(candidate.stats.protectedCount > 4);
  assert.ok(candidate.stats.moved > 0);
  assert.equal(base.count, candidate.art.count);
  for (let i = 0; i < base.points.length; i += 11) {
    const pinned = pinCurve(base.points, i, protect);
    assert.equal(pinned, pinCurve(candidate.art.points, i, protect));
    if (pinned) assert.deepEqual(candidate.art.points.slice(i, i + 11), base.points.slice(i, i + 11));
  }
  const changed = composePlan(base, frame, light, {
    detail: true,
    priority: true,
    breaks: true,
    masses: true,
  });
  assert.ok(changed.stats.moved >= candidate.stats.moved);
});
test('emphasis leaves independent highlights, a protected gaze and user layers unchanged', () => {
  const { frame, light } = field();
  const source = marks([
    [26, 40],
    [8, 6, 8, 0, 3],
    [114, 12],
    [100, 72],
  ]);
  source.layers = [
    { name: 'Structure', end: 3 },
    { name: 'Guide', end: 4 },
  ];
  const face = {
    left: { x: 30, y: 40 },
    right: { x: 74, y: 40 },
    mouth: { x: 53, y: 79 },
    confidence: 1,
  };
  const a = structuredClone(source);
  emphasizePortrait(a, frame, light, { face, amount: 0 });
  assert.deepEqual(a, source);
  emphasizePortrait(a, frame, light, { face, amount: 1 });
  assert.deepEqual(a.points.slice(0, 22), source.points.slice(0, 22));
  assert.deepEqual(a.points.slice(33), source.points.slice(33));
  assert.ok(a.points[31] < source.points[31]);
  assert.deepEqual(a.points.slice(22, 30), source.points.slice(22, 30));
});

import { draw } from '../src/engine/draw.ts';
import { decodeLook, encodeLook, withLook } from '../src/engine/look.ts';
import { decodeRecipe } from '../src/engine/settings.ts';
import { seriesSettings, seriesState, studioStart } from '../src/engine/series.ts';
import { swatch, w, h } from './warm-band.mjs';

test('portrait emphasis travels without a focus point, and legacy v1 looks stay off', () => {
  const r = studioStart();
  Object.assign(r.settings, {
    emphasis: 0.74,
    subject: 'person',
    cx: 0.14,
    cy: 0.79,
    scene: true,
    autoFrame: false,
  });
  const recipe = JSON.parse(seriesSettings(r));
  assert.equal(decodeRecipe(JSON.stringify(recipe)).settings.emphasis, 0.74);
  const look = JSON.parse(encodeLook(r));
  assert.equal(look.style.emphasis, 0.74);
  assert.equal(look.style.cx, undefined);
  const applied = withLook(studioStart(), decodeLook(JSON.stringify(look)));
  assert.equal(applied.settings.emphasis, 0.74);
  assert.equal(applied.settings.cy, 0.5);
  const series = seriesState(r, {
    frame: 'full',
    subject: 'person',
    quality: 'draft',
    includePen: false,
    expression: false,
  });
  assert.equal(series.settings.emphasis, 0.74);
  assert.deepEqual([series.settings.cx, series.settings.cy], [0.5, 0.5]);
  for (const wrong of [-1, '0', 1.01, null, true]) {
    recipe.settings.emphasis = look.style.emphasis = wrong;
    assert.throws(() => decodeRecipe(JSON.stringify(recipe)));
    assert.throws(() => decodeLook(JSON.stringify(look)));
  }
  delete recipe.settings.emphasis;
  delete look.style.emphasis;
  assert.equal(decodeRecipe(JSON.stringify(recipe)).settings.emphasis, 0);
  assert.equal(decodeLook(JSON.stringify(look)).style.emphasis, 0);
});
test('studio emphasis preserves stroke counts, cubic geometry, pigment indices and reversibility', () => {
  const pixels = swatch();
  for (const instrument of ['ballpoint', 'colored pencil']) {
    const options = { subject: 'person', scene: true, quality: 'draft', instrument };
    const base = draw(pixels, w, h, options);
    const create = (overrides = {}) => draw(pixels, w, h, { ...options, emphasis: 0.8, ...overrides });
    const result = create();
    assert.ok(Number.isInteger(result.emphasized));
    assert.deepEqual(result.layers, base.layers);
    assert.equal(result.count, base.count);
    let changed = 0;
    for (let i = 0; i < result.points.length; i++) {
      if (result.points[i] === base.points[i]) continue;
      assert.ok(i % 11 === 8 || i % 11 === 9);
      assert.notEqual(result.points[i - (i % 11) + 10], 3);
      changed++;
    }
    assert.ok(changed > 100);
    const same = (a, b) =>
      Buffer.from(a.points.buffer, a.points.byteOffset, a.points.byteLength).equals(
        Buffer.from(b.points.buffer, b.points.byteOffset, b.points.byteLength),
      );
    assert.ok(same(result, create()));
    assert.ok(same(base, create({ emphasis: 0 })));
    assert.ok(!same(result, create({ cx: 0.25, cy: 0.75, reach: 0.77 })));
    const uncertain = create({ expression: true });
    assert.equal(uncertain.emphasized, undefined);
    assert.ok(same(uncertain, create({ expression: true, emphasis: 0 })));
    assert.ok(same(create({ subject: 'universal' }), create({ subject: 'universal', emphasis: 0 })));
    assert.equal(create({ scene: false }).emphasized, undefined);
    assert.equal(create({ style: 'fine hatching' }).emphasized >= 0, true);
  }
});
