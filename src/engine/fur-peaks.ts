import { clamp, smooth, blur } from './focus.ts';
import type { CoatFrame, CoatLight } from './fur-direction.ts';
import { edgeCurves, type EdgeSample } from './edge-curves.ts';
import type { FurPencils } from './fur-locks.ts';
const { min, max, hypot, round, abs, sqrt } = Math;

export type Peak = {
  tip: number;
  height: number;
  side: number;
  length: number;
  span: number;
  confidence: number;
};

// Look for an observed ridge on the upper silhouette. It must drop on
// both sides. A large round crown, a crop boundary or a notch cannot seed it.
export function ridges({ mask, w, h }: CoatFrame) {
  const tops = new Float32Array(w);
  for (let x = 0; x < w; x++) {
    let y = 0;
    while (y < h && mask[x + y * w] < 0.55) y++;
    tops[x] = y;
  }
  const span = min(w, h),
    s = max(1, round(span * 0.009));
  const top = blur(blur(tops, w, 1, s), w, 1, s);
  const features: Peak[] = [];
  for (const side of [-1, 1]) {
    let best: Peak | undefined;
    for (let x = 2 * s; x < w - 2 * s; x++) {
      if (
        (x / w - 0.5) * side < 0.115 ||
        top[x] > 0.33 * h ||
        top[x] < 2 ||
        top[x] >= top[x - 1] ||
        top[x] > top[x + 1]
      )
        continue;
      const limit = min(0.28 * span, abs(x - 0.5 * w));
      let rise = 0,
        length = 0;
      for (let j = 1; j < limit; j++) {
        const d = top[x - side * j] - top[x];
        if (d > rise) {
          rise = d;
          length = j;
        }
        if (d < rise - 0.015 * span) break;
      }
      const outer = top[max(0, min(w - 1, x + side * round(0.077 * span)))] - top[x];
      const confidence =
        smooth((rise / span - 0.007) / 0.018) *
        smooth((outer / span - 0.012) / 0.057) *
        smooth((length / span - 0.028) / 0.063);
      if (confidence < 0.16 || confidence <= (best?.confidence ?? 0)) continue;
      best = {
        tip: x,
        height: top[x],
        length: max(0.12 * span, min(0.23 * span, length)),
        span,
        side,
        confidence,
      };
    }
    if (best) features.push(best);
  }
  const strength = (x: number, y: number) => {
    let amount = 0;
    for (const p of features) {
      const u = ((x - p.tip) * p.side) / p.length,
        v = (y - p.height) / p.span;
      amount = max(
        amount,
        p.confidence * smooth((u + 1.15) / 0.47) * smooth((0.9 - u) / 0.54) * smooth((0.23 - v) / 0.14),
      );
    }
    return amount;
  };
  return { features, strength, top };
}

