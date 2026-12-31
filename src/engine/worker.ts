import { draw } from './draw.ts';
import type { Request, Response } from './types.ts';
const send = (message: Response, transfer: Transferable[] = []) =>
  self.postMessage(message, { transfer });
self.onmessage = ({ data: { pixels, w, h, options } }: MessageEvent<Request>) => {
  try {
    const art = draw(pixels, w, h, options, (stage) => send({ stage }));
    send({ art }, [art.points.buffer]);
  } catch (error) {
    send({ error: error instanceof Error ? error.message : 'Drawing failed.' });
  }
};
