import { type Color, layerPass } from './render.ts';
import { canvasLike, paper } from './paper.ts';
import type { Sketch } from './types.ts';

type Group = { name: string; start: number; end: number; ink: boolean; lift: boolean };

export function groups(sketch: Sketch) {
  const result: Group[] = [];
  let start = 0;
  for (const { name, end } of sketch.layers) {
    if (!/^[A-Za-z]+$/.test(name) || !Number.isSafeInteger(end) || end < start || end > sketch.count)
      throw Error('Invalid drawing layer.');
    let ink = false,
      lift = false;
    for (let j = start; j < end && (!ink || !lift); j++) {
      if (sketch.points[j * 11 + 9] === 0) continue;
      if (sketch.points[j * 11 + 10] === 3) lift = true;
      else ink = true;
    }
    if (ink || lift) result.push({ name, start, end, ink, lift });
    start = end;
  }
  if (start !== sketch.count) throw Error('Unassigned strokes.');
  return result;
}

function strips(canvas: HTMLCanvasElement, visit: (y: number, height: number) => void) {
  const step = Math.max(1, Math.floor(200000 / canvas.width));
  for (let y = 0; y < canvas.height; y += step) visit(y, Math.min(step, canvas.height - y));
}

function grain(s: Sketch, side: number, work: HTMLCanvasElement) {
  const scale = side / Math.max(s.w, s.h);
  work.width = Math.round(s.w * scale);
  work.height = Math.round(s.h * scale);
  const factor = new Uint8ClampedArray(work.width * work.height);
  if (!s.nib) return factor.fill(255);
  const ctx = work.getContext('2d', { alpha: true, willReadFrequently: true })!;
  ctx.fillRect(0, 0, work.width, work.height);
  paper(work, s.nib, scale, true, s.impression);
  strips(work, (y, h) => {
    const data = ctx.getImageData(0, y, work.width, h).data;
    for (let j = y * work.width, k = 3; k < data.length; k += 4) factor[j++] = data[k];
  });
  return factor;
}

// Let a be this layer's alpha on clear paper, T the fraction of earlier
// paint that survives every stroke (including erasers), and m the amount
// still visible through later erasers and grain. A normal PNG layer with
// alpha m*a transmits 1-m*a. To leave earlier contributions multiplied
// by m*T we pass m*T/(1-m*a) down the stack. Start at the top with grain.
// This preserves interleaved erasers and later repainting without adding
// opaque dots of the old paper color to any layer.
export function separate(
  work: HTMLCanvasElement,
  coverage: HTMLCanvasElement | undefined,
  factor: Uint8ClampedArray,
) {
  const ctx = work.getContext('2d')!,
    mask = coverage?.getContext('2d');
  const width = work.width;
  strips(work, (y, h) => {
    const out = ctx.getImageData(0, y, width, h),
      rgba = out.data;
    const combined = mask?.getImageData(0, y, width, h).data;
    for (let i = y * width, k = 3; k < rgba.length; i++, k += 4) {
      const a = rgba[k],
        m = factor[i];
      const u = combined ? Math.max(a, combined[k]) : a;
      if (m === 255 && u === a) continue;
      if (!u) continue;
      const opacity = m * a;
      rgba[k] = opacity / 255;
      if (!rgba[k]) rgba[k - 1] = rgba[k - 2] = rgba[k - 3] = 0;
      factor[i] = (255 * m * (255 - u)) / (65025 - opacity);
    }
    ctx.putImageData(out, 0, y);
  });
}

export async function splitLayers(
  s: Sketch,
  side: number,
  color: Color,
  work: HTMLCanvasElement,
  write: (canvas: HTMLCanvasElement, name: string, number: number) => Promise<void>,
) {
  const passes = groups(s);
  let number = passes.filter((p) => p.ink).length;
  if (!number) throw Error('Show a layer with ink before exporting.');
  const factor = grain(s, side, work);
  const mask = canvasLike(work, 1, 1);
  let attenuated = !!s.nib;
  try {
    for (const { name, start, end, ink, lift } of passes.reverse()) {
      const piece = {
        ...s,
        count: end - start,
        points: s.points.subarray(start * 11, end * 11),
        tipPressure: s.tipPressure?.subarray(start, end),
      };
      layerPass(work, piece, side, color);
      if (lift) layerPass(mask, piece, side, color, true);
      attenuated ||= lift;
      if (attenuated) separate(work, lift ? mask : undefined, factor);
      if (ink) await write(work, name, number--);
    }
  } finally {
    mask.width = mask.height = work.width = work.height = 1;
  }
}
