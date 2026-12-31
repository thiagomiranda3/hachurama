import { sample, clamp } from './focus.ts';
import type { frameData } from './analysis.ts';
import { edgeCurves, type EdgeSample } from './edge-curves.ts';
type Plane = Pick<ReturnType<typeof frameData>, 'w' | 'h' | 'raw' | 'mask'>;

// A thread narrower than the edge filter has opposite gradients a pixel
// apart. Look for a dark *center* with lighter paper on BOTH sides. Use
// short oriented stencils only to seed the walk, then follow measured peaks.
export function filaments(frame: Plane, ink: { width: number; pressure: number; scale: number }) {
  const { w, h, raw, mask } = frame;
  const taken = new Uint8Array(w * h),
    marks: number[] = [];
  const spacing = 2.45,
    step = 1.3;
  const directions = Array.from({ length: 12 }, (_, i) => {
    const dx = Math.cos((i * Math.PI) / 12),
      dy = Math.sin((i * Math.PI) / 12),
      across = Math.round(-dy * spacing) + Math.round(dx * spacing) * w;
    return {
      dx,
      dy,
      across,
      steps: [-4, -2, 2, 4].map((t) => Math.round(dx * t) + Math.round(dy * t) * w),
    };
  });
  const measure = (i: number, k: number) => raw[i] - Math.max(raw[i - k], raw[i + k]);
  function follow(x: number, y: number, u: number, v: number) {
    const chain: EdgeSample[] = [];
    for (let j = 0; j < 96; j++) {
      const xx = x + u * step,
        yy = y + v * step;
      if (xx < 4 || yy < 4 || xx >= w - 4 || yy >= h - 4) break;
      let best = 0.022,
        shift = 0;
      for (let k = -2; k <= 2; k++) {
        const d = 0.44 * k,
          X = xx - v * d,
          Y = yy + u * d;
        const z = sample(raw, w, h, X, Y);
        const l = sample(raw, w, h, X - v * spacing, Y + u * spacing),
          r = sample(raw, w, h, X + v * spacing, Y - u * spacing);
        const response = z - Math.max(l, r) - 0.036 * d * d;
        if (response > best) {
          best = response;
          shift = d;
        }
      }
      if (best <= 0.022) break;
      x = xx - v * shift;
      y = yy + u * shift;
      const i = Math.round(y) * w + Math.round(x);
      if (taken[i] || mask[i] < 0.8) break;
      chain.push({ x: x + 0.5, y: y + 0.5, distance: 0, signal: best });
      const d = 0.13 * shift,
        k = 1 / Math.sqrt(1 + d * d);
      const nextU = k * (u - d * v);
      v = k * (v + d * u);
      u = nextU;
    }
    return chain;
  }
  const reach = Math.max(9, Math.floor(ink.scale * 12));
  for (let y = 8; y < h - 8; y += 2)
    for (let x = 8; x < w - 8; x += 2) {
      const i = y * w + x;
      if (taken[i] || mask[i] < 0.8 || raw[i] < 0.13) continue;
      if (
        Math.max(measure(i, 3), measure(i, 3 * w), measure(i, 2 * w + 2), measure(i, 2 * w - 2)) < 0.065
      )
        continue;
      let chosen,
        maximum = 0.076;
      for (const dir of directions) {
        const center = measure(i, dir.across);
        if (center < 0.058) continue;
        let total = center,
          count = 0;
        for (const k of dir.steps) {
          const amount = measure(i + k, dir.across);
          if (amount > 0.034) count++;
          total += Math.min(0.27, amount);
        }
        if (count >= 3 && total / 5 > maximum) {
          chosen = dir;
          maximum = total / 5;
        }
      }
      if (!chosen) continue;
      const { dx, dy } = chosen;
      const run = follow(x, y, -dx, -dy).reverse();
      run.push({ x: x + 0.5, y: y + 0.5, distance: 0, signal: maximum }, ...follow(x, y, dx, dy));
      if (run.length < reach) continue;
      let distance = 0,
        sum = 0;
      for (let j = 0; j < run.length; j++) {
        const p = run[j];
        if (j) distance += Math.hypot(p.x - run[j - 1].x, p.y - run[j - 1].y);
        p.distance = distance;
        sum += p.signal;
      }
      const a = run[0],
        b = run.at(-1)!;
      if (sum / run.length < 0.069 || Math.hypot(a.x - b.x, a.y - b.y) < 0.93 * distance) continue;
      // Alternating dots can look continuous at one spacing. Check both
      // flanks again farther out and between samples on the centerline.
      let wide = 0,
        between = 0,
        outer = 0;
      for (let j = 1; j < run.length; j++) {
        const p = run[j],
          q = run[j - 1],
          xx = (p.x + q.x) * 0.5 - 0.5,
          yy = (p.y + q.y) * 0.5 - 0.5;
        const c = sample(raw, w, h, xx, yy);
        const check = (r: number) =>
          c -
          0.5 *
            (sample(raw, w, h, xx - dy * r, yy + dx * r) + sample(raw, w, h, xx + dy * r, yy - dx * r));
        between += check(spacing);
        wide += check(5.6);
        outer += check(8.2);
      }
      if (wide < sum * 0.9 || between < sum * 0.72 || outer < sum * 0.65) continue;
      for (const p of run) {
        const idx = Math.floor(p.y) * w + Math.floor(p.x);
        for (let m = -1; m <= 1; m++) for (let n = -1; n <= 1; n++) taken[idx + m * w + n] = 1;
      }
      edgeCurves(
        run,
        {
          ...ink,
          width: ink.width * 0.97,
          pressure:
            ink.pressure *
            (0.6 + 0.52 * clamp(distance / 55)) *
            clamp((wide + outer) / (run.length * 0.23)),
        },
        marks,
      );
    }
  return marks;
}