// Trace the observed silhouette across a supported peak. Offset subsequent
// pencil strokes toward the inside, using pressure measured under the edge.
export function crests(
  f: CoatFrame,
  light: CoatLight,
  peaks: ReturnType<typeof ridges>,
  ink: number,
  seed: number,
  colors?: FurPencils,
) {
  const { w, h, mask } = f;
  const { mid } = light;
  const s = max(w, h) / 1376;
  const points: number[] = [];
  let value = seed ^ 0x8776a0a;
  const r = () => (value = (Math.imul(1664525, value) + 1013904223) >>> 0) / 4294967296;
  const g = () => r() + r() + r() - 1.5;
  const index = (x: number, y: number) =>
    max(0, min(w - 1, round(x))) + w * max(0, min(h - 1, round(y)));
  for (const { tip, height, length, side, confidence, span } of peaks.features) {
    // Parameterize from the inside by polar lines to keep near-vertical
    // slopes at the outer edge. Ignore missing or occluded samples.
    const origin = tip - side * 0.2 * length,
      base = height + 0.13 * span;
    if (mask[index(origin, base)] < 0.75) continue;
    const arc: { x: number; y: number; u: number; v: number }[] = [];
    for (let a = -1.38; a < 1.81; a += 0.006) {
      const u = side * Math.sin(a),
        v = -Math.cos(a);
      let d = 0;
      while (d < 0.26 * span && mask[index(origin + d * u, base + d * v)] > 0.6) d += s;
      const x = origin + d * u,
        y = base + d * v;
      if (
        x < 1 ||
        x >= w - 2 ||
        y < 2 ||
        y >= h - 1 ||
        d >= 0.26 * span ||
        y > base + 0.013 * span ||
        side * (x - tip) < -length
      )
        continue;
      arc.push({ x, y, u, v });
    }
    if (arc.length < 80) continue;
    const smoothPoint = (k: number) => {
      let m = 0,
        x = 0,
        y = 0;
      for (let j = max(0, k - 20); j <= min(arc.length - 1, k + 20); j++) {
        const d = (1 - abs(k - j) / 21) ** 2;
        x += d * arc[j].x;
        y += d * arc[j].y;
        m += d;
      }
      return { x: x / m, y: y / m };
    };
    const curve = arc.map((a, i) => ({ ...a, ...smoothPoint(i) }));
    for (let n = 0; n < round(length * 2.13); n++) {
      const j = round(r() * (curve.length - 2));
      const { x, y, u, v } = curve[j];
      const k = index(x - u * 18 * s, y - v * 18 * s);
      const exposure = clamp(0.3 + 0.77 * mid[k]);
      const p = colors?.at(x - u * 18 * s, y - v * 18 * s) ?? 0;
      const warm = colors ? colors.samples[p] > colors.samples[p + 2] + 5 : false;
      const along = 0.48 + r() * 0.68;
      const cross = (r() - 0.36) * length * 0.29;
      const reach = length * (0.14 + 0.7 * r());
      const from = length * (r() ** 2 * 0.23 + 0.009);
      const X = x - from * u,
        Y = y - from * v;
      const axis = clamp((Y - height) / (0.14 * span)),
        D = 0.72 - 0.46 * axis;
      const U = -side * (0.65 + 0.26 * axis),
        V = D + 0.21 * g();
      const ex = X + U * reach,
        ey = Y + V * reach;
      if (mask[index(ex, ey)] < 0.44) continue;
      const lift = n % 4 === 2;
      const tone = lift ? 3 : !colors ? 0 : warm ? (r() < 0.56 ? 21 : 0) : r() < 0.65 ? 24 : 1;
      const alpha = (lift ? 0.53 : 0.074 + 0.58 * exposure) * confidence * ink;
      points.push(
        X,
        Y,
        X + U * reach * 0.34 - cross * V * along,
        Y + V * reach * 0.35 + cross * U * along,
        X + U * reach * 0.73 - V * (cross + g() * 0.07 * length),
        Y + V * reach * 0.75 + U * (cross + g() * 0.07 * length),
        ex,
        ey,
        (0.51 + r() * 1.63) * sqrt(s),
        clamp(alpha * (0.56 + 0.68 * r())),
        tone,
      );
    }
    for (let n = 0; n < 11; n++) {
      const start = n ? round(r() * curve.length * 0.62) : 0;
      const end = n
        ? min(curve.length, start + round(curve.length * (0.22 + 0.62 * r())))
        : curve.length;
      const path: EdgeSample[] = [];
      const offset = (n === 0 ? 0 : 2 + 22 * r() ** 2) * s;
      let distance = 0;
      for (let j = start; j < end; j++) {
        const { x, y, u, v } = curve[j];
        const delta = offset * (0.51 + 0.51 * Math.sin((j - start) * 0.0117)) + 0.86 * s * g();
        const X = x - u * delta,
          Y = y - v * delta;
        if (path.length) {
          const last = path[path.length - 1];
          const gap = hypot(X - last.x, Y - last.y);
          if (gap > 11 * s) break;
          if (gap < 1.15 * s) continue;
          distance += gap;
        }
        const k = index(x - 10 * s * u, y - 10 * s * v);
        path.push({ x: X, y: Y, signal: 0.12 + 0.32 * mid[k], distance });
      }
      if (distance < 21 * s) continue;
      const out: number[] = [];
      edgeCurves(
        path,
        { width: 0.82 * s, pressure: ink * confidence * (n ? 0.42 : 0.72), scale: s },
        out,
      );
      for (let j = 0; j < out.length; j += 11) {
        const p = colors?.at(out[j], out[j + 1]) ?? 0;
        if (colors) out[j + 10] = colors.samples[p] > colors.samples[p + 2] + 3 ? 21 : 24;
        points.push(...out.slice(j, j + 11));
      }
    }
  }
  return Float32Array.from(points);
}
