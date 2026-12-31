import { canvasLike, paper, paperSVG } from './paper.ts';
import { nibBuffer, nibPath, toothBuffer, tooth, openness } from './nib.ts';
import { motion } from './pen.ts';
import type { Sketch } from './types.ts';
import { paletteFor, colors, type Color } from './colors.ts';
export { palettes, type Color } from './colors.ts';
export function paths(
  sketch: Sketch,
  palette: string[],
  visit: (color: string, alpha: number, ...xy: number[]) => void,
) {
  const p = sketch.points;
  for (let i = 0; i < p.length; i += 11) {
    const x = p[i],
      y = p[i + 1],
      a = p[i + 2],
      b = p[i + 3],
      c = p[i + 4],
      d = p[i + 5],
      u = p[i + 6],
      v = p[i + 7];
    const k = p[i + 8] / (Math.hypot(u - x, v - y) || 1);
    const dx = (y - v) * k,
      dy = (u - x) * k;
    let entry = 0.73,
      exit = 0.86;
    if (sketch.dry && p[i + 10] !== 3) {
      const length = Math.hypot(u - x, v - y) || 1;
      const tilt = Math.abs(v - y) / length;
      const pressure = sketch.tipPressure?.[i / 11] ?? p[i + 9];
      const left = motion(0.23, length, pressure, tilt, Math.sin(a + b));
      const right = motion(0.78, length, pressure, tilt, Math.sin(c + d));
      entry = 0.75 * left.width;
      exit = 0.73 * right.width;
    }
    visit(
      palette[p[i + 10]],
      p[i + 9],
      x,
      y,
      a + entry * dx,
      b + entry * dy,
      c + exit * dx,
      d + exit * dy,
      u,
      v,
      c - exit * dx,
      d - exit * dy,
      a - entry * dx,
      b - entry * dy,
    );
  }
}
const recording = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();

// Older drawings can already own an opaque 2D context. A temporary surface
// preserves ink coverage when switching to a tinted sheet on that same canvas.
const temporary = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
// Releasing a paused replay also releases its two temporary canvases.
export function endProgressivePaint(canvas: HTMLCanvasElement) {
  const ink = temporary.get(canvas);
  if (ink) recording.delete(ink);
  temporary.delete(canvas);
  recording.delete(canvas);
}
export function paint(
  canvas: HTMLCanvasElement,
  s: Sketch,
  side: number,
  palette: Color = 'blue',
  start = 0,
  end = s.count,
) {
  const background = colors(palette).paper;
  if (!start) temporary.delete(canvas);
  if (background === '#ffffff') return surface(canvas, s, side, palette, start, end, false);
  const out = canvas.getContext('2d', { alpha: true, willReadFrequently: true })!;
  const opaque = out.getContextAttributes?.().alpha === false;
  const ink = opaque ? (temporary.get(canvas) ?? canvasLike(canvas, 1, 1)) : canvas;
  if (opaque && end < s.count) temporary.set(canvas, ink);
  surface(ink, s, side, palette, start, end, true);
  if (opaque && !start) {
    canvas.width = ink.width;
    canvas.height = ink.height;
  }
  out.save();
  out.resetTransform();
  out.globalAlpha = 1;
  out.globalCompositeOperation = opaque ? 'source-over' : 'destination-over';
  out.fillStyle = background;
  out.fillRect(0, 0, canvas.width, canvas.height);
  if (opaque) out.drawImage(ink, 0, 0);
  out.restore();
  if (end === s.count) temporary.delete(canvas);
}

