import type { Sketch } from './types.ts';
import type { Color } from './colors.ts';
import type { PageSettings } from './page.ts';
import { vectorPDF } from './pdf.ts';

export type PrintRequest = { sketch: Sketch; color: Color; page: PageSettings };
export type PrintResponse = { pdf: Blob } | { error: string } | { percent: number };
self.onmessage = async ({ data }: MessageEvent<PrintRequest>) => {
  try {
    const pdf = await vectorPDF(data.sketch, data.color, data.page, (percent) =>
      self.postMessage({ percent }),
    );
    self.postMessage({ pdf });
  } catch {
    self.postMessage({ error: 'Could not prepare this PDF. Try a lower drawing quality.' });
  }
};
