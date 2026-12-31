import { horizon } from './coast.ts';
import { tensor } from './analysis.ts';
import { clearance } from './clearance.ts';
import { blur, clamp, smooth } from './focus.ts';
import { study } from './framing.ts';
import type { Sketch } from './types.ts';

const { abs, atan2, cos, hypot, max, min, sin } = Math;
type Grid = ReturnType<typeof study>;

// White water is broken light beside dark water. Require a band with many
// local changes in both directions, stronger across the crest. A single
// horizontal edge, a saturated blue field or a row of glints is insufficient.
export function fronts(grid: Grid) {
  const { w, h, Y, A, B } = grid;
  if (w < 100 || h < 88) return;
  const n = w * h;
  const fine = blur(Y, w, h, 1),
    base = blur(Y, w, h, 12);
  const axis = tensor(fine, w, h, 2, 8);
  // A narrow dark ridge or a bright crest produces a local extremum
  // across the front at one of two scales. Ignore perfectly smooth stripes.
  const caps = new Float32Array(n);
  const peaks = new Float32Array(n),
    colored = new Float32Array(n);
  const [ripple, light, color, tint, shade] = Array.from({ length: 5 }, () => new Float32Array(n));
  let depth = 0;
  for (let y = 2; y < h - 2; y++) {
    let row = 0;
    for (let x = 2, i = y * w + 2; x < w - 2; x++, i++) {
      const east = abs(Y[i - 1] - Y[i + 1]);
      const north = abs(Y[i - w] - Y[i + w]);
      const grain = abs(Y[i] - fine[i]);
      if (
        ((A[i] < 1 && B[i] < 14) || (B[i] < -4 && A[i] < 32)) &&
        Y[i] < 146 &&
        axis.X[i] > 0.25 &&
        east > 1.5
      ) {
        for (let d = w; d <= 2 * w; d += w) {
          const a = Y[i] - Y[i - d],
            b = Y[i] - Y[i + d];
          if (a * b > 0 && min(abs(a), abs(b)) > 4) peaks[i] = 1;
        }
      }
      if (peaks[i] && Y[i] > 40 && axis.X[i] > 0.32 && (A[i] < -7 || B[i] < -14)) {
        colored[i] = 1;
        row++;
      }
      // Pale, locally bright crests distinguish white water from saturated
      // blue ripples on the surface of an otherwise calm sea.
      caps[i] = smooth((Y[i] - 0.39 * hypot(A[i], B[i]) - 95) / 38) * smooth((Y[i] - base[i] - 5) / 18);
      ripple[i] = min(1, east / 9, north / 15, grain / 6);
      light[i] = clamp((Y[i] - base[i] - 10) / 29) * clamp((Y[i] - 81) / 47);
      shade[i] = clamp((base[i] - Y[i] - 8) / 21);
      color[i] = smooth((19 - B[i]) / 14) * smooth((24 - A[i]) / 21);
      tint[i] = max(
        smooth((-A[i] - 1) / 16) * smooth((21 - B[i]) / 14),
        smooth((-B[i] - 4) / 11) * smooth((46 - A[i]) / 26),
      );
    }
    if (row > w * 0.03) depth++;
  }
  // A narrow blue band can grow beyond its physical width when averaged.
  if (depth < 0.07 * h) return;
  // Snow on dark ground can have strong, repeated ridges too. Require
  // several cool ripples in the same neighborhood over a substantial area.
  // Isolated flecks and almost neutral shadows do not qualify.
  const related = blur(colored, w, h, 9);
  let surface = 0;
  for (let i = 0; i < n; i++) if (related[i] > 0.07) surface++;
  if (surface < 0.06 * n) return;
  // Keep the small grain and the larger light-to-shadow jump separate.
  const pattern = blur(peaks, w, h, 9);
  const grains = blur(ripple, w, h, 5),
    bright = blur(light, w, h, 6),
    dark = blur(shade, w, h, 6);
  const cool = blur(color, w, h, 6),
    blue = blur(tint, w, h, 9);
  const crest = blur(caps, w, h, 13);
  const strength = new Float32Array(n);
  let area = 0,
    widest = 0,
    span = 0;
  for (let y = 0, i = 0; y < h; y++) {
    let row = 0,
      width = 0;
    for (let x = 0; x < w; x++, i++) {
      const water = max(smooth((cool[i] - 0.4) / 0.46), smooth((blue[i] - 0.45) / 0.34));
      const lift = smooth((bright[i] - 0.026) / 0.125) * smooth((dark[i] - 0.03) / 0.096);
      const score = water * lift * smooth((grains[i] - 0.081) / 0.157);
      strength[i] = score;
      row += pattern[i];
      if (score > 0.4 && axis.X[i] > 0.43 && blue[i] > 0.08) {
        area++;
        width++;
      }
    }
    widest = max(widest, row);
    span = max(span, width);
  }
  if (area < n * 0.009 || widest < w * 0.11 || span < w * 0.28) return;
  // Reject rows of reflected windows, metal trim and railings. Check the
  // entire foreground. Limit the contribution of each column so one mast
  // or tree against the sea cannot suppress a wide wave.
  const level = horizon(grid)?.level;
  const orient = tensor(Y, w, h, 1, 3);
  const top = Math.floor((level ?? 0) * h);
  const cap = 0.04 * (h - top);
  let uprights = 0;
  for (let x = 0; x < w; x++) {
    let column = 0;
    for (let i = top * w + x; i < n; i += w) if (grid.E[i] > 48 && orient.X[i] < -0.4) column++;
    uprights += min(column, cap);
  }
  if (uprights > 0.1 * w * cap) return;
  const nearby = blur(strength, w, h, 12),
    extended = blur(pattern, w, h, 18);

  const rough = blur(
    Float32Array.from(Y, (y, i) => Number(abs(y - fine[i]) > 9)),
    w,
    h,
    8,
  );
  const red = blur(A, w, h, 9),
    green = blur(B, w, h, 9);
  // A horizon is optional. When reliable, leave the far shore alone.
  const turnX = blur(axis.X, w, h, 14),
    turnY = blur(axis.Y, w, h, 14);
  for (let i = 0; i < n; i++) {
    // Extend into the first shadow below a crest but exclude warm sand and
    // stationary edges that have no neighboring water.
    const mix = 2 / 3;
    axis.X[i] += (turnX[i] - axis.X[i]) * mix;
    axis.Y[i] += (turnY[i] - axis.Y[i]) * mix;
    const texture = smooth((rough[i] - 0.25) / 0.15);
    const sea = max(texture, smooth(max(-red[i] - 6, -green[i] - 8) / 10));
    const active =
      smooth((grains[i] - 0.1) / 0.15) * smooth((max(pattern[i], extended[i]) - 0.02) / 0.07);
    const region = max(strength[i], nearby[i] * 2);
    strength[i] =
      sea * active * region * smooth((axis.X[i] + 0.2) / 0.4) * smooth((crest[i] - 0.057) / 0.084);
  }
  let coverage = 0;
  for (let y = 0; y < h; y++) {
    let support = 0;
    for (let i = y * w; i < (y + 1) * w; i++) support += min(1, strength[i]);
    const shore = level === undefined ? 1 : smooth((y / h - level - 0.05) / 0.05);
    const trust = shore * smooth((support / w - 0.1) / 0.1);
    for (let i = y * w; i < (y + 1) * w; i++) {
      strength[i] = min(1.45 * strength[i] * trust, 1);
      coverage += strength[i];
    }
  }
  // A distant ridge can also appear blue. Require enough of the actual
  // foreground to contain broken light, after excluding the skyline.
  const confidence = smooth((coverage / n - 0.035) / 0.04) * smooth((surface / n - 0.06) / 0.035);
  if (!confidence) return;
  if (confidence < 1) for (let i = 0; i < n; i++) strength[i] *= confidence;
  return { strength, axis, red, orient };
}

