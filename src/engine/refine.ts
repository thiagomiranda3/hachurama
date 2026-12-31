import { clamp } from './focus.ts';
// Accumulate optical depth on a coarse paper grid. Only accepted edits update the grid.
// Keeping geometry fixed prevents corrections from moving eyelids, lips or catchlights.
export function refine(
  p: Float32Array,
  w: number,
  h: number,
  tone: Float32Array,
  edge: Float32Array,
  rounds: number,
  progress: (s: string) => void,
) {
  const stride = 5,
    cols = Math.ceil(w / stride),
    rows = Math.ceil(h / stride),
    n = cols * rows;
  const target = new Float64Array(n),
    cover = new Float64Array(n),
    weight = new Float64Array(n);
  const cell = (x: number, y: number) =>
    Math.min(cols - 1, Math.max(0, Math.floor(x / stride))) +
    cols * Math.max(0, Math.min(rows - 1, Math.floor(y / stride)));
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i++) {
      const k = cell(x, y);
      target[k] += clamp(tone[i] * 0.91 + edge[i] * 0.64);
      weight[k]++;
    }
  for (let k = 0; k < n; k++) target[k] /= weight[k];
  const samples = 7,
    indices = new Int32Array(samples),
    loads = new Float64Array(samples);
  function project(j: number) {
    const length = Math.hypot(p[j] - p[j + 6], p[j + 1] - p[j + 7]);
    const mass = (p[j + 8] * length * 0.78) / samples;
    let count = 0;
    for (let k = 0; k < samples; k++) {
      const t = (k + 0.5) / samples,
        u = 1 - t,
        a = u * u * u,
        b = 3 * t * u * u,
        c = 3 * t * t * u,
        d = t * t * t;
      const idx = cell(
        a * p[j] + b * p[j + 2] + c * p[j + 4] + d * p[j + 6],
        a * p[j + 1] + b * p[j + 3] + c * p[j + 5] + d * p[j + 7],
      );
      let m = 0;
      while (m < count && indices[m] !== idx) m++;
      if (m === count) {
        indices[count] = idx;
        loads[count++] = 0;
      }
      loads[m] += (mass * 6 * t * u) / weight[idx];
    }
    return count;
  }
  for (let j = 0; j < p.length; j += 11) {
    if (p[j + 10] === 3) continue;
    const count = project(j);
    for (let m = 0; m < count; m++) cover[indices[m]] += loads[m] * p[j + 9];
  }
  const loss = (i: number, v: number) => (1 - Math.exp(-v) - target[i]) ** 2;
  const measure = () => cover.reduce((sum, v, i) => sum + loss(i, v), 0) / n;
  const errors = [measure()];
  for (let pass = 0; pass < rounds; pass++) {
    progress('Refining pressure · pass ' + (pass + 1));
    for (let j = 0; j < p.length; j += 11) {
      if (p[j + 10] === 3) continue;
      const count = project(j),
        alpha = p[j + 9],
        step = Math.min(0.052, 0.16 * alpha) / (1 + pass * 0.45);
      let best = 0,
        delta = 0;
      for (const candidate of [Math.fround(clamp(alpha - step)), Math.fround(clamp(alpha + step))]) {
        const difference = candidate - alpha;
        let cost = 0;
        for (let m = 0; m < count; m++) {
          const i = indices[m];
          cost += loss(i, cover[i] + difference * loads[m]) - loss(i, cover[i]);
        }
        if (cost < best) {
          best = cost;
          delta = difference;
        }
      }
      if (delta) {
        for (let m = 0; m < count; m++) cover[indices[m]] += delta * loads[m];
        p[j + 9] += delta;
      }
    }
    const next = measure(),
      last = errors.at(-1)!;
    errors.push(next);
    if (last - next < 1e-6) break;
  }
  return errors;
}
