import { field, type Source } from './strand-field.ts';
import { glintAt } from './glints.ts';
import { blur, clamp, smooth } from './focus.ts';
import type { Face } from './expression.ts';
import type { resolve } from './profiles.ts';

const { min, max, abs, hypot, sin, cos, round } = Math;
type Frame = { w: number; h: number; mask: Float32Array; warm: Float32Array; isolated: boolean };

// Distance to reliable highlights and steep changes in the original photograph.
// A compact reflection gets more room than a long contour. Integrate on the
// coarse field to avoid an image-sized distance buffer.
export function clearance(
  source: Source,
  w: number,
  h: number,
  f: ReturnType<typeof field>,
  scale: number,
) {
  const { W, H, step } = f;
  const dist = new Float32Array(W * H).fill(100);
  const { fine, edge } = source;
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = x + y * w,
        j = Math.floor(x / step) + Math.floor(y / step) * W;
      if (edge[i] > 0.275) dist[j] = min(dist[j], -scale * 3);
      if (fine[i] > 0.94 || fine[i] > fine[i - 1] || fine[i] > fine[i + 1]) continue;
      const flash = glintAt(fine, w, x, y);
      if (flash && flash.contrast > 0.105) dist[j] = min(dist[j], -scale * 7);
    }
  const { light, index } = f;
  for (let y = 0, j = 0; y < H; y++)
    for (let x = 0; x < W; x++, j++) {
      if (
        max(
          abs(light[index(x - 3, y)] - light[index(x + 3, y)]),
          abs(light[index(x, y - 3)] - light[index(x, y + 3)]),
        ) > 0.52
      )
        dist[j] = min(dist[j], -scale * 5);
    }
  for (const sign of [1, -1]) {
    for (let i = 0; i < dist.length; i++) {
      const j = sign > 0 ? i : dist.length - 1 - i;
      if ((sign > 0 ? j % W : W - 1 - (j % W)) > 0) dist[j] = min(dist[j], dist[j - sign] + 1);
      const k = j - sign * W;
      if (k < 0 || k >= dist.length) continue;
      dist[j] = min(dist[j], dist[k] + 1);
      if (j % W > 0) dist[j] = min(dist[j], dist[k - 1] + 1.414);
      if (j % W < W - 1) dist[j] = min(dist[j], dist[k + 1] + 1.414);
    }
  }
  return dist;
}

