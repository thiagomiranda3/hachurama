import { measure } from './gesture.ts';
self.onmessage = ({ data }: MessageEvent<ImageData>) => {
  try {
    self.postMessage({ pen: measure(data.data, data.width, data.height, true) });
  } catch (error) {
    self.postMessage({
      error: error instanceof Error ? error.message : 'Could not measure that drawing.',
    });
  }
};
