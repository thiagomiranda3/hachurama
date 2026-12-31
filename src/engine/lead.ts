// The grading chart and nanoindentation measurements have different
// sources. Darkness, mechanical hardness and wear need separate scales.
// See docs/PAPER.md for calibration, literature and limits.
export const grades = [
  '9H',
  '8H',
  '7H',
  '6H',
  '5H',
  '4H',
  '3H',
  '2H',
  'H',
  'F',
  'HB',
  'B',
  '2B',
  '3B',
  '4B',
  '5B',
  '6B',
  '7B',
  '8B',
  '9B',
] as const;
export type Grade = (typeof grades)[number];

// Pooled adjacent violators on the two darkest strips of each swatch.
// Measurements of nearby grades overlap. Preserve those ties.
export const densities = [
  0.139226, 0.210046, 0.210046, 0.210046, 0.210046, 0.27312, 0.27312, 0.437563, 0.437563, 0.495012,
  0.597278, 0.647474, 0.647474, 0.647474, 0.647474, 0.72609, 0.759503, 0.78766, 0.792679, 0.798715,
] as const;

// MPa from Table I in The physics of pencil drawing. Keep the reported
// inversion of B and 2B instead of imposing a strict manufacturer scale.
const anchors = [
  [5, 1100],
  [7, 884],
  [10, 600],
  [11, 262],
  [12, 332],
  [14, 117],
  [16, 50],
] as const;
const { exp, log, log1p, cos, sin, hypot, max, min } = Math;
export function lead(grade: Grade) {
  const n = grades.indexOf(grade);
  if (n < 0) throw new RangeError('Unknown pencil grade');
  let j = 1;
  while (j < anchors.length - 1 && n > anchors[j][0]) j++;
  const [low, a] = anchors[j - 1],
    [high, b] = anchors[j];
  const measured = n === low || n === high;
  const outside = n < anchors[0][0] || n > anchors[anchors.length - 1][0];
  const h =
    n === low
      ? a
      : n === high
        ? b
        : min(1650, max(26, exp(log(a) + ((n - low) / (high - low)) * log(b / a))));
  return {
    grade,
    hardness: h,
    origin: measured ? 'measured' : outside ? 'extrapolated' : 'interpolated',
    optical: -log1p(-densities[n]),
    hardnessRatio: h / (h + 362),
  };
}
export type Lead = ReturnType<typeof lead>;

// Carry tip state independently of the drawing coordinates. Keep all
// distances in mm, force in N and wear volume in cubic mm.
export class Point {
  lead: Lead;
  radius: number;
  volume = 0;
  phase = 0;
  distance = 0;
  private base: number;
  private random: number;
  private crack = 0;
  constructor(grade: Grade = 'HB', radius = 0.112, seed = 123) {
    this.lead = lead(grade);
    this.radius = this.base = radius;
    this.random = seed >>> 0;
  }
  turn(angle: number) {
    this.phase += angle;
  }
  advance(mm: number, newtons: number, roughness = 1) {
    if (!(mm > 0) || !(newtons > 0)) return;
    this.distance += mm;
    // Archard sliding wear. The wear coefficient and cone angle are
    // explicit assumptions. The contact face grows as the tip recedes.
    this.volume += (0.0031 * newtons * mm * max(0, roughness)) / this.lead.hardness;
    this.radius = min(0.94, Math.cbrt(this.base ** 3 + this.volume * 0.32));
  }
  contact(direction: number, tilt: number) {
    const side = sin(tilt),
      wear = 1 - this.base / this.radius;
    const flat = this.radius * (1 + side * side * (1.28 + wear));
    const narrow = this.radius * (1 - 0.48 * wear);
    return hypot(narrow * cos(direction - this.phase), flat * sin(direction - this.phase));
  }
  // Stress and distance, rather than frame rate, drive a short missing
  // section of an overloaded stroke. One call per fixed sample interval.
  continuity(mm: number, force: number, protectedMark = false) {
    if (!(mm > 0)) return 1;
    const consumed = min(mm, this.crack);
    this.crack -= consumed;
    if (protectedMark) return 1;
    const stress = force / (Math.PI * this.radius ** 2);
    const excess = max(0, stress / Math.sqrt(this.lead.hardness) - 1.73);
    if (!excess && !consumed) return 1;
    this.random = (Math.imul(this.random, 1664525) + 1013904223) >>> 0;
    if (!this.crack && this.random / 4294967296 < 1 - exp(-min(1.8, excess) * mm * 0.147)) {
      this.crack = 0.075 + (0.25 * (this.random & 4095)) / 4095;
    }
    return 1 - (0.98 * consumed) / mm;
  }
}
