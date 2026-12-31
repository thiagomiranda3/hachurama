// Continuous field in mm. Coordinates are absolute throughout. Moving
// a tile boundary or the origin of a strip must not restart the fibers.
import { clamp, smooth } from './focus.ts';
const { floor, imul, cos, sin, exp, log, abs } = Math;
export type Stock = 'printing' | 'kraft';
const parameters = {
  printing: [5.19, 1.41, 1.29],
  kraft: [5.99, 2.22, 1.83],
} as const;
// Repeated 6B strokes, Tables S1 and S2 as described in docs/PAPER.md.
// Approximate saturation by the fiftieth pass. Calibrate the exponential
// on the twentieth pass. Forces in the experiments are not known.
export function paperFit(stock: Stock = 'printing') {
  const [initial, twenty, limit] = parameters[stock];
  const residual = limit / initial;
  const decay = -log((twenty - limit) / (initial - limit)) / 20;
  return { initial, residual, decay };
}
export function remaining(fit: ReturnType<typeof paperFit>, dose: number) {
  return fit.residual + (1 - fit.residual) * exp(-fit.decay * dose);
}

function hash(a: number, b: number, s: number) {
  let k = imul(a, 0x4b89a3d3) ^ imul(b, 0xc2b2ae35) ^ s;
  k = imul(k ^ (k >>> 16), 0x7feb352d);
  k = imul(k ^ (k >>> 15), 0x846ca68b);
  return ((k ^ (k >>> 16)) >>> 0) / 4294967296 - 0.5;
}
function value(x: number, y: number, seed: number) {
  const a = floor(x),
    b = floor(y),
    u = smooth(x - a),
    v = smooth(y - b);
  return (
    (1 - v) * ((1 - u) * hash(a, b, seed) + u * hash(a + 1, b, seed)) +
    v * ((1 - u) * hash(a, b + 1, seed) + u * hash(a + 1, b + 1, seed))
  );
}

export function fibers(seed: number, angle = 0) {
  const c = cos(angle),
    s = sin(angle);
  const tooth = (x: number, y: number) => {
    const u = x * c + y * s,
      v = y * c - x * s;
    // Long aligned fibers and a less aligned crossing family, plus the
    // individual roughness of the impressions between shorter fibers.
    const wander = 0.048 * value(u / 0.55, v / 0.59, seed ^ 0x6ec165);
    return (
      3.14 *
      (value(u / 0.46, (v + wander) / 0.047, seed) +
        0.7 * value((0.43 * u + 0.903 * v) / 0.287, (-0.903 * u + 0.43 * v) / 0.056, seed ^ 1453) +
        0.8 * value(u / 0.039, v / 0.046, seed ^ 37331) +
        0.32 * value(u / 0.28, v / 0.244, seed ^ 4532))
    );
  };
  return tooth;
}

// Pressure creates a finite contact patch. Deep grooves remain pale
// under a light crossing. A burnisher reaches further into the valleys.
export function contact(z: number, force: number, polish: number, groove: number) {
  const top = 0.5 + 0.22 * z * (1 - 0.52 * polish);
  return smooth((top - 0.59 + 0.62 * force + 0.091 * polish - 0.65 * groove * (1 - force)) / 0.36);
}
export function bearing(z: number, force: number, polish: number, groove: number) {
  const q = contact(z, clamp(force), polish, groove);
  return q * (0.62 + 0.38 * clamp(1 - abs(z) * 0.17));
}
