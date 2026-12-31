import type { Impression } from './pencil-paper.ts';
import type { Nib } from './nib.ts';

// Paper texture is described by two small vector patterns in hundredths of a
// drawing unit. They have different periods so the same motif rarely repeats.
export const opacity: Record<Nib, number> = {
  'india ink': 0.064,
  ballpoint: 0.114,
  fineliner: 0.076,
  fountain: 0.082,
  gel: 0.16,
  graphite: 0.367,
  'colored pencil': 0.31,
};

export function grainLift(nib: Nib, paper?: Impression) {
  return opacity[nib] * (!paper ? 1 : paper.mode === 'open' ? 1.17 : nib === 'graphite' ? 0.88 : 0.81);
}
type Pattern = { width: number; height: number; diameter: number; fibers: Int16Array };
function tile(width: number, height: number, diameter: number, count: number): Pattern {
  let state = width * height;
  const roll = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  const lines = [];
  for (let i = 0; i < count; i++) {
    const x = Math.floor(roll() * width),
      y = Math.floor(roll() * height);
    const angle = Math.PI * roll(),
      span = (0.2 + 1.6 * roll()) * diameter;
    const dx = Math.round(span * Math.cos(angle)),
      dy = Math.round(span * Math.sin(angle));
    // Wrap fibers at both boundaries to avoid a regular strip of smooth paper.
    const r = diameter * 0.5;
    const xs = [x],
      ys = [y];
    if (Math.min(x, x + dx) < r) xs.push(x + width);
    if (Math.max(x, x + dx) > width - r) xs.push(x - width);
    if (Math.min(y, y + dy) < r) ys.push(y + height);
    if (Math.max(y, y + dy) > height - r) ys.push(y - height);
    for (const a of xs) for (const b of ys) lines.push(a, b, dx, dy);
  }
  return { width, height, diameter, fibers: Int16Array.from(lines) };
}
let patterns: Pattern[] | undefined;
export function texture() {
  return (patterns ??= [tile(1321, 1151, 8, 4770), tile(1867, 1789, 16, 1270)]);
}

export function canvasLike(canvas: HTMLCanvasElement, width: number, height: number) {
  // Node proofs supply a native Canvas rather than a DOM node.
  const out =
    typeof document === 'undefined'
      ? new (canvas.constructor as new (w: number, h: number) => HTMLCanvasElement)(width, height)
      : document.createElement('canvas');
  out.width = width;
  out.height = height;
  return out;
}

let cache: { scale: number; tiles: HTMLCanvasElement[] } | undefined;
function renderTile(canvas: HTMLCanvasElement, pattern: Pattern, scale: number) {
  const { width, height, diameter, fibers } = pattern;
  const w = Math.max(1, Math.ceil((width * scale) / 100)),
    h = Math.max(1, Math.ceil((height * scale) / 100));
  const multiplier = Math.max(1, Math.ceil(12 / scale));
  const source = canvasLike(canvas, w * multiplier, h * multiplier);
  const ctx = source.getContext('2d')!;
  ctx.scale(source.width / width, source.height / height);
  ctx.lineCap = 'round';
  ctx.lineWidth = diameter;
  ctx.strokeStyle = 'white';
  ctx.beginPath();
  for (let i = 0; i < fibers.length; i += 4) {
    ctx.moveTo(fibers[i], fibers[i + 1]);
    ctx.lineTo(fibers[i] + fibers[i + 2], fibers[i + 1] + fibers[i + 3]);
  }
  ctx.stroke();
  if (multiplier === 1) return source;
  const result = canvasLike(canvas, w, h);
  const target = result.getContext('2d')!;
  target.imageSmoothingQuality = 'high';
  target.drawImage(source, 0, 0, w, h);
  return result;
}

// Composite the paper exactly once, even on a partially replayed or edited drawing.
export function paper(
  canvas: HTMLCanvasElement,
  nib: Nib,
  scale: number,
  lift = false,
  impression?: Impression,
) {
  const ctx = canvas.getContext('2d')!;
  if (cache?.scale !== scale)
    cache = { scale, tiles: texture().map((p) => renderTile(canvas, p, scale)) };
  const tiles = cache.tiles;
  for (const [i, p] of texture().entries()) {
    const tile = tiles[i];
    const sx = (p.width * scale) / (100 * tile.width),
      sy = (p.height * scale) / (100 * tile.height);
    ctx.save();
    ctx.setTransform(sx, 0, 0, sy, 0, 0);
    if (lift) ctx.globalCompositeOperation = 'destination-out';
    ctx.globalAlpha = grainLift(nib, impression);
    ctx.fillStyle = ctx.createPattern(tile, 'repeat')!;
    ctx.fillRect(0, 0, canvas.width / sx, canvas.height / sy);
    ctx.restore();
  }
}

// Outlines avoid dropping subpixel strokes in a luminance mask. Each end
// is a semicircle. Work in ten-thousandths of a unit for short relative
// arc commands. SVG expands a slightly undersized radius to half the chord.
function fiberOutlines({ fibers, diameter }: Pattern, ink = 'black') {
  const radius = diameter * 50;
  const arc = 'a' + (radius - 1) + ' ' + (radius - 1) + ' 0 0 1 ';
  let d = '';
  for (let k = 0; k < fibers.length; k += 4) {
    const x = 100 * fibers[k],
      y = 100 * fibers[k + 1];
    const dx = 100 * fibers[k + 2],
      dy = 100 * fibers[k + 3];
    const ratio = radius / Math.hypot(dx, dy);
    const u = Math.round(dy * ratio),
      v = Math.round(-dx * ratio);
    d +=
      'M' +
      (x + u) +
      ' ' +
      (y + v) +
      'l' +
      dx +
      ' ' +
      dy +
      arc +
      -2 * u +
      ' ' +
      -2 * v +
      'l' +
      -dx +
      ' ' +
      -dy +
      arc +
      2 * u +
      ' ' +
      2 * v +
      'Z';
  }
  return '<path transform="scale(0.0001)" d="' + d + '" fill="' + ink + '"/>';
}

export function paperSVG(nib: Nib, mask = false, impression?: Impression) {
  const outlined = mask || nib === 'graphite' || nib === 'colored pencil';
  const svg = texture()
    .map((pattern, i) => {
      const { width, height, diameter, fibers } = pattern;
      let d = '';
      if (!outlined)
        for (let k = 0; k < fibers.length; k += 4) {
          d += 'M' + fibers[k] + ' ' + fibers[k + 1] + 'l' + fibers[k + 2] + ' ' + fibers[k + 3];
        }
      const id = 'paper-' + i;
      const path = outlined
        ? fiberOutlines(pattern, mask ? 'black' : 'white')
        : `<path transform="scale(0.01)" d="${d}" fill="none" stroke="white" stroke-width="${diameter}" stroke-linecap="round"/>`;
      return `<defs><pattern id="${id}" width="${width / 100}" height="${height / 100}" patternUnits="userSpaceOnUse" patternContentUnits="userSpaceOnUse">${path}</pattern></defs><rect width="100%" height="100%" fill="url(#${id})" opacity="${grainLift(nib, impression)}"/>`;
    })
    .join('');
  if (!mask) return svg;
  return (
    '<defs><mask id="tooth" maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%"><rect width="100%" height="100%" fill="white"/>' +
    svg +
    '</mask></defs>'
  );
}
