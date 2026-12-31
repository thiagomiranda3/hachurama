import type { Recipe } from './engine/settings.ts';
import type { Result, SeriesSize } from './engine/series.ts';
import { renderResult } from './engine/series-render.ts';
import { readOnce } from './photo.ts';
import DrawingWorker from './engine/worker.ts?worker&inline';
import type { SeriesRequest, SeriesResponse } from './engine/worker.ts';

export async function seriesPhoto(
  file: File,
  state: Recipe,
  side: SeriesSize,
  signal: AbortSignal,
  progress: (stage: string) => void,
) {
  const input = await readOnce(file, signal);
  signal.throwIfAborted();
  const worker = new DrawingWorker();
  let cancel = () => {};
  try {
    return await new Promise<Result>((resolve, reject) => {
      cancel = () => reject(signal.reason);
      signal.addEventListener('abort', cancel, { once: true });
      worker.onerror = () => reject(Error('Could not draw this photo. Try a lower quality.'));
      worker.onmessage = ({ data }: MessageEvent<SeriesResponse>) => {
        if (signal.aborted) return;
        if ('error' in data) reject(Error(data.error));
        else if ('stage' in data) progress(data.stage);
        else if ('finished' in data) resolve(data.finished);
        else if ('art' in data) {
          // Browsers without a worker canvas can still encode the image on
          // the main thread. Never retain the full raster for the results list.
          const encode = (canvas: HTMLCanvasElement) =>
            new Promise<Blob>((ok, fail) => {
              signal.throwIfAborted();
              canvas.toBlob(
                (b) => (b ? ok(b) : fail(Error('Could not encode this photo.'))),
                'image/png',
              );
            });
          resolve(renderResult(data.art, state.color, side, document.createElement('canvas'), encode));
        }
      };
      const request: SeriesRequest = { ...input, options: state.settings, series: { state, side } };
      worker.postMessage(request, [input.pixels.buffer]);
    });
  } finally {
    signal.removeEventListener('abort', cancel);
    worker.terminate();
  }
}
