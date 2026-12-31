import { damage } from './spatial.ts';
import { paint, type Color } from './render.ts';
import type { Sketch } from './types.ts';

export function patch(
  canvas: HTMLCanvasElement,
  previous: Sketch,
  art: Sketch,
  side: number,
  color: Color,
) {
  if (previous.w !== art.w || previous.h !== art.h || previous.margin !== art.margin) return false;
  const changed = damage(previous, art);
  if (!changed) return false;
  if (!changed.box.length) return true;
  const scale = side / Math.max(art.w, art.h);
  const [x, y, r, d] = changed.box.map((v, i) =>
    (i < 2 ? Math.floor : Math.ceil)((v + art.margin) * scale),
  );
  const left = Math.max(0, x),
    top = Math.max(0, y);
  const w = Math.min(canvas.width, r) - left,
    h = Math.min(canvas.height, d) - top;
  if (w <= 0 || h <= 0) return true;
  // Preserve the exact raster origin and antialiasing of a full replay.
  const scratch = document.createElement('canvas');
  paint(scratch, changed.sketch, side, color);
  const ctx = canvas.getContext('2d')!;
  ctx.save();
  ctx.resetTransform();
  ctx.drawImage(scratch, left, top, w, h, left, top, w, h);
  ctx.restore();
  scratch.width = scratch.height = 1;
  return true;
}
