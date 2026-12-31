import { frameCache } from './cache.ts';
import { draw } from './draw.ts';
import type { Request, Response } from './types.ts';
const frame = frameCache();
const send = (message: Response, transfer: Transferable[] = []) =>
  self.postMessage(message, { transfer });
self.onmessage = ({ data: { pixels, w, h, options } }: MessageEvent<Request>) => {
  try {
    if (options.quality !== 'normal' && options.quality !== 'draft') {
      send({ stage: 'Sketching a quick preview' });
      const draft = draw(pixels, w, h, { ...options, quality: 'draft' });
      send({ draft }, [draft.points.buffer]);
    }
    const art = draw(pixels, w, h, options, (stage) => send({ stage }), undefined, undefined, frame);
    send({ art }, [art.points.buffer]);
  } catch (error) {
    send({ error: error instanceof Error ? error.message : 'Drawing failed.' });
  }
};