// At a bright rim, detect a small opaque object from its local change
// of hue even if its value is close to water in shadow.
function protect(grid: Grid, red: Float32Array, orient: ReturnType<typeof tensor>) {
  const { w, h, Y, A, B, E } = grid;
  const stride = w + 1;
  const local = blur(Y, w, h, 8);
  // A breaking surface changes luminance quickly. Its color usually varies
  // with it. Regress the warm channel on local luminance and guard clusters
  // of dark marks whose color does not fit the surrounding water.
  const chroma = Float32Array.from(A, (a, i) => a + 0.68 * B[i]);
  const mean = blur(chroma, w, h, 8);
  const square = blur(
    Float32Array.from(Y, (y) => y * y),
    w,
    h,
    8,
  );
  const product = blur(
    Float32Array.from(Y, (y, i) => y * chroma[i]),
    w,
    h,
    8,
  );
  const solids = blur(
    Float32Array.from(chroma, (value, i) => {
      const slope = (product[i] - local[i] * mean[i]) / (54 + square[i] - local[i] * local[i]);
      const residual = value - mean[i] - (Y[i] - local[i]) * slope;
      return Number(
        (Y[i] < 142 && residual > 25 && orient.X[i] < 0.75) || (orient.X[i] < -0.2 && E[i] > 54),
      );
    }),
    w,
    h,
    10,
  );
  const presence = blur(solids, w, h, 12);
  const barrier = new Uint32Array((h + 1) * stride);
  for (let y = 0, i = 0; y < h; y++) {
    let sum = 0;
    for (let x = 0; x < w; x++, i++) {
      const upright = orient.X[i] < 0.2 && E[i] > 45;
      if (
        (Y[i] < 50 &&
          Y[i] < local[i] - 24 &&
          A[i] > -7 &&
          B[i] > -8 &&
          (red[i] < -12 || orient.X[i] < 0)) ||
        solids[i] > 0.028 ||
        (red[i] < -15 && (presence[i] > 0.012 || upright)) ||
        (red[i] < -35 && A[i] > red[i] + 25 && Y[i] < 180) ||
        (upright && orient.X[i] < -0.4) ||
        (B[i] > 28 && A[i] > 8)
      )
        sum++;
      barrier[(y + 1) * stride + x + 1] = barrier[y * stride + x + 1] + sum;
    }
  }
  const open = clearance(barrier, w, h, h, 1);
  return { open, local };
}

