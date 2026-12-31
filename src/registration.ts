import type { Sketch } from './engine/types.ts';

export type Frame = Pick<Sketch, 'w' | 'h' | 'margin' | 'box'>;
export type Rect = [number, number, number, number];
export type View = { zoom: number; x: number; y: number };
export const fit = (): View => ({ zoom: 1, x: 0.5, y: 0.5 });
const bound = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

// Frame boxes use normalized photo corners. The canvas API takes a corner and
// two extents instead. Only compare pixels from the same part of the photo.
export function sharedArea(a: number[], b: number[]): Rect | null {
  const x = Math.max(a[0], b[0]),
    y = Math.max(a[1], b[1]);
  const w = Math.min(a[2], b[2]) - x,
    h = Math.min(a[3], b[3]) - y;
  return w > 0 && h > 0 ? [x, y, w, h] : null;
}

export function photoArea(width: number, height: number, [x, y, w, h]: Rect): Rect {
  return [x * width, y * height, w * width, h * height];
}

// Paint uses one long-side scale, even when rounding the shorter dimension.
export function drawingArea(s: Frame, side: number, [x, y, w, h]: Rect): Rect {
  const [x0, y0, x1, y1] = s.box;
  const scale = side / Math.max(s.w, s.h),
    pad = s.margin * scale;
  const u = ((s.w - 2 * s.margin) * scale) / (x1 - x0),
    v = ((s.h - 2 * s.margin) * scale) / (y1 - y0);
  return [pad + (x - x0) * u, pad + (y - y0) * v, w * u, h * v];
}

// Return the visible paper and a normalized view center. When zooming from
// the pointer the same point of the original remains underneath it.
export function viewport(aspect: number, width: number, height: number, state: View) {
  const zoom = bound(state.zoom, 1, 12);
  const h = Math.min(height, width / aspect) * zoom,
    w = h * aspect;
  const a = Math.min(0.5, width / (2 * w)),
    b = Math.min(0.5, height / (2 * h));
  const x = bound(state.x, a, 1 - a),
    y = bound(state.y, b, 1 - b);
  const dest: Rect = [width / 2 - x * w, height / 2 - y * h, w, h];
  return { dest, view: { x, y, zoom } };
}
export function magnify(view: View, rect: Rect, ratio: number, dx = 0, dy = 0) {
  const zoom = bound(view.zoom * ratio, 1, 12);
  const shift = 1 - view.zoom / zoom;
  return { zoom, x: view.x + (shift * dx) / rect[2], y: view.y + (shift * dy) / rect[3] };
}
