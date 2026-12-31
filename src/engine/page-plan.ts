import { prepareEmphasis, type Emphasis } from './emphasis.ts';
import { smooth } from './focus.ts';
import { solveAxes, type FixedAxis } from './axis-field.ts';
import { planRuns } from './gesture-plan.ts';
import type { Sketch } from './types.ts';
import type { frameData, analyze } from './analysis.ts';

const { min, max, abs, hypot, sin, cos, atan2, round } = Math;
type Frame = ReturnType<typeof frameData>;
type Light = ReturnType<typeof analyze>;
export interface Refuge {
  x: number;
  y: number;
  radius: number;
}
export interface PagePlan extends Emphasis {
  axes?: boolean;
  gestures?: boolean;
  detail?: boolean;
  fixed?: readonly FixedAxis[];
  protect?: readonly Refuge[];
}
const clampTo = (t: number, d: number) => min(d, max(-d, t));

// A cubic stays inside its control polygon. Test the bounding rectangle,
// including ink width and a little room for a neighboring reinforcement.
// This deliberately errs on the side of protecting an extra curve.
export function pinCurve(p: Float32Array, i: number, discs: readonly Refuge[], extra = 0) {
  const left = min(p[i], p[i + 2], p[i + 4], p[i + 6]),
    top = min(p[i + 1], p[i + 3], p[i + 5], p[i + 7]);
  const right = max(p[i], p[i + 2], p[i + 4], p[i + 6]),
    bottom = max(p[i + 1], p[i + 3], p[i + 5], p[i + 7]);
  return discs.some(
    (d) =>
      hypot(max(left - d.x, 0, d.x - right), max(top - d.y, 0, d.y - bottom)) <=
      d.radius + p[i + 8] + extra,
  );
}

function turn(p: Float32Array, i: number, x: number, y: number, angle: number) {
  const a = cos(angle),
    b = sin(angle);
  for (let k = i; k < i + 8; k += 2) {
    const u = p[k] - x,
      v = p[k + 1] - y;
    p[k] = x + a * u - b * v;
    p[k + 1] = y + b * u + a * v;
  }
}

