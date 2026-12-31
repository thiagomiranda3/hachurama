import { calibrated, scanContact } from './contact.ts';
import { measure } from './gesture.ts';
import { inspectSheet } from './scan.ts';
import type { Sheet } from './sheet.ts';

export type SheetRequest = { id: number; sheet: Sheet; source?: ImageData; widthMm?: number };
export type SampleRequest = { photo: ImageData; widthMm?: number };

let source: ImageData | undefined;
self.onmessage = ({ data }: MessageEvent<SampleRequest | SheetRequest>) => {
  const id = 'sheet' in data ? data.id : undefined;
  try {
    if ('sheet' in data) {
      source = data.source ?? source;
      if (!source) throw Error('Choose a page to correct.');
      const result = inspectSheet(source.data, source.width, source.height, data.sheet, data.widthMm);
      self.postMessage({ ...result, id }, { transfer: [result.proof.buffer] });
    } else {
      const {
        photo: { data: pixels, width, height },
        widthMm,
      } = data;
      const pen =
        widthMm === undefined
          ? measure(pixels, width, height, true)
          : calibrated(scanContact(pixels, width, height, width / widthMm));
      self.postMessage({ pen });
    }
  } catch (error) {
    self.postMessage({
      id,
      error: error instanceof Error ? error.message : 'Could not measure that drawing.',
    });
  }
};
