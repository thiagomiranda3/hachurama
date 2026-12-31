// A small two-parameter search space keeps the evaluation budget comparable across methods.
// Coordinates lie in [-1, 1]. Ties keep the earlier candidate.
export const methods = ['grid', 'random', 'annealing', 'genetic', 'swarm', 'cma', 'pareto'];
export function search(method, score, seed = 928371) {
  if (!methods.includes(method)) throw Error('Unknown search method');
  const uniform = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const normal = () => Math.sqrt(-2 * Math.log(1 - uniform())) * Math.cos(2 * Math.PI * uniform());
  const clamp = (v) => Math.min(1, Math.max(-1, v));
  const random = () => [2 * uniform() - 1, 2 * uniform() - 1];
  const history = [];
  function evaluate(pair) {
    const point = pair.map(clamp);
    const [tone, detail] = score(point);
    const value = 0.6 * tone + 0.4 * detail;
    const item = { point, tone, detail, value };
    history.push(item);
    return item;
  }
  const rank = (a, b) => a.value - b.value;
  const first = evaluate([0, 0]);
  if (method === 'grid') {
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) evaluate([i / 3.5 - 1, j / 3.5 - 1]);
  } else if (method === 'random') {
    for (let i = 0; i < 64; i++) evaluate(random());
  } else if (method === 'annealing') {
    let current = first;
    for (let i = 0; i < 64; i++) {
      const heat = 0.94 ** i;
      const trial = evaluate(current.point.map((x) => x + normal() * (0.47 * heat + 0.035)));
      if (
        trial.value < current.value ||
        uniform() < Math.exp((current.value - trial.value) / (0.008 * heat))
      )
        current = trial;
    }
  } else if (method === 'genetic' || method === 'pareto') {
    let pool = [first, ...Array.from({ length: 8 }, () => evaluate(random()))];
    for (let generation = 1; generation < 8; generation++) {
      const front = pareto(pool);
      const parents = method === 'genetic' ? pool.sort(rank).slice(0, 4) : front;
      const next = Array.from({ length: 8 }, () => {
        const pick = () => parents[Math.floor(uniform() * parents.length)].point;
        const a = pick(),
          b = pick();
        return evaluate(a.map((x, k) => (uniform() < 0.5 ? x : b[k]) + (normal() * 0.43) / generation));
      });
      pool = [...parents, ...next];
    }
  } else if (method === 'swarm') {
    const swarm = Array.from({ length: 8 }, () => {
      const current = evaluate(random());
      return { current, best: current, velocity: random().map((x) => x * 0.2) };
    });
    for (let generation = 1; generation < 8; generation++) {
      const leader = history.slice().sort(rank)[0].point;
      for (const p of swarm) {
        const x = p.current.point;
        p.velocity = x.map(
          (v, i) =>
            0.66 * p.velocity[i] +
            1.42 * uniform() * (p.best.point[i] - v) +
            1.42 * uniform() * (leader[i] - v),
        );
        p.current = evaluate(x.map((v, i) => v + p.velocity[i]));
        if (p.current.value < p.best.value) p.best = p.current;
      }
    }
  } else {
    // Rank-one plus rank-mu covariance updates, specialized to symmetric 2 x 2 matrices.
    const weights = [1, 2, 3, 4].map((i) => Math.log(4.5 / i));
    const total = weights.reduce((a, b) => a + b);
    const q = weights.map((x) => x / total),
      mu = 1 / q.reduce((a, b) => a + b * b, 0);
    const cs = (mu + 2) / (mu + 7),
      cc = (4 + mu / 2) / (6 + mu),
      c1 = 2 / (3.3 ** 2 + mu);
    const cm = Math.min(1 - c1, (2 * (mu - 2 + 1 / mu)) / (16 + mu));
    let center = [0, 0],
      scale = 0.43,
      cov = [1, 0, 1],
      ps = [0, 0],
      pc = [0, 0];
    for (let gen = 0; gen < 8; gen++) {
      const [a, b, d] = cov,
        det = Math.sqrt(Math.max(1e-14, a * d - b * b)),
        norm = Math.sqrt(a + d + 2 * det);
      const u = (a + det) / norm,
        v = b / norm,
        z = (d + det) / norm;
      const elite = Array.from({ length: 8 }, () => {
        const x = normal(),
          y = normal();
        return evaluate([center[0] + scale * (u * x + v * y), center[1] + scale * (v * x + z * y)]);
      })
        .sort(rank)
        .slice(0, 4);
      const steps = elite.map((e) => e.point.map((x, i) => (x - center[i]) / scale));
      const delta = center.map((_, i) => steps.reduce((sum, y, k) => sum + q[k] * y[i], 0));
      center = center.map((x, i) => x + scale * delta[i]);
      const white = [(z * delta[0] - v * delta[1]) / det, (u * delta[1] - v * delta[0]) / det];
      ps = ps.map((x, i) => (1 - cs) * x + Math.sqrt(cs * (2 - cs) * mu) * white[i]);
      const path = Math.hypot(...ps),
        expected = Math.sqrt(Math.PI / 2);
      const active = path / Math.sqrt(1 - (1 - cs) ** (2 * (gen + 1))) < (1.4 + 2 / 3) * expected;
      pc = pc.map((x, i) => (1 - cc) * x + (active ? Math.sqrt(cc * (2 - cc) * mu) * delta[i] : 0));
      cov = [
        [0, 0],
        [0, 1],
        [1, 1],
      ].map(
        ([i, j], k) =>
          (1 - c1 - cm + (active ? 0 : c1 * cc * (2 - cc))) * cov[k] +
          c1 * pc[i] * pc[j] +
          cm * steps.reduce((sum, y, t) => sum + q[t] * y[i] * y[j], 0),
      );
      scale *= Math.exp((cs / (1 + cs)) * (path / expected - 1));
    }
  }
  return { best: history.slice().sort(rank)[0], front: pareto(history), history };
}
function pareto(pool) {
  return pool.filter(
    (a) =>
      !pool.some(
        (b) => b.tone <= a.tone && b.detail <= a.detail && (b.tone < a.tone || b.detail < a.detail),
      ),
  );
}
