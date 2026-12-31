import { clamp, sample, smooth } from './focus.ts';
import type { analyze } from './analysis.ts';

const { max, min, hypot, cos, sin, atan2, round, abs, ceil } = Math;

export interface FixedAxis {
  x: number;
  y: number;
  radius: number;
  angle: number;
}
type Guides = Pick<ReturnType<typeof analyze>, 'fine' | 'angle' | 'flow' | 'edge' | 'mid'>;

// A weighted graph Laplacian plus a strictly positive data term is
// symmetric positive definite. Eliminate the fixed brush values from
// the unknowns before conjugate gradients. Jacobi scaling reduces the
// influence of high contrast on the stopping time.
function system(
  w: number,
  h: number,
  screen: Float64Array,
  right: Float64Array,
  down: Float64Array,
  fixed: Uint8Array,
) {
  const n = w * h;
  const diagonal = new Float64Array(n);
  for (let i = 0; i < n; i++)
    diagonal[i] = screen[i] + right[i] + down[i] + (i ? right[i - 1] : 0) + (i >= w ? down[i - w] : 0);
  function solve(goal: Float64Array) {
    const value = goal.slice(),
      r = new Float64Array(n),
      dir = new Float64Array(n),
      q = new Float64Array(n);
    const product = (a: Float64Array) => {
      for (let i = 0; i < n; i++) {
        let v = diagonal[i] * a[i];
        if (i) v -= right[i - 1] * a[i - 1];
        if (i + 1 < n) v -= right[i] * a[i + 1];
        if (i >= w) v -= down[i - w] * a[i - w];
        if (i + w < n) v -= down[i] * a[i + w];
        q[i] = fixed[i] ? 0 : v;
      }
    };
    product(value);
    let rho = 0;
    for (let i = 0; i < n; i++) {
      if (fixed[i]) continue;
      r[i] = goal[i] * screen[i] - q[i];
      dir[i] = r[i] / diagonal[i];
      rho += r[i] * dir[i];
    }
    const tolerance = max(1e-20, rho * 1e-12),
      initial = rho;
    let iterations = 0;
    for (; iterations < 128 && rho > tolerance; iterations++) {
      product(dir);
      let denom = 0;
      for (let i = 0; i < n; i++) denom += dir[i] * q[i];
      if (!(denom > 0)) break;
      const alpha = rho / denom;
      let next = 0;
      for (let i = 0; i < n; i++) {
        value[i] += alpha * dir[i];
        r[i] -= alpha * q[i];
        next += (r[i] * r[i]) / diagonal[i];
      }
      const beta = next / rho;
      for (let i = 0; i < n; i++) dir[i] = r[i] / diagonal[i] + beta * dir[i];
      rho = next;
    }
    return { value, iterations, residual: Math.sqrt(rho / max(initial, 1e-20)) };
  }
  return solve;
}

