import { paint, type Color } from './render.ts';
import type { Sketch } from './types.ts';
import type { Result, SeriesSize } from './series.ts';
import { canvasLike } from './paper.ts';

export async function renderResult(
  art: Sketch,
  color: Color,
  side: SeriesSize,
  canvas: HTMLCanvasElement,
  encode: (c: HTMLCanvasElement) => Promise<Blob>,
): Promise<Result> {
  if (!art.count) throw Error('No visible strokes. Show more layers.');
  const preview = canvasLike(canvas, 1, 1);
  try {
    paint(canvas, art, side, color);
    const { width, height } = canvas;
    const scale = 192 / Math.max(width, height);
    preview.width = Math.max(1, Math.round(width * scale));
    preview.height = Math.max(1, Math.round(height * scale));
    const ctx = preview.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(canvas, 0, 0, preview.width, preview.height);
    const thumb = await encode(preview),
      png = await encode(canvas);
    return {
      png,
      thumb,
      width,
      height,
      count: art.count,
      protected: art.protectedFace === undefined ? undefined : !!art.protectedFace,
    };
  } finally {
    canvas.width = canvas.height = preview.width = preview.height = 1;
  }
}
