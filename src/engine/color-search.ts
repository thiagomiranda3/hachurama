// Local projection onto a small set of pencils. We constrain fractions
// in encoded RGB (the actual source-over drawing space) and evaluate the
// resulting color in Oklab. No image enters the cached set of endpoints.
import { pencilBox, type PencilSet } from './pencil-box.ts';
import { unpack, oklab, type Triple } from './perceptual.ts';
const { min, max, round, hypot } = Math;
type End = { id: number; rgb: Triple; lab: Triple; chroma: number };
type Mix = { id: number; fraction: number };
const square = (v: number) => v * v;
export function mixerFor(set: PencilSet, slots = 3, metric: 'ok' | 'rgb' = 'ok', restrain = 0.015) {
  const perceptual = metric === 'ok';
  const space = (r: number, g: number, b: number): Triple => {
    if (!perceptual) return [r * 0.51, g * 0.75, b * 0.44];
    const [L, A, B] = oklab(r, g, b);
    return [L, A * 1.58, B * 1.58];
  };
  const base = pencilBox(set).map(([, hex]) => unpack(hex));
  // A dilute endpoint can be nearly neutral even when a full-strength
  // line from the same pencil would leave a conspicuous color fringe.
  const quietPencil = base.map((rgb) => {
    const [, a, b] = oklab(...rgb);
    return hypot(a, b) < 0.049;
  });
  const sections = new Map<number, End[]>();
  function sample(coverage: number) {
    const key = round(min(1, max(0, coverage)) * 64);
    let all = sections.get(key);
    if (!all) {
      all = base.map(([r, g, b], id) => {
        const rgb: Triple = [
          1 - ((1 - r) * key) / 64,
          1 - ((1 - g) * key) / 64,
          1 - ((1 - b) * key) / 64,
        ];
        const lab = space(...rgb);
        const [_, a, c] = oklab(...rgb);
        return { id, rgb, lab, chroma: hypot(a, c) };
      });
      sections.set(key, all);
    }
    return all;
  }
  // A fixed coverage consumes the same amount of pigment as the original
  // drawing. Swatch experiments can also solve for unmarked paper.
  return function solve(r: number, g: number, b: number, coverage?: number) {
    const fixed = coverage !== undefined;
    const bank = sample(coverage ?? 1);
    const [L, A, B] = space(r, g, b);
    const saturation = max(r, g, b) - min(r, g, b);
    const quiet = restrain * max(0.29, 1.49 - 4 * saturation);
    const penalty = (p: End) =>
      quiet * (square(p.lab[1] - A) + square(p.lab[2] - B)) +
      (saturation < 0.022 ? restrain * p.chroma : 0);
    const entries: Mix[] = [];
    let R = 0,
      G = 0,
      V = 0,
      fee = 0;
    let best = Infinity;
    const score = (u: number, v: number, w: number, cost: number) => {
      const [x, y, z] = space(u, v, w);
      return square(x - L) + square(y - A) + square(z - B) + cost;
    };
    function add(p: End, t: number) {
      const s = 1 - t;
      R = R * s + t * p.rgb[0];
      G = G * s + t * p.rgb[1];
      V = V * s + t * p.rgb[2];
      fee = fee * s + t * penalty(p);
      for (const e of entries) e.fraction *= s;
      entries.push({ id: p.id, fraction: t });
      best = score(R, G, V, fee);
    }
    const available = (p: End) => p.id !== 3 && (saturation >= 0.026 || quietPencil[p.id]);
    if (!fixed) add(bank[3], 1);
    else {
      let first = bank[2];
      for (const p of bank) {
        if (!available(p)) continue;
        const s = square(p.lab[0] - L) + square(p.lab[1] - A) + square(p.lab[2] - B) + penalty(p);
        if (s < best) {
          first = p;
          best = s;
        }
      }
      add(first, 1);
    }
    // Move weight between two active endpoints, then re-evaluate the actual
    // composed color. Try the full projection and a damped correction.
    function transfer(i: number, j: number) {
      const a = entries[i],
        c = entries[j],
        p = bank[a.id],
        q = bank[c.id];
      const dr = q.rgb[0] - p.rgb[0],
        dg = q.rgb[1] - p.rgb[1],
        db = q.rgb[2] - p.rgb[2];
      const df = penalty(q) - penalty(p);
      const [u, v, w] = space(R, G, V);
      const d = a.fraction > c.fraction ? min(0.052, a.fraction) : -min(0.052, c.fraction);
      if (!d) return;
      const [x, y, z] = space(R + d * dr, G + d * dg, V + d * db);
      const h = (x - u) / d,
        k = (y - v) / d,
        l = (z - w) / d;
      const t = max(
        -c.fraction,
        min(
          a.fraction,
          ((L - u) * h + (A - v) * k + (B - w) * l - 0.5 * df) / max(1e-13, h * h + k * k + l * l),
        ),
      );
      if (t === 0) return;
      for (let m = t, tries = 0; tries < 2; tries++, m *= 0.5) {
        const loss = score(R + m * dr, G + m * dg, V + m * db, fee + m * df);
        if (loss >= best - 1e-12) continue;
        a.fraction -= m;
        c.fraction += m;
        R += m * dr;
        G += m * dg;
        V += m * db;
        fee += m * df;
        best = loss;
        return;
      }
    }
    for (let n = fixed ? 1 : 0; n < slots; n++) {
      const [u, v, w] = space(R, G, V);
      let winner: End | undefined,
        take = 0,
        gain = 0;
      for (const p of bank) {
        if (!available(p)) continue;
        let active = false;
        for (let i = 0; i < entries.length; i++)
          if (entries[i].id === p.id) {
            active = true;
            break;
          }
        if (active) continue;
        const x = p.lab[0] - u,
          y = p.lab[1] - v,
          z = p.lab[2] - w;
        const magnitude = x * x + y * y + z * z;
        const proj = (L - u) * x + (A - v) * y + (B - w) * z - 0.5 * (penalty(p) - fee);
        if (proj <= 0 || magnitude < 1e-13) continue;
        const t = min(1, proj / magnitude),
          change = t * (2 * proj - magnitude * t);
        if (change > gain) {
          winner = p;
          take = t;
          gain = change;
        }
      }
      if (!winner || gain < 1e-8) break;
      // Include a candidate at zero weight first when the chord was too
      // optimistic. The pairwise refinement can still assign it weight.
      const q = winner.rgb,
        cost = penalty(winner);
      if (
        score(
          R + take * (q[0] - R),
          G + take * (q[1] - G),
          V + take * (q[2] - V),
          fee + take * (cost - fee),
        ) > best
      )
        take = 0;
      add(winner, take);
      for (let pass = 0; pass < 2; pass++) {
        for (let i = entries.length - 1; i >= 1; i--) for (let j = i - 1; j >= 0; j--) transfer(i, j);
      }
    }
    const pigments = entries.filter((e) => e.fraction > 1e-7 && e.id !== 3);
    pigments.sort((a, b) => bank[b.id].lab[0] - bank[a.id].lab[0] || a.id - b.id);
    return { pigments, rgb: [R, G, V] as Triple, loss: best };
  };
}
