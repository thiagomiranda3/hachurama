import { type InkFile, inkFile } from './ink-export.ts';
import type { Sketch } from './types.ts';
import type { Color } from './colors.ts';

export type InkRequest = { sketch: Sketch; side: number; format: InkFile; color: Color };
export type InkResponse = { file: Blob } | { stage: string } | { error: string };
self.onmessage = async ({ data }: MessageEvent<InkRequest>) => {
  try {
    const { sketch, side, format, color } = data;
    const work = new OffscreenCanvas(1, 1);
    // All used 2D methods are shared by HTML and offscreen canvases. Adapt
    // only the output encoder and the factory at this boundary.
    const file = await inkFile(
      sketch,
      color,
      side,
      format,
      work as unknown as HTMLCanvasElement,
      (c) => (c as unknown as OffscreenCanvas).convertToBlob({ type: 'image/png' }),
      (stage) => self.postMessage({ stage }),
    );
    self.postMessage({ file });
  } catch (error) {
    self.postMessage({
      error: error instanceof Error ? error.message : 'Could not prepare these layers.',
    });
  }
};