type Axis = Pick<ReturnType<typeof tensor>, 'X' | 'Y'>;
// Use a positive horizontal component when orientation is weak. Otherwise
// one vertical detail can turn an entire group of marks by a right angle.
const slopeAt = (axis: Axis, i: number) => 0.5 * atan2(axis.Y[i], max(axis.X[i], 0.19));

// Only shorten strokes where the existing drawing really has long marks
// competing with the front. Estimate their projected ink per grid cell.
function crossedInk(p: Float32Array, w: number, h: number, axis: Axis, sx: number, sy: number) {
  const crowd = new Float32Array(w * h),
    along = new Float32Array(w * h);
  for (let j = 0; j < p.length; j += 11) {
    if (p[j + 10] === 3) continue;
    const x = (p[j] + p[j + 6]) * 0.5 * sx,
      y = (p[j + 1] + p[j + 7]) * 0.5 * sy;
    if (x < 0 || x >= w || y < 0 || y >= h) continue;
    const i = (y | 0) * w + (x | 0);
    const a = slopeAt(axis, i);
    const u = (p[j + 6] - p[j]) * sx,
      v = (p[j + 7] - p[j + 1]) * sy;
    const length = hypot(u, v),
      rise = abs(v * cos(a) - u * sin(a));
    const ink = p[j + 8] * sx * p[j + 9] * length;
    if (rise > 4 && rise > length * 0.5) crowd[i] += ink;
    if (length > 4 && rise < length * 0.36) along[i] += ink;
  }
  // Dark reflections and open water already rich in parallel marks
  // lose their depth if their remaining diagonals are cut short.
  const parallel = blur(along, w, h, 8);
  const cross = blur(crowd, w, h, 8);
  for (let i = 0; i < cross.length; i++)
    cross[i] = smooth((cross[i] - 0.04) / 0.14) * (1 - smooth((parallel[i] - 0.37) / 0.12));
  return cross;
}

