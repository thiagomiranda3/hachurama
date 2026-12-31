import { measure } from './gesture.ts';
import { inspectSheet } from './scan.ts';
import type { Sheet } from './sheet.ts';

export type SheetRequest = { id: number; sheet: Sheet; source?: ImageData };

let source: ImageData | undefined;
self.onmessage = ({ data }: MessageEvent<ImageData | SheetRequest>) => {
  const id = 'sheet' in data ? data.id : undefined;
  try {
    if ('sheet' in data) {
      source = data.source ?? source;
      if (!source) throw Error('Choose a page to correct.');
      const result = inspectSheet(source.data, source.width, source.height, data.sheet);
      self.postMessage({ ...result, id }, { transfer: [result.proof.buffer] });
    } else {
      self.postMessage({ pen: measure(data.data, data.width, data.height, true) });
    }
  } catch (error) {
    self.postMessage({
      id,
      error: error instanceof Error ? error.message : 'Could not measure that drawing.',
    });
  }
};
