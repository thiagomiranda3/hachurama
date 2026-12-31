// Simulated hand gestures in registered study coordinates. Each independent
// rectangle marks a neighboring object or plane to leave alone. None of
// these coordinates enter a drawing unless the lab requests a manual edit.
import { edit, validMark } from '../src/engine/edits.ts';
import assert from 'node:assert/strict';
import { point } from './hatch-bands.mjs';

// prettier-ignore
export const gestures={
 saucer:[[183,192,231,236,368,251,498,197],.126,[460,150,82,71]],
 satin:[[57,264,95,241,139,196,185,185],.125,[45,301,131,46]],
 remnants:[[151,216,186,211,243,233,322,254],.119,[121,147,160,30]],
 drape:[[198,169,193,223,164,337,205,467],.103,[117,279,31,141]],
 clasp:[[339,193,372,183,410,211,454,269],.113,[254,152,48,132]],
 knuckles:[[61,78,92,106,154,127,193,181],.12,[71,154,62,66]],
 linen:[[48,124,94,150,206,163,257,229],.13,[22,202,81,58]],
 silverware:[[440,93,469,81,476,115,493,109],.104,[455,24,77,29]],
 cutlery:[[284,250,364,253,455,274,546,261],.098,[307,167,172,42]],
 hand:[[157,279,140,233,164,119,176,76],.128,[220,107,20,124]],
 brim:[[111,271,173,295,274,318,362,279],.129,[177,293,106,43]],
 jemison:[[122,428,208,466,285,483,372,451],.112,[186,447,117,43]],
 tension:[[145,297,206,303,282,311,382,318],.145,[215,297,138,53]]
};

export function guided(study, base, source, tool) {
  const [path, radius, [a, b, r, s]] = gestures[study.id];
  const { margin, w, h } = base,
    W = w - margin * 2,
    H = h - margin * 2;
  const sx = W / source.w,
    sy = H / source.h;
  const mark = {
    tool,
    radius,
    amount: 0.95,
    path: path.map((n, i) => (i % 2 ? (n * sy + margin) / h : (n * sx + margin) / w)),
  };
  assert.ok(validMark(mark), study.id);
  const start = performance.now();
  const art = edit(base, [mark], true, { source });
  const elapsed = performance.now() - start;
  const { points: p } = base,
    { points: q } = art;
  const steps = Array.from({ length: 65 }, (_, i) => {
    const t = i / 64,
      [x, y] = point(path, t),
      [u, v] = point(path, t + 0.002);
    return [x, y, Math.atan2(v - y, u - x)];
  });
  let changed = 0,
    beyond = 0,
    err = 0,
    final = 0,
    pressure = 0,
    structure = 0;
  for (let i = 0; i < p.length; i += 11) {
    if (p[i + 8] !== q[i + 8] || p[i + 9] !== q[i + 9]) pressure++;
    if (p[i] === q[i] && p[i + 1] === q[i + 1] && p[i + 6] === q[i + 6] && p[i + 7] === q[i + 7])
      continue;
    const X = ((p[i] + p[i + 6]) * 0.5) / sx,
      Y = ((p[i + 1] + p[i + 7]) * 0.5) / sy;
    if (X >= a && X < a + r && Y >= b && Y < b + s) beyond++;
    if (!base.toneMix[i / 11]) structure++;
    let best = Infinity,
      heading = 0;
    for (const [x, y, d] of steps) {
      const v = (x - X) ** 2 + (y - Y) ** 2;
      if (v < best) {
        best = v;
        heading = d;
      }
    }
    const error = (v) =>
      (Math.asin(Math.abs(Math.sin(Math.atan2(v[i + 7] - v[i + 1], v[i + 6] - v[i]) - heading))) *
        180) /
      Math.PI;
    err += error(p);
    final += error(q);
    changed++;
  }
  const brush = {
    changed,
    beyond,
    structure,
    pressure,
    before: err / (changed || 1),
    after: final / (changed || 1),
    elapsed,
  };
  if (tool === 'guide') {
    assert.equal(pressure, 0);
    assert.equal(structure, 0);
  }
  return { art, brush };
}
