import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  minimumJerk,
  jerkSpeed,
  pulse,
  combine,
  divide,
  movements,
  project,
  bendSpeed,
  byCurvature,
} from '../src/engine/motion.ts';
import { timeline, sequence } from '../src/engine/timeline.ts';
import { tipState } from '../src/engine/hand-time.ts';
import {
  planMotion,
  move,
  evaluateMotion,
  grip,
  correction,
  strain,
} from '../src/engine/motor-plan.ts';
const close = (a, b, tol = 1e-8) => assert.ok(Math.abs(a - b) < tol, a + ' vs ' + b);
const xy = (x, y) => ({ x, y });
const point = (q, r, tol) => {
  close(q.x, r.x, tol);
  close(q.y, r.y, tol);
};
test('quintic timing starts and ends at rest and stops at a planned corner', () => {
  for (const t of [0, 1]) {
    assert.equal(minimumJerk(t), t);
    assert.equal(jerkSpeed(t), 0);
    close(jerkSpeed(t ? 1 - 1e-6 : 1e-6), 0);
  }
  for (let j = 1; j < 100; j++) {
    const t = j * 0.01,
      h = 1e-5;
    close((minimumJerk(t + h) - minimumJerk(t - h)) / (2 * h), jerkSpeed(t));
  }
  const right = divide([xy(0, 0), xy(1, 0), xy(1, 1)]);
  const v = movements(right, 100, 'quintic');
  point(v[50], xy(1, 0));
  assert.ok(v[49].x > 0.999 && v[51].y < 0.001);
  right.segments[0].corner = true;
  for (const trace of [movements(right, 100, 'pulse'), project(right, 100)]) {
    point(trace[50], xy(1, 0), 1e-5);
    assert.ok(trace.slice(0, 50).every((q) => Math.abs(q.y) < 1e-8));
  }
});
test('overlapping lognormal pulses integrate to their signed circular arcs', () => {
  const s = { a: xy(2, 4), b: xy(5, 7), start: 0.04, end: 0.65, bend: Math.PI / 2 };
  const fn = pulse(s);
  const t = 0.04 + 0.39 * 0.61,
    v = fn.read(t);
  close(fn.distance, (3 * Math.PI) / 2);
  close(
    Math.hypot(fn.read(t).vx, fn.read(t).vy),
    Math.max(
      ...Array.from({ length: 101 }, (_, j) => {
        const p = fn.read(t + (j - 50) * 0.003);
        return Math.hypot(p.vx, p.vy);
      }),
    ),
  );
  const h = 1e-5;
  close((fn.read(t + h).x - fn.read(t - h).x) / (2 * h), v.vx, 2e-4);
  close((fn.read(t + h).y - fn.read(t - h).y) / (2 * h), v.vy, 2e-4);
  const next = { a: s.b, b: xy(9, 2), bend: -1.43, start: 0.38, end: 1 };
  const at = combine([s, next]);
  point(at(0), s.a);
  point(at(1), next.b);
  close(at(0.53).vx, fn.read(0.53).vx + pulse(next).read(0.53).vx);
  const loop = divide(
    Array.from({ length: 201 }, (_, i) =>
      xy(Math.cos((Math.PI * i) / 100), Math.sin((Math.PI * i) / 100)),
    ),
  );
  assert.ok(loop.segments.length >= 3);
  point(movements(loop, 96, 'pulse')[96], xy(1, 0));
});
test('power timing compares curvature magnitudes, with bounded speed even at zero length', () => {
  close(bendSpeed(1) / bendSpeed(8), 2);
  close(bendSpeed(0), 1.82);
  close(bendSpeed(-1e6), 0.22);
  const q = divide([xy(2, 3), xy(2, 3)]);
  for (const curve of [
    byCurvature(q, 50),
    movements(q, 50, 'quintic'),
    movements(q, 50, 'pulse'),
    project(q, 50),
  ])
    for (const p of curve) point(p, xy(2, 3));
});
function swatch(n = 1200) {
  const p = [];
  for (let j = 0; j < n; j++) {
    const x = 5 + 13 * (j % 40),
      y = 7 + 3.12 * Math.floor(j / 40);
    const len = j < 0.8 * n ? 12 : j < 0.9 * n ? 55 : 164;
    p.push(
      x,
      y,
      x + 0.29 * len,
      y + 0.93,
      x + 0.72 * len,
      y + 0.55,
      x + len,
      y + 0.68,
      1.13,
      0.37,
      j === 42 ? 3 : 0,
    );
  }
  return {
    count: n,
    points: new Float32Array(p),
    w: 1480,
    h: 940,
    margin: 0,
    box: [0, 0, 1, 1],
    layers: [
      { name: 'Texture', end: n - 2 },
      { name: 'Guide', end: n },
    ],
  };
}
test('run memory lowers within-run variation and never modifies a fixed mark', () => {
  const art = swatch(),
    lock = new Uint8Array(art.count);
  lock[31] = 1;
  const plan = planMotion(art, 42, undefined, lock);
  const a = move(plan, 'memory'),
    b = move(plan, 'independent');
  assert.ok(a.stats.within > 320 && a.stats.between > 10);
  for (let k = 0; k < 3; k++) {
    assert.ok(a.stats.inside[k] < 0.5 * a.stats.outside[k]);
    assert.ok(a.stats.inside[k] < 0.5 * b.stats.inside[k]);
  }
  for (const name of [
    'memory',
    'independent',
    'fatigue',
    'arm',
    'wrist',
    'correct',
    'miss',
    'left',
    'right',
    'linked',
  ]) {
    const { art: q } = move(plan, name);
    for (const i of [31, 42, art.count - 2])
      assert.deepEqual(q.points.slice(i * 11, (i + 1) * 11), art.points.slice(i * 11, (i + 1) * 11));
    assert.equal(q.count, art.count);
    assert.ok(q.points.every(Number.isFinite));
  }
});
test('hand inclination keeps the original curve or reverses its controls exactly', () => {
  const a = swatch(),
    plan = planMotion(a, 42);
  const left = move(plan, 'left'),
    right = move(plan, 'right');
  assert.ok(left.stats.reversed > 900 && right.stats.reversed === 0);
  for (const curve of [left, right]) {
    const p = curve.art.points;
    for (let i = 0; i < p.length; i += 11) {
      const flipped = p[i] !== a.points[i];
      for (let k = 0; k < 8; k += 2)
        point(
          xy(p[i + k], p[i + k + 1]),
          xy(a.points[i + (flipped ? 6 - k : k)], a.points[i + (flipped ? 7 - k : k + 1)]),
        );
    }
  }
  const l = grip(plan, left.art.points, -1),
    r = grip(plan, right.art.points, 1);
  assert.ok(l.along > 0.99 && r.along > 0.99);
  assert.notEqual(l.pause, r.pause);
  assert.equal(l.blocked, r.blocked);
});
test('smooth larger pivots and corrective submovements keep endpoint geometry', () => {
  const a = swatch(),
    plan = planMotion(a, 61);
  const hand = move(plan, 'wrist'),
    arm = move(plan, 'arm'),
    fixed = move(plan, 'correct');
  assert.ok(arm.stats.shoulder > 80 && arm.stats.elbow > 80 && arm.stats.wrist > 800);
  assert.ok(hand.stats.elbow === 0 && hand.stats.shoulder === 0);
  assert.ok(arm.stats.maxDeviation <= 0.58 && fixed.stats.corrected > 0);
  assert.ok(correction(0.5) > 0);
  close(correction(1), 0);
  for (let i = 0; i < a.points.length; i += 11)
    for (const k of [0, 1, 6, 7])
      for (const q of [arm, hand, fixed]) assert.equal(q.art.points[i + k], a.points[i + k]);
});
test('fatigue is bounded by estimated session time and random access is exact', () => {
  const a = swatch(3600),
    plan = planMotion(a, 1925);
  assert.equal(strain(0), 0);
  assert.ok(strain(1500) > strain(180));
  assert.equal(strain(1e9), 1);
  for (const variant of ['memory', 'arm', 'fatigue', 'correct', 'linked']) {
    const all = move(plan, variant);
    const parts = a.points.slice();
    evaluateMotion(plan, variant, parts, 1090, 3240);
    evaluateMotion(plan, variant, parts, 0, 1090);
    evaluateMotion(plan, variant, parts, 3240);
    assert.deepEqual(all.art.points, parts);
  }
});
test('lift, contact, seek and sequence timing agree for every visible mark', async () => {
  const a = swatch(48);
  const history = timeline(a);
  const clock = timeline(a, true);
  const saved = JSON.parse(await sequence(a, 'blue', true).text());
  assert.equal(saved.durationModel, 'hand-v1');
  assert.equal(saved.version, 4);
  assert.equal(saved.columns.at(-1), 'liftSeconds');
  assert.equal(saved.seconds, clock.seconds);
  assert.notEqual(clock.seconds, history.seconds);
  assert.equal(history.lift, undefined);
  for (let i = 0; i < a.count; i++) {
    const duration = clock.time[i + 1] - clock.time[i],
      air = clock.lift[i];
    const t = Math.min(1, (clock.time[i] + 0.19 * duration) / clock.seconds);
    assert.equal(clock(t), i);
    assert.equal(saved.strokes[i].at(-1), air);
    assert.deepEqual(saved.strokes[i].slice(2, -1), [...a.points.slice(11 * i, 11 * (i + 1))]);
    assert.ok(air < duration);
    const p = tipState(a.points, i, 0, duration, air);
    assert.equal(p.air, air > 0);
    if (p.air) assert.equal(p.path, '');
    const end = tipState(a.points, i, duration, duration, air);
    point(end, xy(a.points[11 * i + 6], a.points[11 * i + 7]));
    assert.ok(end.path.startsWith('M') && !end.path.includes('NaN'));
  }
  const blank = timeline({ ...a, count: 0, points: new Float32Array() }, true);
  assert.equal(blank(1), 0);
});
test('parallel strokes share a pivot without a forced connection or clipped radius', () => {
  const measurements = [];
  for (const len of [11, 42, 154]) {
    const a = swatch(10);
    a.layers = [{ name: 'Shadows', end: a.count }];
    for (let j = 0; j < a.count; j++) {
      const y = 50 + j * 2;
      a.points.set([7, y, 7 + len / 3, y, 7 + (len * 2) / 3, y, 7 + len, y, 1.37, 0.32, 0], 11 * j);
    }
    const plan = planMotion(a, 823);
    assert.equal(plan.parallels, 9);
    assert.equal(grip(plan, a.points, 0).links, 0);
    const bow = (key) => {
      const p = move(plan, key).art.points;
      const d = Array.from({ length: a.count }, (_, j) => p[11 * j + 3] - p[11 * j + 1]);
      assert.ok(new Set(d).size > 5);
      return d.reduce((n, t) => n + Math.abs(t), 0) / d.length;
    };
    measurements.push(bow('arm') / bow('wrist'));
  }
  assert.ok(measurements[0] > 0.93 && measurements[1] < 0.59 && measurements[2] < 0.78);
});
