import { composeDrawing, type Recipe } from './settings.ts';
import type { SeriesSize, Result } from './series.ts';
import { renderResult } from './series-render.ts';
import { frameCache } from './cache.ts';
import { draw } from './draw.ts';
import type { Request, Response, Sketch } from './types.ts';
export type SeriesRequest = Request & { series?: { state: Recipe; side: SeriesSize } };
export type SeriesResponse = Response | { finished: Result };
const frame = frameCache();
const buffers = (art: Sketch) =>
  art.toneMix ? [art.points.buffer, art.toneMix.buffer] : [art.points.buffer];
const send = (message: SeriesResponse, transfer: Transferable[] = []) =>
  self.postMessage(message, { transfer });
self.onmessage = async ({ data: { pixels, w, h, options, series } }: MessageEvent<SeriesRequest>) => {
  try {
    if (series) {
      const raw = draw(pixels, w, h, options, (stage) => send({ stage }));
      const art = composeDrawing(raw, series.state);
      send({ stage: 'Saving ink' });
      if (
        typeof OffscreenCanvas !== 'undefined' &&
        typeof OffscreenCanvas.prototype.convertToBlob === 'function'
      ) {
        const canvas = new OffscreenCanvas(1, 1);
        const finished = await renderResult(
          art,
          series.state.color,
          series.side,
          canvas as unknown as HTMLCanvasElement,
          (c) => (c as unknown as OffscreenCanvas).convertToBlob({ type: 'image/png' }),
        );
        send({ finished });
      } else send({ art }, buffers(art));
      return;
    }
    if (options.quality !== 'normal' && options.quality !== 'draft') {
      send({ stage: 'Sketching a quick preview' });
      const draft = draw(pixels, w, h, { ...options, quality: 'draft' });
      send({ draft }, buffers(draft));
    }
    const art = draw(pixels, w, h, options, (stage) => send({ stage }), undefined, undefined, frame);
    send({ art }, buffers(art));
  } catch (error) {
    send({ error: error instanceof Error ? error.message : 'Drawing failed.' });
  }
};
