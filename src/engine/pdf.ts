import type { Sketch } from './types.ts';
import { paletteFor, type Color } from './colors.ts';
import { paths } from './render.ts';
import { tooth, toothBuffer, nibBuffer, nibPath, openness } from './nib.ts';
import { texture, grainLift } from './paper.ts';
import { layout, pointsPerMm as pt, type PageSettings, type Page } from './page.ts';
import { contentStream, onePage } from './pdf-stream.ts';

const simple = (n: number) => String(Math.round(n * 1000) / 1000);
const xy = (x: number, y: number) => simple(x) + ' ' + simple(y);
const precise = (x: number) => String(Math.round(x * 1e8) / 1e8);
function rgb(hex: string) {
  return [1, 3, 5].map((i) => precise(parseInt(hex.slice(i, i + 2), 16) / 255)).join(' ');
}
function rect(p: Page) {
  const { x, y, w, h } = p.visible;
  return {
    left: x * pt,
    bottom: (p.h - y - h) * pt,
    width: w * pt,
    height: h * pt,
  };
}

// The PDF graphics state uses one opacity per mark, including an entire
// graphite outline and its internal gaps. Reuse states across all colors.
function alphaId(value: number) {
  return Math.max(0, Math.min(1000, Math.round(1000 * value)));
}
type Progress = (fraction: number) => void;

function* commands(s: Sketch, tones: string[], page: Page, alphas: Set<number>, progress: Progress) {
  const box = rect(page),
    scale = precise(page.scale * pt);
  const bounds = xy(box.left, box.bottom) + ' ' + xy(box.width, box.height) + ' re ';
  yield (
    'q\n' +
    bounds +
    'W n\n' +
    rgb(tones[3]) +
    ' rg\n' +
    bounds +
    'f\n' +
    'q\n' +
    scale +
    ' 0 0 -' +
    scale +
    ' ' +
    xy(page.drawing.x * pt, (page.h - page.drawing.y) * pt) +
    ' cm\n' +
    '1 0 0 1 ' +
    xy(s.margin, s.margin) +
    ' cm\n1 J\n'
  );
  const buffer = s.nib ? nibBuffer() : null,
    holes = s.nib === 'graphite' ? toothBuffer() : null;
  let current = -1,
    ink = '',
    previous = 0;
  const palette = tones.map(rgb);
  const p = s.points;
  for (let first = 0; first < s.count; first += 1024) {
    const last = Math.min(s.count, first + 1024);
    let batch = '',
      index = first * 11;
    paths(
      { ...s, points: p.subarray(index, last * 11), tipPressure: s.tipPressure?.subarray(first, last) },
      palette,
      (tone, alpha, x, y, a, b, c, d, u, v, e, f, g, h) => {
        const j = index;
        index += 11;
        const key = alphaId(alpha);
        if (key !== current) {
          alphas.add(key);
          current = key;
          batch += '/a' + key + ' gs\n';
        }
        if (ink !== tone) {
          ink = tone;
          batch += ink + (s.continuous ? ' RG\n' : ' rg\n');
        }
        if (s.continuous) {
          batch +=
            simple(p[j + 8]) +
            ' w ' +
            xy(x, y) +
            ' m ' +
            xy(p[j + 2], p[j + 3]) +
            ' ' +
            xy(p[j + 4], p[j + 5]) +
            ' ' +
            xy(u, v) +
            ' c S\n';
        } else if (s.nib && buffer && p[j + 10] !== 3) {
          const count = nibPath(p, j, s.nib, buffer, s.impression);
          const pair = (at: number) => xy(buffer[at], buffer[at + 1]);
          batch += pair(0) + ' m ';
          let k = 2;
          for (let side = 0; side < 2; side++) {
            for (let part = 0; part < count; part++, k += 6)
              batch += pair(k) + ' ' + pair(k + 2) + ' ' + pair(k + 4) + ' c ';
            // Elevate the quadratic end cap to a cubic without flattening it.
            const cap = (a: number, b: number) => (buffer[a] + 2 * buffer[b]) / 3;
            batch +=
              xy(cap(k - 2, k), cap(k - 1, k + 1)) +
              ' ' +
              xy(cap(k + 2, k), cap(k + 3, k + 1)) +
              ' ' +
              pair(k + 2) +
              ' c ';
            k += 4;
          }
          batch += 'h ';
          if (holes) {
            const n = tooth(buffer, count, holes, openness(p[j + 9], s.impression));
            for (let t = 0; t < n * 6; t += 6) {
              batch +=
                xy(holes[t], holes[t + 1]) +
                ' m ' +
                xy(holes[t + 2], holes[t + 3]) +
                ' l ' +
                xy(holes[t + 4], holes[t + 5]) +
                ' l h ';
            }
          }
          batch += holes ? 'f*\n' : 'f\n';
        } else {
          batch +=
            xy(x, y) +
            ' m ' +
            xy(a, b) +
            ' ' +
            xy(c, d) +
            ' ' +
            xy(u, v) +
            ' c ' +
            xy(e, f) +
            ' ' +
            xy(g, h) +
            ' ' +
            xy(x, y) +
            ' c f\n';
        }
      },
    );
    yield batch;
    const percent = Math.floor((95 * last) / s.count);
    if (percent > previous) {
      progress(percent);
      previous = percent;
    }
  }
  yield 'Q\n';
  if (s.nib) {
    // A pattern painted directly over a tinted page can pick up white
    // borders in some readers. Only its alpha controls the paper lift.
    yield '/grain gs ' + rgb(tones[3]) + ' rg ' + bounds + 'f\n';
  }
  yield 'Q\n';
}