function surface(
  canvas: HTMLCanvasElement,
  s: Sketch,
  side: number,
  palette: Color,
  start: number,
  end: number,
  lift: boolean,
) {
  if (!start) recording.delete(canvas);
  if (!s.nib && !lift) return marks(canvas, s, side, palette, start, end, false);
  const scale = side / Math.max(s.w, s.h);
  let base = recording.get(canvas);
  if (!base && end < s.count) {
    base = canvasLike(canvas, 1, 1);
    recording.set(canvas, base);
  }
  marks(base ?? canvas, s, side, palette, start, end, lift);
  if (base) {
    if (!start) {
      canvas.width = base.width;
      canvas.height = base.height;
    }
    const ctx = canvas.getContext('2d', { alpha: lift, willReadFrequently: true })!;
    ctx.save();
    ctx.resetTransform();
    if (lift) ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(base, 0, 0);
    ctx.restore();
    if (end === s.count) recording.delete(canvas);
  }
  if (s.nib) paper(canvas, s.nib, scale, lift, s.impression);
}
// Transparent ink uses the same paths as the paper render. A coverage pass
// keeps the original silhouette of each recovery mark but accumulates its
// opacity, which tells us how much of the previous layer survives.
export function transparent(canvas: HTMLCanvasElement, s: Sketch, side: number, color: Color = 'blue') {
  surface(canvas, s, side, color, 0, s.count, true);
}
export function layerPass(
  canvas: HTMLCanvasElement,
  s: Sketch,
  side: number,
  color: Color,
  coverage = false,
) {
  marks(canvas, s, side, color, 0, s.count, true, coverage);
}

