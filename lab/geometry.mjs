// Laboratory only. Never move a stroke on a portrait or across a highlight.
export function optimize(art, fields, { passes = 2, budget = 2600 } = {}) {
  const { tone, edge, flow, mask, w, h } = fields;
  if (w * h !== tone.length) throw Error('Unaligned fields');
  const cell = 5,
    cols = Math.ceil(w / cell),
    rows = Math.ceil(h / cell),
    n = cols * rows;
  const index = (x, y) =>
    Math.min(cols - 1, Math.max(0, Math.floor(x / cell))) +
    cols * Math.min(rows - 1, Math.max(0, Math.floor(y / cell)));
  const arrays = Array.from({ length: 10 }, () => new Float64Array(n));
  const [target, ink, area, ux, uy, dirX, dirY, ridge, locked, priority] = arrays;
  const clamp = (x) => Math.min(1, Math.max(0, x));
  for (let y = 0, j = 0; y < h; y++)
    for (let x = 0; x < w; x++, j++) {
      const i = index(x, y);
      target[i] += clamp(tone[j] * 0.9 + 0.6 * edge[j]) * mask[j];
      area[i]++;
      const signal = clamp(edge[j] * 6);
      ux[i] += signal * Math.cos(2 * flow[j]);
      uy[i] += signal * Math.sin(2 * flow[j]);
      ridge[i] += signal;
      if (mask[j] < 0.96 || edge[j] > 0.27) locked[i] = 1;
    }
  for (let i = 0; i < n; i++) {
    target[i] /= area[i];
    ux[i] /= area[i];
    uy[i] /= area[i];
    ridge[i] /= area[i];
  }
  function raster(p, j = 0) {
    const x = p[j],
      y = p[j + 1],
      u = p[j + 6],
      v = p[j + 7],
      dx = u - x,
      dy = v - y;
    const length = Math.hypot(dx, dy),
      a = Math.atan2(dy, dx) * 2;
    const samples = Math.max(3, Math.ceil(length / 2)),
      map = new Map();
    for (let k = 0; k < samples; k++) {
      const t = (k + 0.5) / samples,
        s = 1 - t,
        A = s ** 3,
        B = 3 * t * s * s,
        C = 3 * t * t * s,
        D = t ** 3;
      const i = index(
        A * x + B * p[j + 2] + C * p[j + 4] + D * u,
        A * y + B * p[j + 3] + C * p[j + 5] + D * v,
      );
      const amount = (6 * t * s * p[j + 8] * p[j + 9] * length * 0.78) / (samples * area[i]);
      map.set(i, (map.get(i) || 0) + amount);
    }
    return { map, x: Math.cos(a), y: Math.sin(a) };
  }
  function apply(mark, scale) {
    for (const [i, mass] of mark.map) {
      ink[i] += scale * mass;
      dirX[i] += mark.x * scale * mass;
      dirY[i] += mark.y * scale * mass;
    }
  }
  const shade = (i) => 1 - Math.exp(-Math.max(0, ink[i]));
  // Each affected cell also changes the horizontal and vertical first differences at its neighbors.
  function residual(i) {
    const v = shade(i),
      err = v - target[i];
    let contour = 0;
    if (i % cols) contour += (err - shade(i - 1) + target[i - 1]) ** 2;
    if (i >= cols) contour += (err - shade(i - cols) + target[i - cols]) ** 2;
    const coherence = (ux[i] * dirX[i] + uy[i] * dirY[i]) / (Math.hypot(dirX[i], dirY[i]) + 0.03);
    const orientation = Math.max(0, Math.hypot(ux[i], uy[i]) - coherence);
    return [err * err, contour, orientation * orientation];
  }
  function loss(i) {
    const [light, contour, angle] = residual(i);
    return light + 0.16 * contour + 0.028 * angle;
  }
  function measure() {
    let total = 0;
    for (let i = 0; i < n; i++) {
      priority[i] = loss(i);
      total += priority[i];
    }
    return total / n;
  }
  const p = art.points.slice();
  for (let j = 0; j < p.length; j += 11) {
    const mark = raster(p, j);
    if (p[j + 10] === 3) {
      for (const i of mark.map.keys()) locked[i] = 1;
      continue;
    }
    apply(mark, 1);
  }
  const errors = [measure()],
    accepted = { remove: 0, move: 0, shorten: 0, pressure: 0, add: 0 };
  const portrait = art.subject === 'person' || art.subject === 'animal';
  const additions = [];
  const protectedMark = (mark) => {
    for (const i of mark.map.keys()) if (locked[i]) return true;
    return false;
  };
  function cost(mark, sign) {
    const affected = new Set();
    for (const i of mark.map.keys()) {
      affected.add(i);
      if (i % cols !== cols - 1) affected.add(i + 1);
      if (i + cols < n) affected.add(i + cols);
    }
    let diff = 0;
    for (const i of affected) diff -= loss(i);
    apply(mark, sign);
    for (const i of affected) diff += loss(i);
    apply(mark, -sign);
    return diff;
  }
  for (let pass = 0; pass < passes; pass++) {
    const ids = [];
    for (let j = (pass % 4) * 11; j < p.length; j += 44) {
      if (p[j + 10] === 3 || p[j + 9] < 0.025) continue;
      const i = index((p[j] + p[j + 6]) / 2, (p[j + 1] + p[j + 7]) / 2);
      if (!locked[i]) ids.push([j, priority[i]]);
    }
    ids.sort((a, b) => b[1] - a[1] || a[0] - b[0]);
    for (const [j] of ids.slice(0, budget)) {
      const original = raster(p, j);
      if (protectedMark(original)) continue;
      const source = p.slice(j, j + 11);
      const removeCost = cost(original, -1);
      apply(original, -1);
      let best = 0,
        winner = null;
      function trial(name, q) {
        const mark = raster(q);
        if (protectedMark(mark)) return;
        const delta = removeCost + cost(mark, 1);
        if (delta < best - 1e-8) {
          winner = { name, q, mark };
          best = delta;
        }
      }
      for (const sign of [-1, 1]) {
        const q = source.slice();
        q[9] = clamp(q[9] * (1 + sign * (portrait ? 0.035 : 0.12)));
        trial('pressure', q);
      }
      if (!portrait) {
        const remove = source.slice();
        remove[9] = 0;
        trial('remove', remove);
        for (const shift of [-1.25, 0, 1.25]) {
          const q = source.slice();
          const dx = q[6] - q[0],
            dy = q[7] - q[1],
            length = Math.hypot(dx, dy) || 1;
          const x = q[0] + dx * 0.5,
            y = q[1] + dy * 0.5;
          for (let k = 0; k < 8; k += 2) {
            q[k] += shift ? (-dy * shift) / length : (x - q[k]) * 0.25;
            q[k + 1] += shift ? (dx * shift) / length : (y - q[k + 1]) * 0.25;
          }
          trial(shift ? 'move' : 'shorten', q);
        }
      }
      if (winner) {
        accepted[winner.name]++;
        p.set(winner.q, j);
        apply(winner.mark, 1);
      } else apply(original, 1);
    }
    if (!portrait) {
      const candidates = Array.from({ length: n }, (_, i) => i).filter(
        (i) => !locked[i] && target[i] - shade(i) > 0.12 && ridge[i] > 0.07,
      );
      candidates.sort((a, b) => priority[b] - priority[a] || a - b);
      for (const i of candidates.slice(0, Math.floor(budget / 4))) {
        const a = 0.5 * Math.atan2(uy[i], ux[i]),
          x = ((i % cols) + 0.5) * cell,
          y = (Math.floor(i / cols) + 0.5) * cell;
        if (x < 5 || x > w - 5 || y < 5 || y > h - 5) continue;
        const q = new Float32Array(11);
        for (let k = 0; k < 4; k++) {
          q[2 * k] = x + (k - 1.5) * 3 * Math.cos(a);
          q[2 * k + 1] = y + (k - 1.5) * 3 * Math.sin(a);
        }
        q.set([1.04, 0.31, 0], 8);
        const mark = raster(q);
        if (protectedMark(mark) || cost(mark, 1) >= -1e-8) continue;
        apply(mark, 1);
        additions.push(q);
        accepted.add++;
      }
    }
    const next = measure(),
      last = errors.at(-1);
    if (next > last + 1e-9) return { art, accepted, errors, rolledBack: true };
    errors.push(next);
    if (last - next < 1e-7) break;
  }
  const points = new Float32Array(p.length + additions.length * 11);
  let count = 0,
    start = 0;
  const layers = [];
  for (const layer of art.layers) {
    for (let i = start; i < layer.end; i++)
      if (p[i * 11 + 9] > 0) {
        points.set(p.subarray(i * 11, i * 11 + 11), 11 * count++);
      }
    start = layer.end;
    layers.push({ ...layer, end: count });
  }
  for (const q of additions) points.set(q, 11 * count++);
  if (additions.length) layers.push({ name: 'Correction', end: count });
  return {
    art: { ...art, points: points.slice(0, count * 11), count, layers },
    accepted,
    errors,
    rolledBack: false,
  };
}