// The original ink drawing is the undercoat. New marks have a separate seed and
// layer, so they can be inspected or removed without resampling existing lines.
export function strands(
  frame: Frame,
  source: Source,
  settings: ReturnType<typeof resolve>,
  face: Face | null,
) {
  const { w, h, mask, warm, isolated } = frame;
  const { fine, edge } = source;
  const portrait = settings.subject === 'person';
  const f = field(source, w, h, 'midpoint');
  const { direction, trust, step, index, trace } = f;
  const guards: number[] = [],
    strays: number[] = [];
  let seed = (settings.seed ?? 928371) ^ 0x77a31926;
  const r = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const g = () => r() + r() + r() - 1.5;
  const at = (x: number, y: number) => min(w - 1, max(0, round(x))) + w * min(h - 1, max(0, round(y)));
  const scale = settings.side / 1376;
  const space = clearance(source, w, h, f, scale);
  const activity = blur(edge, w, h, 16 * scale);
  // Leave room for the original eyes, brow, nose and lips on a reliable portrait.
  // With no reliable pattern only image evidence can veto a path.
  const excluded = (x: number, y: number) => {
    if (!face) return false;
    const d = face.right.x - face.left.x;
    const tilt = (face.right.y - face.left.y) / d;
    const u = (x - face.left.x) / d - 0.5,
      v = (y - face.left.y) / d - tilt * (u + 0.5);
    return (
      (abs(u) < 0.92 && v > -0.46 && v < 0.88) ||
      (abs(x - face.mouth.x) < 0.69 * d && abs(y - face.mouth.y) < 0.36 * d)
    );
  };
  // Test the actual cubic, including the loosened tip. A short bright reflection
  // or abrupt step vetoes a stroke even when both endpoints have similar values.
  function clear(p: number[], d: number, travel: number, tip: boolean) {
    const samples = max(6, Math.ceil(travel / 2));
    for (let j = 0; j <= samples; j++) {
      const t = j / samples,
        s = 1 - t;
      const x = s ** 3 * p[0] + 3 * s * s * t * p[2] + 3 * s * t * t * p[4] + t ** 3 * p[6];
      const y = s ** 3 * p[1] + 3 * s * s * t * p[3] + 3 * s * t * t * p[5] + t ** 3 * p[7];
      if (x < 1 || y < 1 || x >= w - 1 || y >= h - 1 || excluded(x, y)) return false;
      const i = at(x, y);
      const loose = tip && isolated && t > 0.68 && mask[i] < 0.5;
      if (space[index(x / step, y / step)] < scale) return false;
      if (!loose && (mask[i] < 0.38 || edge[i] > 0.18 || abs(fine[i] - d) > 0.116)) return false;
      if (loose && (d > 0.55 || abs(fine[i] - d) > 0.19)) return false;
    }
    return true;
  }

  for (let y = 2; y < f.H - 2; y++)
    for (let x = 2; x < f.W - 2; x++) {
      const j = index(x, y),
        t = trust[j];
      if (t < 0.19 || r() > 0.18 * t || space[j] < scale * 1.25) continue;
      const X = step * x,
        Y = step * y,
        i = at(X, Y),
        d = fine[i];
      if (d < 0.061 || d > 0.94 || mask[i] < 0.47 || edge[i] > 0.138 || excluded(X, Y)) continue;
      if (!isolated && (d < 0.135 || activity[i] < 0.011 || (activity[i] < 0.021 && d < 0.28)))
        continue;
      if (portrait && (d < 0.32 + 0.32 * warm[i] || (t < 0.43 && warm[i] > 0.31))) continue;
      const a = direction[j],
        nx = -sin(a),
        ny = cos(a);
      const reach = 4 + round(r() * 5 * scale);
      const l = fine[at(X + nx * reach, Y + ny * reach)],
        b = fine[at(X - nx * reach, Y - ny * reach)];
      if (max(abs(l - d), abs(b - d)) > 0.132) continue;
      // A local extremum with similar values to either side distinguishes a
      // surface strand from a single boundary such as a lip or a nostril.
      const relief = d - (l + b) / 2;
      if (abs(relief) < 0.005 || abs(l - b) > abs(relief) * 2.3 + 0.006) continue;
      const steps = max(3, round((4 + 8 * r() + 3 * t) * settings.length * scale));
      const left = trace(x, y, -1, steps),
        right = trace(x, y, 1, steps);
      if (min(left.n, right.n) < 2 || left.n + right.n < 6) continue;
      const length = step * (left.n + right.n);
      const span = length / 3;
      const dark = relief > 0;
      const strength =
        (0.087 + 0.31 * smooth(abs(relief) * 15)) *
        settings.ink *
        (0.58 + 0.47 * t) *
        (0.48 + 0.52 * smooth((space[j] / scale - 1) / 6)) *
        (isolated ? 1 : 0.42 + 0.58 * smooth((activity[i] - 0.008) * 22));
      const count = 2 + Math.floor(4 * r());
      const rim = isolated && mask[i] < 0.96;
      for (let k = 0; k < count; k++) {
        const tip = k === count - 1 && r() < (rim ? 0.8 : 0.26);
        const fraction = (tip ? 0.94 : 0.56) + 0.38 * r();
        const offset = ((k + r() * 0.5) / count - 0.5) * min(10, length * 0.154);
        const move = offset * (tip ? 1.32 : 0.24) + g() * (tip ? 3.7 : 0.68);
        const drift = g() * (tip ? 4.9 : 1.07);
        const x0 = X + (step * left.X - X) * fraction + offset * nx;
        const y0 = Y + (step * left.Y - Y) * fraction + offset * ny;
        const x1 = X + (step * right.X - X) * fraction + move * nx;
        const y1 = Y + (step * right.Y - Y) * fraction + move * ny;
        const l = span * fraction;
        const p = [
          x0,
          y0,
          x0 + l * cos(left.theta) + drift * nx,
          y0 + l * sin(left.theta) + drift * ny,
          x1 - l * cos(right.theta) + drift * nx,
          y1 - l * sin(right.theta) + drift * ny,
          x1,
          y1,
        ];
        if (!clear(p, d, length * fraction, tip)) continue;
        const width = tip ? 0.43 + 0.22 * r() : 0.59 + 0.63 * r();
        const amount = clamp(strength * (0.63 + 0.65 * r()) * (tip ? 0.62 : 1));
        const ink = dark ? (r() < 0.78 ? 0 : 1) : 3;
        if (hypot(x1 - x0, y1 - y0) > 6) (tip ? strays : guards).push(...p, width, amount, ink);
      }
    }
  return { guards, strays };
}