function marks(
  canvas: HTMLCanvasElement,
  s: Sketch,
  side: number,
  palette: Color = 'blue',
  start = 0,
  end = s.count,
  lift = false,
  coverageOnly = false,
) {
  const scale = side / Math.max(s.w, s.h);
  const tones = paletteFor(palette, s.nib, s);
  if (start === 0) {
    canvas.width = Math.round(s.w * scale);
    canvas.height = Math.round(s.h * scale);
  }
  const ctx = canvas.getContext('2d', { alpha: lift, willReadFrequently: true });
  if (!ctx) throw Error('Canvas is unavailable');
  if (start === 0) {
    if (!lift) {
      ctx.fillStyle = tones[3];
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.scale(scale, scale);
    ctx.translate(s.margin, s.margin);
  }
  let removing = false;
  const coverage = (channel: number) => {
    if (lift && !coverageOnly && removing !== (channel === 3)) {
      removing = channel === 3;
      ctx.globalCompositeOperation = removing ? 'destination-out' : 'source-over';
    }
  };
  if (s.continuous) {
    const p = s.points;
    ctx.lineCap = 'round';
    for (let j = start * 11; j < end * 11; j += 11) {
      coverage(p[j + 10]);
      ctx.strokeStyle = tones[p[j + 10]];
      ctx.globalAlpha = p[j + 9];
      ctx.lineWidth = p[j + 8];
      ctx.beginPath();
      ctx.moveTo(p[j], p[j + 1]);
      ctx.bezierCurveTo(p[j + 2], p[j + 3], p[j + 4], p[j + 5], p[j + 6], p[j + 7]);
      ctx.stroke();
    }
    coverage(0);
    ctx.globalAlpha = 1;
    return;
  }
  const buffer = s.nib ? nibBuffer() : null;
  const flecks = s.nib === 'graphite' ? toothBuffer() : null;
  let index = start * 11;
  paths(
    {
      ...s,
      points: s.points.subarray(start * 11, end * 11),
      tipPressure: s.tipPressure?.subarray(start, end),
    },
    tones,
    (color, alpha, x, y, a, b, c, d, u, v, e, f, g, h) => {
      coverage(s.points[index + 10]);
      ctx.fillStyle = color;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      if (s.nib && buffer && s.points[index + 10] !== 3) {
        const count = nibPath(s.points, index, s.nib, buffer, s.impression);
        ctx.moveTo(buffer[0], buffer[1]);
        let k = 2;
        for (let side = 0; side < 2; side++) {
          for (let n = 0; n < count; n++, k += 6)
            ctx.bezierCurveTo(
              buffer[k],
              buffer[k + 1],
              buffer[k + 2],
              buffer[k + 3],
              buffer[k + 4],
              buffer[k + 5],
            );
          ctx.quadraticCurveTo(buffer[k], buffer[k + 1], buffer[k + 2], buffer[k + 3]);
          k += 4;
        }
        if (flecks) {
          const holes = tooth(buffer, count, flecks, openness(alpha, s.impression));
          for (let k = 0; k < holes * 6; k += 6) {
            ctx.moveTo(flecks[k], flecks[k + 1]);
            ctx.lineTo(flecks[k + 2], flecks[k + 3]);
            ctx.lineTo(flecks[k + 4], flecks[k + 5]);
            ctx.closePath();
          }
        }
      } else {
        ctx.moveTo(x, y);
        ctx.bezierCurveTo(a, b, c, d, u, v);
        ctx.bezierCurveTo(e, f, g, h, x, y);
      }
      index += 11;
      if (flecks) ctx.fill('evenodd');
      else ctx.fill();
    },
  );
  coverage(0);
  ctx.globalAlpha = 1;
}
export function svg(s: Sketch, palette: Color = 'blue', exact = false) {
  const tones = paletteFor(palette, s.nib, s);
  const background = tones[3] === '#ffffff' ? 'white' : tones[3];
  const scale = exact ? 1 : 0.05;
  const textureMask = !!s.nib && background !== 'white';
  const open = textureMask ? '<g mask="url(#tooth)">' : '';
  let chunks = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${s.w}" height="${s.h}" viewBox="0 0 ${s.w} ${s.h}"><title>Hachurama</title><rect width="100%" height="100%" fill="${background}"/>${open}<g transform="translate(${s.margin} ${s.margin}) scale(${scale})">`,
  ];
  const xy = (x: number, y: number) =>
    exact ? x + ' ' + y : Math.round(x * 20) + ' ' + Math.round(y * 20);
  let chunk = '',
    index = 0,
    group = 0;
  const buffer = s.nib ? nibBuffer() : null;
  const flecks = s.nib === 'graphite' ? toothBuffer() : null;
  const layers = s.layers ?? [{ name: 'Drawing', end: s.count }];
  paths(s, tones, (color, alpha, x, y, a, b, c, d, u, v, e, f, g, h) => {
    while (layers[group] && index === layers[group].end) group++;
    if (!index || index === layers[group - 1]?.end) chunk += '<g id="' + layers[group].name + '">';
    if (s.continuous) {
      const p = s.points,
        j = index * 11;
      chunk +=
        '<path fill="none" stroke="' +
        color +
        '" stroke-linecap="round" stroke-width="' +
        p[j + 8] / scale +
        '" opacity="' +
        alpha +
        '" d="M' +
        xy(x, y) +
        'C' +
        xy(p[j + 2], p[j + 3]) +
        ' ' +
        xy(p[j + 4], p[j + 5]) +
        ' ' +
        xy(u, v) +
        '"/>\n';
    } else if (s.nib && buffer && s.points[index * 11 + 10] !== 3) {
      const count = nibPath(s.points, index * 11, s.nib, buffer, s.impression);
      const pair = (k: number) => xy(buffer[k], buffer[k + 1]);
      chunk +=
        '<path ' +
        (flecks ? 'fill-rule="evenodd" ' : '') +
        'fill="' +
        color +
        '" opacity="' +
        (exact ? alpha : Math.round(alpha * 1000) / 1000) +
        '" d="M' +
        pair(0);
      let k = 2;
      for (let side = 0; side < 2; side++) {
        for (let n = 0; n < count; n++, k += 6)
          chunk += 'C' + pair(k) + ' ' + pair(k + 2) + ' ' + pair(k + 4);
        chunk += 'Q' + pair(k) + ' ' + pair(k + 2);
        k += 4;
      }
      chunk += 'Z';
      if (flecks) {
        const holes = tooth(buffer, count, flecks, openness(alpha, s.impression));
        for (let k = 0; k < holes * 6; k += 6)
          chunk +=
            'M' +
            xy(flecks[k], flecks[k + 1]) +
            'L' +
            xy(flecks[k + 2], flecks[k + 3]) +
            ' ' +
            xy(flecks[k + 4], flecks[k + 5]) +
            'Z';
      }
      chunk += '"/>\n';
    } else
      chunk +=
        '<path fill="' +
        color +
        '" opacity="' +
        (exact ? alpha : Math.round(alpha * 1000) / 1000) +
        '" d="M' +
        xy(x, y) +
        'C' +
        xy(a, b) +
        ' ' +
        xy(c, d) +
        ' ' +
        xy(u, v) +
        ' ' +
        xy(e, f) +
        ' ' +
        xy(g, h) +
        ' ' +
        xy(x, y) +
        'Z"/>\n';
    if (++index === layers[group].end) chunk += '</g>';
    if (chunk.length > 65536) {
      chunks.push(chunk);
      chunk = '';
    }
  });
  chunks.push(
    chunk +
      '</g>' +
      (textureMask ? '</g>' : '') +
      (s.nib ? paperSVG(s.nib, textureMask, s.impression) : '') +
      '</svg>',
  );
  return chunks.join('');
}