function graphicsStates(keys: Iterable<number>) {
  return [...keys].map((a) => '/a' + a + ' << /ca ' + a / 1000 + ' /CA ' + a / 1000 + ' >>').join('\n');
}

async function grainMask(
  nib: NonNullable<Sketch['nib']>,
  page: Page,
  bbox: string,
  impression?: Sketch['impression'],
) {
  const { left, bottom, width, height } = rect(page);
  const bounds = xy(left, bottom) + ' ' + xy(width, height) + ' re f\n';
  // At small print scales some readers cover a whole device pixel with
  // each paper fiber. Fade only the part below a 300 dpi dot and return
  // the same mean area as an even paper lift. The two coverages come from
  // the vector tiles (measured with supersampling in the print lab).
  const coverage = [0.301, 0.16];
  const lift = grainLift(nib, impression);
  let retained = 1;
  const keys = texture().map(({ diameter }, i) => {
    const amount = lift * Math.min(1, (page.scale * (diameter / 100) * 300) / 25.4);
    retained *= (1 - coverage[i] * lift) / (1 - coverage[i] * amount);
    return alphaId(amount);
  });

  const base = alphaId(1 - retained);
  const pattern = texture()
    .map((_, i) => '/p' + i + ' ' + (i + 5) + ' 0 R')
    .join(' ');
  const states = graphicsStates(new Set([...keys, base]));
  const resources = '/Resources << /ExtGState << ' + states + ' >> /Pattern << ' + pattern + ' >> >> ';
  const form =
    '/Type /XObject /Subtype /Form /Group << /S /Transparency /CS /DeviceGray /I true >> /BBox ' +
    bbox +
    ' ';
  let mask = base ? '/a' + base + ' gs 0 g ' + bounds : '';
  mask += '/Pattern cs\n';
  for (const [i, key] of keys.entries()) mask += '/a' + key + ' gs /p' + i + ' scn ' + bounds;
  return contentStream([mask], form + resources);
}

// A PDF reader may enforce a minimum width on stroked lines. Encode the
// two round ends of each fiber as filled semicircles with a common winding.
function capsule(x: number, y: number, dx: number, dy: number, r: number) {
  const k = r / Math.hypot(dx, dy);
  const u = k * dy,
    v = -k * dx;
  const end = (a: number, b: number, i: number, j: number) =>
    xy(a + i - (4 * j) / 3, b + j + (4 * i) / 3) +
    ' ' +
    xy(a - i - (4 * j) / 3, b - j + (4 * i) / 3) +
    ' ' +
    xy(a - i, b - j) +
    ' c ';
  return (
    xy(x + u, y + v) +
    ' m ' +
    xy(x + dx + u, y + dy + v) +
    ' l ' +
    end(x + dx, y + dy, u, v) +
    xy(x - u, y - v) +
    ' l ' +
    end(x, y, -u, -v) +
    'h\n'
  );
}

// Pattern matrices are in the page's initial user space. Align the repeat
// to the original top left even when part of the artwork has been cropped.
async function fibers(page: Page) {
  const unit = precise((page.scale * pt) / 100);
  const matrix = unit + ' 0 0 -' + unit + ' ' + xy(page.drawing.x * pt, (page.h - page.drawing.y) * pt);
  const tiles = [];
  for (const { width, height, diameter, fibers } of texture()) {
    let d = '0 g\n';
    for (let i = 0; i < fibers.length; i += 4) {
      const x = fibers[i],
        y = fibers[i + 1];
      d += capsule(x, y, fibers[i + 2], fibers[i + 3], diameter / 2);
    }
    const dict =
      '/Type /Pattern /PatternType 1 /PaintType 1 /TilingType 1 /Resources << >> ' +
      '/BBox [0 0 ' +
      width +
      ' ' +
      height +
      '] /XStep ' +
      width +
      ' /YStep ' +
      height +
      ' /Matrix [' +
      matrix +
      '] ';
    tiles.push(await contentStream([d + 'f\n'], dict));
  }
  return tiles;
}

export async function vectorPDF(
  s: Sketch,
  color: Color,
  settings: PageSettings,
  progress: Progress = () => {},
) {
  if (!Number.isSafeInteger(s.count) || s.count < 0 || s.points.length !== 11 * s.count)
    throw Error('Invalid drawing.');
  const page = layout(s, settings),
    tones = paletteFor(color, s.nib, s);
  const { left, bottom, width, height } = rect(page);
  const alphas = new Set<number>();
  const stream = await contentStream(commands(s, tones, page, alphas, progress));
  const bbox = '[' + xy(left, bottom) + ' ' + xy(left + width, bottom + height) + ']';
  const resources = s.nib ? await fibers(page) : [];
  let states = graphicsStates(alphas);
  if (s.nib) {
    const id = 5 + resources.length;
    resources.push(await grainMask(s.nib, page, bbox, s.impression));
    states += ' /grain << /ca 1 /SMask << /S /Alpha /G ' + id + ' 0 R >> >>';
  }
  const sheet =
    '/MediaBox [0 0 ' +
    xy(page.w * pt, page.h * pt) +
    '] /ArtBox ' +
    bbox +
    ' /Resources << /ExtGState << ' +
    states +
    ' >> >>';
  const blob = onePage(sheet, stream, resources);
  progress(100);
  return blob;
}