// Bend a subset of the oversized transverse marks around their chord centers.
// A second barrier protects narrow posts, people and the dark underside of
// the wave. Never paint over the outline or change the order of passes.
export function breakers(data: Uint8ClampedArray, W: number, H: number, art: Sketch) {
  const grid = study(data, W, H, 384);
  const field = fronts(grid);
  if (!field) return;
  const { strength, axis, red, orient } = field;
  const { w, h } = grid;
  const { open, local } = protect(grid, red, orient);
  const sx = w / (art.w - 2 * art.margin),
    sy = h / (art.h - 2 * art.margin);
  const p = art.points;
  const curve = new Float32Array(8);
  const density = crossedInk(p, w, h, axis, sx, sy);
  let changed = 0;
  function shorten(j: number) {
    if (p[j + 10] === 3) return;
    const x = (p[j] + p[j + 6]) * 0.5,
      y = (p[j + 1] + p[j + 7]) * 0.5;
    const u = x * sx,
      v = y * sy;
    if (u < 1 || v < 1 || u >= w - 1 || v >= h - 1) return;
    const i = (v | 0) * w + (u | 0);

    // Taper into a deep shadow or a strongly colored trough. A pale rim
    // must not cost the viewer the thin dark line that gives it depth.
    const trust =
      strength[i] *
      (1 - 0.67 * smooth((abs(axis.Y[i]) - 0.3) / 0.25)) *
      density[i] *
      smooth((local[i] - 34) / 29) *
      smooth((red[i] + 74) / 25);
    if (trust < 0.12) return;
    const dx = (p[j + 6] - p[j]) * sx,
      dy = (p[j + 7] - p[j + 1]) * sy;
    const direction = slopeAt(axis, i);
    const length = hypot(dx, dy);
    const across = abs(dy * cos(direction) - dx * sin(direction));
    if (across < 2 || across < length * 0.3) return;
    const fraction = trust * smooth((across - 2) / 2) * smooth((across / length - 0.3) / 0.28);
    if (fraction < 0.055) return;
    for (let k = 0; k < 8; k += 2) {
      curve[k] = p[j + k] * sx;
      curve[k + 1] = p[j + k + 1] * sy;
    }
    if (!open(curve, 0)) return;
    const a = direction - atan2(dy, dx);
    // Stable variations in curvature keep neighboring cuts from landing
    // on a ruler-straight row. This path uses no shared random numbers.
    const drift = sin(x * 0.517 - y * 0.358 + j * 2.546);
    const turn = (0.84 * atan2(sin(2 * a), cos(2 * a)) * 0.5 + 0.254 * drift) * fraction;
    const scale = 1 - fraction * (0.72 + 0.11 * drift);
    const c = cos(turn) * scale,
      s = sin(turn) * scale;
    const bend = sin(j * 1.33 + x * 0.37) * fraction * min(1.3, length * scale * 0.4);
    for (let k = 0; k < 8; k += 2) {
      const tx = curve[k] - u,
        ty = curve[k + 1] - v;
      const arc = k === 2 ? bend : k === 4 ? 0.61 * bend : 0;
      curve[k] = u + c * tx - s * ty - arc * sin(direction);
      curve[k + 1] = v + s * tx + c * ty + arc * cos(direction);
    }
    if (!open(curve, 0)) return;
    for (let k = 0; k < 8; k += 2) {
      p[j + k] = curve[k] / sx;
      p[j + k + 1] = curve[k + 1] / sy;
    }
    p[j + 9] = clamp(p[j + 9] * (1 + 0.29 * fraction));
    changed++;
  }
  let start = 0;
  for (const layer of art.layers) {
    const end = layer.end * 11;
    if (layer.name === 'Texture' || layer.name === 'Shadows' || layer.name === 'Finish')
      for (let i = start; i < end; i += 11) shorten(i);
    start = end;
  }
  return changed || undefined;
}