// Orientations are axes, so solve twice in cos(2a), sin(2a). Normalizing
// inside the iterations would change the quadratic. Weak resultant length
// means incompatible neighbors and sends a mark back to its own tangent.
export function solveAxes(
  W: number,
  H: number,
  guide: Guides,
  brush: readonly FixedAxis[] = [],
  stride = max(3, round(max(W, H) / 175)),
) {
  const step = max(1, round(stride)),
    width = max(2, ceil(W / step)),
    height = max(2, ceil(H / step)),
    n = width * height;
  const make = () => new Float64Array(n);
  const a = make(),
    b = make(),
    ink = make(),
    screen = make(),
    right = make(),
    down = make(),
    fixed = new Uint8Array(n);
  const center = (i: number, size: number) => min(size - 1, (i + 0.5) * step - 0.5);
  const pos = (x: number, y: number) => min(W - 1, max(0, round(x))) + W * min(H - 1, max(0, round(y)));
  for (let y = 0, i = 0; y < height; y++)
    for (let x = 0; x < width; x++, i++) {
      const u = center(x, W),
        v = center(y, H);
      let X = 0,
        Y = 0,
        sum = 0;
      for (let l = -1; l <= 1; l++)
        for (let k = -1; k <= 1; k++) {
          const j = pos(u + k * step * 0.316, v + l * step * 0.316);
          const weight = min(0.16, guide.edge[j]),
            t = 2 * guide.angle[j];
          X += cos(t) * weight;
          Y += sin(t) * weight;
          sum += weight;
        }
      const j = pos(u, v);
      ink[i] = guide.mid[j];
      const magnitude = hypot(X, Y);
      const accuracy = clamp(magnitude / (sum + 0.066));
      const mix = smooth(magnitude / 0.47) * accuracy;
      const confidence = 0.34 + 3.91 * mix * mix;
      const base = 2 * guide.flow[j];
      screen[i] = confidence;
      // Keep the multiscale flow as the data term in flat patches.
      // Raw image tangents are ill conditioned there. Permit a modest
      // contribution only where both estimators see a clear structure.
      const weight = 0.16 * mix * smooth((guide.edge[j] - 0.043) / 0.12);
      const phi = atan2(
        (weight * Y) / max(0.01, magnitude) + sin(base),
        (weight * X) / max(0.01, magnitude) + cos(base),
      );
      a[i] = cos(phi);
      b[i] = sin(phi);
      for (const pin of brush) {
        if (hypot(u - pin.x, v - pin.y) > pin.radius) continue;
        a[i] = cos(2 * pin.angle);
        b[i] = sin(2 * pin.angle);
        fixed[i] = 1;
      }
    }
  for (let i = 0; i < n; i++) {
    const link = (j: number) => {
      const x = center(i % width, W),
        y = center(Math.floor(i / width), H);
      const k = pos(x + (j === i + 1 ? 0.5 * step : 0), y + (j === i + 1 ? 0 : 0.5 * step));
      const delta = max(
        abs(ink[i] - ink[j]),
        abs(guide.fine[k] - (ink[i] + ink[j]) * 0.5),
        guide.edge[k] * 0.66,
      );
      return 1 / (1 + (delta / 0.078) ** 4);
    };
    if ((i + 1) % width) right[i] = link(i + 1);
    if (i + width < n) down[i] = link(i + width);
  }
  const solve = system(width, height, screen, right, down, fixed),
    X = solve(a),
    Y = solve(b);
  const x = Float32Array.from(X.value),
    y = Float32Array.from(Y.value);
  function energy(u: ArrayLike<number>, v: ArrayLike<number>) {
    let total = 0;
    for (let i = 0; i < n; i++) {
      total += screen[i] * ((u[i] - a[i]) ** 2 + (v[i] - b[i]) ** 2);
      if (right[i]) total += right[i] * ((u[i] - u[i + 1]) ** 2 + (v[i] - v[i + 1]) ** 2);
      if (down[i]) total += down[i] * ((u[i] - u[i + width]) ** 2 + (v[i] - v[i + width]) ** 2);
    }
    return total;
  }
  function read(u: number, v: number) {
    for (let j = brush.length - 1; j >= 0; j--) {
      const pin = brush[j];
      if (hypot(u - pin.x, v - pin.y) <= pin.radius) return { angle: pin.angle, confidence: 1 };
    }
    const p = (u + 0.5) / step - 0.5,
      q = (v + 0.5) / step - 0.5;
    const tx = sample(x, width, height, p, q),
      ty = sample(y, width, height, p, q);
    const confidence = clamp(hypot(tx, ty));
    const k = pos(u, v),
      base = 2 * guide.flow[k];
    // The normalized direction is singular at zero. Retain the original
    // local axis when a flat-area vote is ambiguous. Hard pins take precedence.
    const prior = brush.length ? 0 : 0.64 * (1 - smooth((confidence - 0.46) / 0.51));
    return { angle: 0.5 * atan2(ty + prior * sin(base), tx + prior * cos(base)), confidence };
  }
  return {
    width,
    height,
    step,
    read,
    x,
    y,
    fixed,
    residual: max(X.residual, Y.residual),
    iterations: max(X.iterations, Y.iterations),
    energyBefore: energy(a, b),
    energy: energy(x, y),
  };
}
