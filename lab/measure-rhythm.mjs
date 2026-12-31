import { traces } from './pen-traces.mjs';
import { distance, resample, divide, movements, byCurvature, project } from '../src/engine/motion.ts';
import { average, compact } from './registration.mjs';
import { writeFile, mkdir } from 'node:fs/promises';
import { strict as assert } from 'node:assert';
const { min, max, abs, sqrt, hypot, round, log } = Math;
const label = process.argv[2],
  set = process.argv[3];
assert.ok(/^[a-zA-Z0-9-]+$/.test(label ?? '') && ['check', 'study'].includes(set));
const start = performance.now();
const dir = 'reports/' + label;
await mkdir(dir);
const records = await traces(set);
const by = (a, fn) => average(a.map(fn));
const all = [],
  slope = [],
  runs = [];
function summary(rows) {
  const mean = {};
  for (const k in rows[0]) if (typeof rows[0][k] === 'number') mean[k] = by(rows, (z) => z[k]);
  return { n: rows.length, ...mean };
}
function peaks(v) {
  const mx = max(...v);
  const result = v
    .map((_, j) => j)
    .filter((j) => j && j < v.length - 1 && v[j] > mx * 0.25 && v[j] > v[j - 1] && v[j] >= v[j + 1]);
  result.sort((a, b) => v[b] - v[a] || a - b);
  const pick = [];
  const prominence = (i, sign) => {
    let low = v[i];
    for (let j = 1; j <= Math.ceil(v.length * 0.13); j++) {
      const x = v[i + j * sign] ?? 0;
      if (x > v[i] + 1e-4) break;
      low = min(low, x);
    }
    return (v[i] - low) / mx;
  };
  for (const j of result) {
    if (
      min(prominence(j, 1), prominence(j, -1)) > 0.055 &&
      pick.every((k) => abs(k - j) > v.length * 0.077)
    )
      pick.push(j);
  }
  return pick.length ? pick : [v.indexOf(mx)];
}
function profile(path, len) {
  const vx = [],
    vy = [],
    n = path.length - 1;
  for (let k = 0; k < n; k++) {
    vx.push(((path[k + 1].x - path[k].x) * n) / len);
    vy.push(((path[k + 1].y - path[k].y) * n) / len);
  }
  const speed = vx.map((a, i) => hypot(a, vy[i]));
  // Common 5-sample binomial filter before differentiating all traces.
  const smooth = speed.map((_, i) =>
    [1, 4, 6, 4, 1].reduce((s, w, k) => s + (w * (speed[i + k - 2] ?? 0)) / 16, 0),
  );
  const high = peaks(smooth);
  const change = (i) => hypot(vx[i] - (vx[i - 1] ?? 0), vy[i] - (vy[i - 1] ?? 0));
  const jerk = vx.map(
    (x, i) =>
      ((vx[i - 1] ?? 0) - 2 * x + (vx[i + 1] ?? 0)) ** 2 +
      ((vy[i - 1] ?? 0) - 2 * vy[i] + (vy[i + 1] ?? 0)) ** 2,
  );
  return {
    smooth,
    high,
    peak: smooth[high[0]],
    jerk: sqrt(average(jerk)) * n * n,
    join: max(...vx.map((_, i) => change(i))),
    vx,
    vy,
  };
}
function split(path) {
  const cum = [0];
  for (let j = 1; j < path.length; j++) cum.push(cum.at(-1) + distance(path[j - 1], path[j]));
  const timeAt = (f) => {
    const z = f * cum.at(-1);
    let k = 1;
    while (cum[k] < z && k < cum.length - 1) k++;
    return k - 1 + (z - cum[k - 1]) / max(1e-10, cum[k] - cum[k - 1]);
  };
  return Array.from({ length: 8 }, (_, k) => timeAt((k + 1) / 8) - timeAt(k / 8));
}
const plans = {
  Uniform: (s, n) => byCurvature(s, n, 0),
  Linear: (s, n) => movements(s, n, 'linear'),
  Minimum: (s, n) => movements(s, n, 'quintic'),
  Power: (s, n) => byCurvature(s, n),
  Sigma: (s, n) => movements(s, n, 'pulse'),
  Follow: (s, n) => project(s, n, 0),
  Balanced: (s, n) => project(s, n, 0.33),
  Restrained: (s, n) => project(s, n, 0.58),
  SoftPower: (s, n) => byCurvature(s, n, 0.2),
  Overlap: (s, n) => movements(s, n, 'pulse', { overlap: 0.83, power: 0.83, peak: 0.418, sigma: 0.4 }),
  Rounded: (s, n) =>
    movements(s, n, 'pulse', { overlap: 0.67, power: 0.75, peak: 0.452, sigma: 0.355 }),
};
for (const { points, i, key, dt } of records) {
  const n = points.length - 1;
  const shape = divide(points),
    length = shape.length;
  const ref = profile(points, length);
  const direct = distance(points[0], points.at(-1)) / length;
  const curvature = (i) => {
    const a = points[i - 2],
      b = points[i],
      c = points[i + 2];
    return (
      (2 * abs((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x))) /
      max(1e-12, distance(a, b) * distance(b, c) * distance(a, c))
    );
  };
  const actual = split(points);
  const measures = [];
  for (let k = 3; k < n - 3; k++) {
    const v = ref.smooth[k],
      r = curvature(k) * length;
    if (v > 0.12 && r > 0.035 && r < 140) measures.push([log(r), log(v)]);
  }
  const mx = by(measures, (m) => m[0]),
    my = by(measures, (m) => m[1]);
  const exponent =
    by(measures, (m) => (m[0] - mx) * (m[1] - my)) /
    max(
      1e-8,
      by(measures, (m) => (m[0] - mx) ** 2),
    );
  const area = shape.curvature.reduce((z, p) => z + abs(p) / 3, 0);
  const kind = direct < 0.32 && area > 4.6 ? 'Loop' : direct > 0.46 ? 'Direct' : 'Other';
  slope.push({
    i,
    key,
    kind,
    direct,
    seconds: n * dt,
    exponent,
    area,
    segments: shape.segments.length,
    peak: ref.peak,
    peaks: ref.high.length,
    jerk: ref.jerk,
    join: ref.join,
  });
  for (const [name, fn] of Object.entries(plans)) {
    const t = performance.now();
    const path = fn(shape, n);
    const ms = performance.now() - t;
    assert.ok(distance(points.at(-1), path.at(-1)) < 1e-6);
    const p = profile(path, length);
    const timing8 = split(path);
    for (let j = 0; j < 8; j++) {
      const a = shape.path.slice(j * 16, j * 16 + 17);
      const straight = (distance(a[0], a.at(-1)) * 8) / length;
      const type = straight > 0.996 ? 'Straight' : straight < 0.86 ? 'Tight' : null;
      if (type)
        runs.push({
          name,
          type,
          i,
          actual: actual[j] * dt * 1000,
          predicted: timing8[j] * dt * 1000,
          error: abs(actual[j] - timing8[j]) * dt * 1000,
        });
    }
    const offset = (a, b) => by(a, (j) => min(...b.map((v) => abs(v - j))) * dt * 1000);
    const timing = 0.5 * (offset(p.high, ref.high) + offset(ref.high, p.high));
    const drift = by(path, (z, j) => distance(z, points[j]) / length);
    const changed = resample(path, 128).path;
    const shapeError = by(changed, (z, j) => distance(z, shape.path[j]) / length);
    all.push({
      i,
      name,
      key,
      kind,
      ms,
      drift,
      shapeError,
      timing,
      peakError: abs(ref.peak - p.peak),
      peakShift: abs(ref.high[0] - p.high[0]) * dt * 1e3,
      speed: by(ref.smooth, (v, j) => abs(p.smooth[j] - v)),
      peaks: p.high.length,
      jerk: p.jerk,
      join: p.join,
      heading: by(p.vx, (x, j) => hypot(x - ref.vx[j], p.vy[j] - ref.vy[j])),
    });
  }
}
const groups = {};
for (const k of ['All', 'Direct', 'Loop', 'Other']) {
  const mode = (z) => k === 'All' || z.kind === k;
  const obs = slope.filter(mode);
  if (!obs.length) continue;
  const d = (groups[k] = { Measured: summary(obs) });
  for (const n of Object.keys(plans)) d[n] = summary(all.filter((q) => q.name === n && mode(q)));
  console.log(
    k,
    obs.length,
    'exponent',
    d.Measured.exponent.toFixed(3),
    'peaks',
    d.Measured.peaks.toFixed(2),
    'jerk',
    round(d.Measured.jerk),
  );
  for (const [n, r] of Object.entries(d).slice(1))
    console.log(
      n,
      ...['speed', 'drift', 'shapeError', 'peaks', 'timing', 'peakError', 'jerk', 'join', 'ms'].map(
        (k) => r[k].toFixed(3),
      ),
    );
}
const passages = {};
for (const k of ['Straight', 'Tight']) {
  const data = (passages[k] = {});
  for (const n of Object.keys(plans))
    data[n] = summary(runs.filter((t) => t.type === k && t.name === n));
  console.log(
    k,
    data.Power.n,
    data.Power.actual.toFixed(2),
    Object.values(data)
      .map((v) => v.predicted.toFixed(2) + '/' + v.error.toFixed(2))
      .join(' '),
  );
}
await writeFile(
  dir + '/timing.json',
  JSON.stringify(
    compact({
      passages,
      groups,
      elapsed: performance.now() - start,
      peak: process.resourceUsage().maxRSS,
      slope,
      all,
    }),
  ),
);
