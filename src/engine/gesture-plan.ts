import type { Sketch } from './types.ts';

const { abs, max, min, hypot, floor, ceil } = Math;

// Each paper lift or protected curve divides the replay. Never reorder
// across it. Compatible strokes share a local axis and a length range.
// Only nearly touching ends on the same pigment may keep contact.
export function planRuns(art: Sketch, protect?: Uint8Array) {
  const original = art.points;
  const points = original.slice(),
    mix = art.toneMix?.slice(),
    tip = art.tipPressure?.slice();
  const n = art.count,
    scale = max(0.45, max(art.w, art.h) / 1480),
    cell = 16 * scale;
  const nx = ceil(art.w / cell) + 2,
    ny = ceil(art.h / cell) + 2;
  const column = (x: number) => min(nx - 1, max(0, floor(x / cell) + 1));
  const row = (y: number) => min(ny - 1, max(0, floor(y / cell) + 1));
  const head = new Int32Array(nx * ny).fill(-1),
    next = new Int32Array(n),
    seen = new Uint8Array(n);
  const order = new Uint32Array(n),
    runs = new Uint8Array(n);
  const length = new Float32Array(n);
  let joins = 0,
    links = 0,
    longest = 0,
    travel = 0;
  for (let j = 0; j < n; j++) {
    const i = 11 * j;
    order[j] = j;
    length[j] = hypot(original[i + 6] - original[i], original[i + 7] - original[i + 1]);
  }
  const key = (j: number) => column(original[11 * j]) + nx * row(original[11 * j + 1]);
  function arrange(start: number, end: number) {
    if (end - start < 2) return;
    for (let j = end - 1; j >= start; j--) {
      const k = key(j);
      next[j] = head[k];
      head[k] = j;
    }
    let first = start,
      current = start,
      chain = 0;
    for (let j = start; j < end; j++) {
      const i = 11 * current,
        out = 11 * j;
      seen[current] = 1;
      order[j] = current;
      points.set(original.subarray(i, i + 11), out);
      if (tip && art.tipPressure) tip[j] = art.tipPressure[current];
      if (mix && art.toneMix) mix[j] = art.toneMix[current];
      if (chain) {
        links++;
        longest = max(longest, chain + 1);
        runs[j] = 1;
        const dx = points[out - 5] - points[out],
          dy = points[out - 4] - points[out + 1],
          gap = hypot(dx, dy);
        const width = min(points[out - 3], points[out + 8]);
        const equal = points[out - 1] === points[out + 10];
        travel += gap;
        if (equal && gap > 0 && gap < min(0.085 * length[current], 0.82 * width, 1.16 * scale)) {
          // Match the previous endpoint exactly. A translated first
          // handle preserves the tangent and the rest of the mark.
          points[out] = points[out - 5];
          points[out + 1] = points[out - 4];
          points[out + 2] += dx;
          points[out + 3] += dy;
          runs[j] = 2;
          joins++;
        }
      }
      const u = original[i + 6],
        v = original[i + 7],
        cx = column(u),
        cy = row(v);
      const dx = u - original[i],
        dy = v - original[i + 1],
        size = length[current];
      let best = -1,
        cost = 1.14;
      if (chain < 17 && size > 2.5 * scale) {
        for (let y = max(cy - 1, 0); y <= min(cy + 1, ny - 1); y++)
          for (let x = max(cx - 1, 0); x <= min(cx + 1, nx - 1); x++) {
            for (let t = head[x + y * nx], steps = 0; t >= 0 && steps < 80; t = next[t], steps++) {
              if (seen[t]) continue;
              const a = t * 11;
              const pigment = original[i + 10] === original[a + 10];
              if (!pigment && art.nib === 'colored pencil') continue;
              const ratio = abs(length[t] - size) / (length[t] + size);
              if (ratio > 0.41) continue;
              const cosine =
                ((original[a + 6] - original[a]) * dx + (original[a + 7] - original[a + 1]) * dy) /
                (length[t] * size);
              if (cosine < 0.86) continue;
              const px = original[a] - u,
                py = original[a + 1] - v;
              const distance = hypot(px, py);
              if (distance > cell * 1.2 || dx * px + dy * py < -0.58 * distance * size) continue;
              const pressure = abs(original[i + 9] - original[a + 9]);
              const score =
                distance / cell +
                1.23 * (1 - cosine) +
                0.5 * ratio +
                0.38 * pressure +
                (pigment ? 0 : 0.13);
              if (score < cost) {
                best = t;
                cost = score;
              }
            }
          }
      }
      if (best < 0) {
        while (first < end && seen[first]) first++;
        current = first;
        chain = 0;
      } else {
        current = best;
        chain++;
      }
    }
    for (let j = start; j < end; j++) head[key(j)] = -1;
  }
  let start = 0;
  for (const { end } of art.layers) {
    for (let j = start; j < end; j++) {
      if (original[j * 11 + 10] !== 3 && !protect?.[j]) continue;
      arrange(start, j);
      start = j + 1;
    }
    arrange(start, end);
    start = end;
  }
  return {
    art: { ...art, points, toneMix: mix, tipPressure: tip },
    runs,
    order,
    stats: { joins, links, longest, travel },
  };
}
