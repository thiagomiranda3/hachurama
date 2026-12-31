import type { Sketch } from './types.ts';
export const palettes = {
  blue: ['#121b64', '#1c338d', '#0a1047', '#ffffff'],
  black: ['#202024', '#323238', '#09090b', '#ffffff'],
  sepia: ['#532d22', '#804131', '#321a18', '#ffffff'],
};
export type Color = keyof typeof palettes;
function paths(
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
    visit(
      palette[p[i + 10]],
      p[i + 9],
      x,
      y,
      a + 0.73 * dx,
      b + 0.73 * dy,
      c + 0.86 * dx,
      d + 0.86 * dy,
      u,
      v,
      c - 0.86 * dx,
      d - 0.86 * dy,
      a - 0.73 * dx,
      b - 0.73 * dy,
    );
  }
}
export function paint(
  canvas: HTMLCanvasElement,
  s: Sketch,
  side: number,
  palette: Color = 'blue',
  start = 0,
  end = s.count,
) {
  const scale = side / Math.max(s.w, s.h);
  if (start === 0) {
    canvas.width = Math.round(s.w * scale);
    canvas.height = Math.round(s.h * scale);
  }
  const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
  if (!ctx) throw Error('Canvas is unavailable');
  if (start === 0) {
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.scale(scale, scale);
    ctx.translate(s.margin, s.margin);
  }
  paths(
    { ...s, points: s.points.subarray(start * 11, end * 11) },
    palettes[palette],
    (color, alpha, x, y, a, b, c, d, u, v, e, f, g, h) => {
      ctx.fillStyle = color;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(a, b, c, d, u, v);
      ctx.bezierCurveTo(e, f, g, h, x, y);
      ctx.fill();
    },
  );
  ctx.globalAlpha = 1;
}
export function svg(s: Sketch, palette: Color = 'blue', exact = false) {
  const scale = exact ? 1 : 0.05;
  let chunks = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${s.w}" height="${s.h}" viewBox="0 0 ${s.w} ${s.h}"><title>Hachurama</title><rect width="100%" height="100%" fill="white"/><g transform="translate(${s.margin} ${s.margin}) scale(${scale})">`,
  ];
  const xy = (x: number, y: number) =>
    exact ? x + ' ' + y : Math.round(x * 20) + ' ' + Math.round(y * 20);
  let chunk = '',
    index = 0,
    group = 0;
  const layers = s.layers ?? [{ name: 'Drawing', end: s.count }];
  paths(s, palettes[palette], (color, alpha, x, y, a, b, c, d, u, v, e, f, g, h) => {
    while (layers[group] && index === layers[group].end) group++;
    if (!index || index === layers[group - 1]?.end) chunk += '<g id="' + layers[group].name + '">';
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
  chunks.push(chunk + '</g></svg>');
  return chunks.join('');
}
