import { clamp } from './focus.ts';
import { quantiles, type Quantiles } from './traces.ts';

export type Contact = {
  widthMm: Quantiles;
  depth: Quantiles;
  stiffness: number;
  deposit: number;
};

type Section = { center: number; width: number; depth: number; flat: boolean };

// Follow the two edges of a dark valley. Estimate the paper separately on
// both sides so an illumination step with no return edge is never a line.
function sections(
  gray: Float32Array,
  count: number,
  at: number,
  stride: number,
  ppm: number,
  row: Float32Array,
  depth: Float32Array,
  deque: Int32Array,
) {
  const window = Math.ceil(3.5 * ppm);
  for (let x = 0; x < count; x++) row[x] = gray[at + x * stride];
  // Sliding maxima on either side in linear time. Work in luminance
  // relative to the darker shoulder. The scan may be on tinted paper.
  let from = 0,
    end = 0;
  for (let x = 0; x < count; x++) {
    if (from < end && deque[from] < x - window) from++;
    while (end > from && row[deque[end - 1]] <= row[x]) end--;
    deque[end++] = x;
    depth[x] = row[deque[from]];
  }
  from = end = 0;
  for (let x = count - 1; x >= 0; x--) {
    if (from < end && deque[from] > x + window) from++;
    while (end > from && row[deque[end - 1]] <= row[x]) end--;
    deque[end++] = x;
    const paper = Math.min(depth[x], row[deque[from]]);
    depth[x] = paper < 0.32 ? 0 : 1 - row[x] / paper;
  }
  const result: Section[] = [];
  for (let x = 1; x < count - 1; x++) {
    if (depth[x] < 0.1) continue;
    const begin = x;
    let peak = x;
    while (x < count - 1 && depth[x] >= 0.1) {
      if (depth[x] > depth[peak]) peak = x;
      x++;
    }
    if (depth[peak] < 0.17 || x - begin > 4.5 * ppm) continue;
    // Estimate the contrast maximum between samples by fitting a parabola.
    const s = depth[peak],
      a = depth[peak - 1],
      b = depth[peak + 1];
    const apex =
      Math.max(a, b) > 0.94 * s
        ? s
        : Math.min(1, s + (a - b) ** 2 / (8 * Math.max(0.0001, 2 * s - a - b)));
    const half = 0.5 * apex;
    let l = peak,
      r = peak;
    while (l > 0 && depth[l] > half) l--;
    while (r < count - 1 && depth[r] > half) r++;
    if (!l || r === count - 1) continue;
    const left = l + (half - depth[l]) / (depth[l + 1] - depth[l]);
    const right = r - (half - depth[r]) / (depth[r - 1] - depth[r]);
    const width = right - left;
    if (!Number.isFinite(width) || width < 0.85 || width > 4.2 * ppm) continue;
    // A broken center splits the half-width of a weathered stroke.
    // Discard that section instead of treating each dark island as a nib.
    if (width < (x - begin - 1) * 0.61) continue;
    // A flat core with two sharp boundaries is better described by an
    // area integral. This retains fractional pixels at a hard nib edge.
    const start = depth[begin] > 0.94 * apex ? begin : begin + 1;
    const finish = depth[x - 1] > 0.94 * apex ? x - 1 : x - 2;
    let level = 0,
      flat = finish - start >= 1;
    for (let j = start; j <= finish; j++) {
      level += depth[j];
      flat = flat && depth[j] > 0.94 * apex;
    }
    let size = width;
    if (flat) {
      level /= finish - start + 1;
      size = finish - start + 1 + (depth[start - 1] + depth[finish + 1]) / level;
      flat = Math.abs(size - width) < 0.65;
    }
    result.push({ center: (left + right) * 0.5, width: flat ? size : width, depth: apex, flat });
  }
  return result;
}

function nearest(other: Section[], index: number, x: number) {
  while (
    index + 1 < other.length &&
    Math.abs(other[index + 1].center - x) < Math.abs(other[index].center - x)
  )
    index++;
  return index;
}

