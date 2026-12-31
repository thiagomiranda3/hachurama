import { animalPortrait } from './fur-frame.ts';
import { frameData } from './analysis.ts';
import type { Options, Sketch } from './types.ts';

// Each worker owns one immutable framing result. Match all source bytes across
// structured clones. A same-sized replacement photo must never reuse the old crop.
export function frameCache(limit = 36 * 1024 ** 2) {
  let cached:
    { pixels: Uint8ClampedArray; key: string; frame: ReturnType<typeof frameData> } | undefined;
  return (data: Uint8ClampedArray, w: number, h: number, opts: Parameters<typeof frameData>[3]) => {
    const key = JSON.stringify([
      w,
      h,
      opts.side,
      opts.scene,
      opts.autoFrame,
      animalPortrait(opts),
      animalPortrait(opts) && opts.instrument === 'ballpoint',
      opts.cx,
      opts.cy,
      opts.reach,
    ]);
    if (cached?.key === key) {
      const prev = cached.pixels;
      let i = 0;
      while (i < data.length && data[i] === prev[i]) i++;
      if (i === data.length) return cached.frame;
    }
    cached = undefined;
    const frame = frameData(data, w, h, opts);
    if (
      data.byteLength +
        frame.n * 12 +
        (frame.shadow?.byteLength ?? 0) +
        (frame.stencil?.mask.byteLength ?? 0) <=
      limit
    )
      cached = { key, pixels: data.slice(), frame };
    return frame;
  };
}

// The owner replaces the entire cache when a photo is opened.
export function drawings(limit = 32 * 1024 ** 2) {
  const entries = new Map<string, Sketch>();
  const key = (settings: Options) => JSON.stringify(settings, Object.keys(settings).sort());
  const size = (art: Sketch) => art.points.buffer.byteLength + (art.toneMix?.buffer.byteLength ?? 0);
  let bytes = 0;
  function take(k: string) {
    const prior = entries.get(k);
    if (prior) {
      entries.delete(k);
      bytes -= size(prior);
    }
    return prior;
  }
  function add(k: string, art: Sketch) {
    entries.set(k, art);
    bytes += size(art);
  }
  return {
    get(settings: Options) {
      const k = key(settings),
        prior = take(k);
      if (prior) add(k, prior);
      return prior;
    },
    set(settings: Options, art: Sketch) {
      const k = key(settings);
      take(k);
      if (size(art) > limit) return;
      add(k, art);
      while (bytes > limit || entries.size > 4) take(entries.keys().next().value!);
    },
  };
}
