import { separate } from './background.ts';
import type { Request } from './types.ts';

// Use the same input pixels and cost function as the final drawing.
self.onmessage = ({ data: { pixels, w, h, options } }: MessageEvent<Request>) => {
  const matte = separate(pixels, w, h, options);
  self.postMessage(matte, { transfer: matte ? [matte.mask.buffer] : [] });
};