// Consecutive sections establish a local tangent without using a sample
// label or any information about where a line ought to have been drawn.
function readAxis(
  gray: Float32Array,
  w: number,
  h: number,
  ppm: number,
  vertical: boolean,
  widths: number[],
  depths: number[],
) {
  const step = Math.max(1, Math.round(0.15 * ppm));
  const n = vertical ? h : w,
    m = vertical ? w : h;
  const stride = vertical ? w : 1,
    across = vertical ? 1 : w;
  const row = new Float32Array(n),
    depth = new Float32Array(n),
    deque = new Int32Array(n);
  let previous: Section[] = [],
    middle: Section[] = [];
  for (let i = 0; i < m; i += step) {
    const next = sections(gray, n, i * across, stride, ppm, row, depth, deque);
    let a = 0,
      b = 0;
    if (previous.length && next.length)
      for (const s of middle) {
        a = nearest(previous, a, s.center);
        b = nearest(next, b, s.center);
        const left = previous[a],
          right = next[b];
        const slope = (right.center - left.center) / (2 * step);
        if (
          Math.abs(slope) > 1.08 ||
          Math.abs((left.center + right.center) / 2 - s.center) > 0.48 + step * 0.24
        )
          continue;
        if (
          Math.max(left.width, right.width, s.width) >
          1.65 * Math.min(s.width, left.width, right.width)
        )
          continue;
        // A unit pixel aperture and linear interpolation have variances
        // 1/12 and 1/6. Only the interpolation term is along the scan axis.
        // Subtract their Gaussian-equivalent squared FWHM conservatively.
        const normal = 1 / (1 + slope * slope);
        const measured = s.width * s.width * normal;
        const spread = 8 * Math.LN2 * (1 / 12 + normal / 6);
        const width = s.flat
          ? Math.sqrt(measured)
          : Math.sqrt(Math.max(measured * 0.84, measured - spread));
        widths.push(width / ppm);
        depths.push(s.depth);
      }
    previous = middle;
    middle = next;
  }
}

export function measureContact(gray: Float32Array, w: number, h: number, ppm: number): Contact {
  if (!Number.isFinite(ppm) || ppm < 4.5)
    throw Error('Insufficient resolution. Scan a smaller area at a higher resolution.');
  if (ppm > 50 || Math.min(w, h) < 24 || w * h !== gray.length)
    throw Error('Check the scan scale and crop.');
  const widths: number[] = [],
    depths: number[] = [];
  for (const vertical of [false, true]) readAxis(gray, w, h, ppm, vertical, widths, depths);
  if (widths.length < 12) throw Error('Use longer, separate pen marks on plain paper.');
  const widthMm = quantiles(widths),
    depth = quantiles(depths);
  if (widthMm[1] * ppm < 2.6 || widthMm[0] * ppm < 1.75)
    throw Error('The marks are too fine to measure. Use a higher resolution.');
  if (widthMm[0] < 0.025 || widthMm[2] > 3.5) throw Error('Check the scan scale and line separation.');
  const spread = (widthMm[2] - widthMm[0]) / widthMm[1];
  if (spread > 0.9) throw Error('The widths vary too much. Crop to a few clean strokes from one pen.');
  return { widthMm, depth, stiffness: Math.round(100 * clamp(1 - spread)), deposit: 100 };
}

export function scanContact(pixels: Uint8ClampedArray, w: number, h: number, ppm: number) {
  if (pixels.length !== w * h * 4) throw Error('Invalid sheet size.');
  const gray = new Float32Array(w * h);
  for (let i = 0; i < gray.length; i++) {
    const j = i * 4,
      a = pixels[j + 3] / 255;
    gray[i] =
      1 - a + (a * (0.2126 * pixels[j] + 0.7152 * pixels[j + 1] + 0.0722 * pixels[j + 2])) / 255;
  }
  return measureContact(gray, w, h, ppm);
}

function ordered(triple: Quantiles, lo: number, hi: number) {
  return (
    Array.isArray(triple) &&
    triple.length === 3 &&
    triple.every((v, i) => Number.isFinite(v) && v >= lo && v <= hi && (!i || v >= triple[i - 1]))
  );
}

export function validContact(c: Contact) {
  return (
    !!c &&
    Object.keys(c).length === 4 &&
    ordered(c.widthMm, 0.025, 3.5) &&
    ordered(c.depth, 0, 1) &&
    Number.isInteger(c.stiffness) &&
    c.stiffness >= 0 &&
    c.stiffness <= 100 &&
    Number.isInteger(c.deposit) &&
    c.deposit >= 25 &&
    c.deposit <= 150
  );
}

export function combineContacts(scans: Contact[]): Contact {
  if (!scans.length || scans.length > 12 || !scans.every(validContact))
    throw Error('Invalid contact measurements.');
  const average = (read: (c: Contact) => number) =>
    scans.reduce((a, c, i) => a + (read(c) - a) / (i + 1), 0);
  const triple = (key: 'widthMm' | 'depth') =>
    [0, 1, 2].map((i) => average((c) => c[key][i])) as Quantiles;
  return {
    widthMm: triple('widthMm'),
    depth: triple('depth'),
    stiffness: Math.round(average((c) => c.stiffness)),
    deposit: Math.round(average((c) => c.deposit)),
  };
}

// Dimensions describe the sample. The output is a bounded interpretation
// relative to a mid-weight 0.44 mm line, independent of the drawing budget.
export function calibrated(contact: Contact, samples = 1) {
  const width = Math.max(0.72, Math.min(1.24, 1 + 0.52 * Math.log(contact.widthMm[1] / 0.44)));
  const pressure = 0.7 + 0.6 * clamp(0.5 + contact.depth[1] - 0.72);
  return { contact, samples, width, pressure, variation: 0, slant: 0 };
}