export function composePlan(source: Sketch, f: Frame, light: Light, options: PagePlan) {
  const { w, h } = f,
    scale = max(w, h) / 1376;
  if (w !== source.w - 2 * source.margin || h !== source.h - 2 * source.margin)
    throw Error('Plan and drawing differ in scale.');
  if (source.continuous) throw Error('The continuous style owns its gesture order.');
  const { protect = [], fixed = [] } = options;
  const { fine, mid } = light;
  const plan = prepareEmphasis(source, f, light, options);
  const field = options.axes ? solveAxes(w, h, light, fixed) : null;
  const pos = (x: number, y: number) => min(w - 1, max(0, round(x))) + w * min(h - 1, max(0, round(y)));
  const point = source.points.slice(),
    n = source.count;
  const art = {
    ...source,
    points: point,
    toneMix: source.toneMix?.slice(),
    tipPressure: source.tipPressure?.slice(),
  };
  const guarded = new Uint8Array(n);
  let tilted = 0,
    moved = 0,
    protectedCount = 0,
    first = 0;
  for (const layer of source.layers) {
    const donors: number[] = [],
      anchors: number[] = [];
    const p = point;
    for (let j = first, i = first * 11; j < layer.end; j++, i += 11) {
      if (p[i + 10] === 3) continue;
      const x = (p[i] + p[i + 6] + 3 * (p[i + 2] + p[i + 4])) / 8;
      const y = (p[i + 1] + p[i + 7] + 3 * (p[i + 3] + p[i + 5])) / 8;
      const dx = p[i + 6] - p[i],
        dy = p[i + 7] - p[i + 1],
        size = hypot(dx, dy);
      if (
        size < 0.59 * scale ||
        (protect.length && pinCurve(p, i, protect, 4 * scale)) ||
        plan.protectedAt(x, y)
      ) {
        guarded[j] = 1;
        protectedCount++;
        continue;
      }
      const { z, focus, strength, shade, quiet } = plan.evaluate(p, i, x, y, dx, dy, size, layer.name);
      if (field && quiet > 0.03 && size < 62 * scale && size > 3 * scale) {
        const axis = field.read(x, y),
          diff = 2 * (axis.angle - atan2(dy, dx));
        const swing = 0.5 * atan2(sin(diff), cos(diff));
        const angle = quiet * clampTo(swing, 0.45) * smooth((axis.confidence - 0.25) / 0.6) * 0.81;
        if (abs(angle) > 0.002) {
          turn(p, i, x, y, angle);
          if (protect.length && pinCurve(p, i, protect)) p.set(source.points.subarray(i, i + 8), i);
          else tilted++;
        }
      }
      if (!options.detail || size < 3 * scale || size > 39 * scale) continue;
      if (focus < 0.26 && strength > 0.019 && p[i + 9] < 0.62 && shade < 0.92) donors.push(i);
      if (
        focus > 0.79 &&
        strength > 0.021 &&
        strength < 0.121 &&
        shade > 0.18 &&
        shade < 0.72 &&
        shade > mid[z] - 0.014 &&
        p[i + 9] > 0.033 &&
        p[i + 9] < 0.53
      )
        anchors.push(i);
    }
    // Replace one weak outlying pass with a short neighbor of a measured
    // dark-side accent. Split its load with the original to avoid doubling
    // the contrast or adding a mark to the plate. Stay inside this layer.
    const take = min(
      anchors.length,
      Math.floor(donors.length * 0.49),
      Math.floor(0.082 * (layer.end - first)),
    );
    for (let k = 0; k < take; k++) {
      const from = anchors[Math.floor(((k + 0.5) * anchors.length) / take)];
      const to = donors[Math.floor(((k + 0.5) * donors.length) / take)];
      const vx = p[from + 6] - p[from],
        vy = p[from + 7] - p[from + 1],
        size = hypot(vx, vy);
      const x = (p[from] + p[from + 6]) / 2,
        y = (p[from + 1] + p[from + 7]) / 2;
      const reach = min(2.3 * scale, 0.83 * scale + 0.62 * p[from + 8]);
      const a = (vy / size) * reach,
        b = (-vx / size) * reach;
      const plus = pos(x + a, y + b),
        minus = pos(x - a, y - b);
      const sign = fine[plus] > fine[minus] ? 1 : -1;
      const z = sign > 0 ? plus : minus;
      if (abs(fine[z] - fine[pos(x, y)]) > 0.113 || f.mask[z] < 0.87) continue;
      const u = sign * a,
        v = sign * b;
      if (plan.protectedAt(x + u, y + v)) continue;
      for (let r = 0; r < 8; r += 2) {
        p[to + r] = x + u + 0.75 * (p[from + r] - x);
        p[to + r + 1] = y + v + 0.75 * (p[from + r + 1] - y);
      }
      if (protect.length && pinCurve(p, to, protect)) {
        p.set(source.points.subarray(to, to + 8), to);
        continue;
      }
      const pressure = p[from + 9];
      p[to + 8] = p[from + 8] * 0.72;
      p[to + 9] = pressure * 0.48;
      p[to + 10] = p[from + 10];
      p[from + 9] = pressure * 0.692;
      if (art.toneMix) art.toneMix[to / 11] = art.toneMix[from / 11];
      if (art.tipPressure) art.tipPressure[to / 11] = art.tipPressure[from / 11];
      moved++;
    }
    first = layer.end;
  }
  const runs = options.gestures ? planRuns(art, guarded) : null;
  const stats = {
    ...plan.stats,
    tilted,
    moved,
    protectedCount,
    axis: field && {
      energy: field.energy,
      initial: field.energyBefore,
      residual: field.residual,
      iterations: field.iterations,
    },
    gestures: runs?.stats,
  };
  return { art: runs?.art ?? art, stats, field, runs, guarded };
}
