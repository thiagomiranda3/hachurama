import { clamp } from './focus.ts';

export type Point = [number, number];
export type Quad = [Point, Point, Point, Point];
export type Fold = 'flat' | 'vertical' | 'horizontal';
export type Sheet = {
  corners: Quad;
  fold: Fold;
  crease: [Point, Point];
  fraction: number;
  aspect: number; // Zero estimates the ratio from visible edge lengths.
};

export function fullPage(): Sheet {
  return {
    corners: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    fold: 'flat',
    crease: [
      [0.5, 0],
      [0.5, 1],
    ],
    fraction: 0.5,
    aspect: 0,
  };
}

export function creaseFor(corners: Quad, fold: Fold, t = 0.5): [Point, Point] {
  const at = (a: Point, b: Point): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const [a, b, c, d] = corners;
  return fold === 'horizontal' ? [at(a, d), at(b, c)] : [at(a, b), at(d, c)];
}

function invalid(): never {
  throw Error('Keep the page corners in order and the fold between them.');
}

// Map the unit square into a convex quadrilateral. Homogeneous weights at
// the ends of each side describe how distance changes along that edge.
function panel(corners: Quad, transposed = false) {
  for (let i = 0; i < 4; i++) {
    const a = corners[i],
      b = corners[(i + 1) % 4],
      c = corners[(i + 2) % 4];
    const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (
      !Number.isFinite(cross) ||
      cross * (transposed ? -1 : 1) < 0.002 ||
      a.some((n) => n < 0 || n > 1)
    )
      invalid();
  }
  const [a, b, c, d] = corners;
  const u = b[0] - c[0],
    v = d[0] - c[0],
    r = b[1] - c[1],
    s = d[1] - c[1];
  const x = a[0] - b[0] + c[0] - d[0],
    y = a[1] - b[1] + c[1] - d[1];
  const determinant = u * s - v * r;
  const g = (x * s - y * v) / determinant,
    h = (u * y - r * x) / determinant;
  const p = b[0] * (1 + g) - a[0],
    q = d[0] * (1 + h) - a[0];
  const m = b[1] * (1 + g) - a[1],
    n = d[1] * (1 + h) - a[1];
  if (Math.min(1 + g, 1 + h, 1 + g + h) < 0.05 || Math.max(1 + g, 1 + h, 1 + g + h) > 20) invalid();
  return {
    left: 1 + h,
    right: (1 + g + h) / (1 + g),
    map(i: number, j: number, out: Point) {
      const den = 1 + g * i + h * j;
      out[0] = (p * i + q * j + a[0]) / den;
      out[1] = (m * i + n * j + a[1]) / den;
      return out;
    },
  };
}

export function mapping({ corners, crease, fold, fraction }: Sheet) {
  if (fold === 'flat') return panel(corners).map;
  if (!(fraction >= 0.1 && fraction <= 0.9)) invalid();
  const horizontal = fold === 'horizontal';
  const [a, b, c, d] = corners;
  const [l, r] = crease;
  const first = panel([a, l, r, horizontal ? b : d], horizontal);
  const second = panel([l, horizontal ? d : b, c, r], horizontal);
  // Two projective maps agree on crease endpoints but can disagree in the
  // middle. Use their geometric mean edge scale, easing to the original
  // projective coordinates at each outside edge.
  const ratio = Math.sqrt(second.left / first.right);
  return (x: number, y: number, out: Point) => {
    const u = horizontal ? y : x,
      v = horizontal ? x : y;
    const near = u <= fraction;
    const t = near ? u / fraction : (u - fraction) / (1 - fraction);
    const gain = near ? 1 + (ratio - 1) * t : 1 + (1 / ratio - 1) * (1 - t);
    return (near ? first : second).map(t, (v * gain) / (1 - v + v * gain), out);
  };
}

export function aspectOf(sheet: Sheet, w: number, h: number) {
  if (sheet.aspect) return sheet.aspect;
  const [a, b, c, d] = sheet.corners;
  const [p, q] = sheet.crease;
  const dist = (i: Point, j: Point) => Math.hypot((i[0] - j[0]) * w, (i[1] - j[1]) * h);
  const across =
    sheet.fold === 'vertical'
      ? dist(a, p) + dist(p, b) + dist(d, q) + dist(q, c)
      : dist(a, b) + dist(d, c);
  const down =
    sheet.fold === 'horizontal'
      ? dist(a, p) + dist(p, d) + dist(b, q) + dist(q, c)
      : dist(a, d) + dist(b, c);
  return across / down;
}

// Inverse sampling visits every output pixel once. Input points are expressed
// as fractions of the page boundary, with half-pixel centers for the raster.
export function rectify(data: Uint8ClampedArray, w: number, h: number, sheet: Sheet, side = 1400) {
  if (
    w * h * 4 !== data.length ||
    Math.min(w, h) < 24 ||
    !Number.isInteger(side) ||
    side < 24 ||
    side > 1600
  )
    throw Error('Use a larger photograph of the sheet.');
  const map = mapping(sheet);
  const aspect = aspectOf(sheet, w, h);
  if (!(aspect >= 0.12 && aspect <= 8)) throw Error('Choose a wider section of the page.');
  const width = Math.round(side * Math.min(1, aspect)),
    height = Math.round(side * Math.min(1, 1 / aspect));
  const gray = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const alpha = data[4 * i + 3] / 255;
    gray[i] =
      1 -
      alpha +
      (alpha * (0.34 * data[4 * i] + 0.57 * data[4 * i + 1] + 0.09 * data[4 * i + 2])) / 255;
  }
  const output = new Float32Array(width * height),
    point: Point = [0, 0];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      map((x + 0.5) / width, (y + 0.5) / height, point);
      const sx = clamp(point[0]) * w - 0.5,
        sy = clamp(point[1]) * h - 0.5;
      const a = Math.max(0, Math.min(w - 2, Math.floor(sx))),
        b = Math.max(0, Math.min(h - 2, Math.floor(sy)));
      const u = clamp(sx - a),
        v = clamp(sy - b),
        i = b * w + a;
      output[y * width + x] =
        (1 - v) * ((1 - u) * gray[i] + u * gray[i + 1]) +
        v * ((1 - u) * gray[i + w] + u * gray[i + w + 1]);
    }
  return { gray: output, w: width, h: height };
}
