import { transparent, type Color } from './render.ts';
import { canvasLike } from './paper.ts';
import { groups, splitLayers } from './layers.ts';
import { Archive } from './archive.ts';
import type { Sketch } from './types.ts';

export type InkFile = 'png' | 'zip' | 'ora';
type Encoder = (canvas: HTMLCanvasElement) => Promise<Blob>;
type Progress = (label: string) => void;
type Layer = { path: string; name: string; number: number };

function stack(width: number, height: number, layers: Layer[]) {
  // groups() only accepts plain English layer names. The first XML child is
  // the uppermost, which is also the order produced by the reverse pass.
  const tags = layers.map(
    ({ name, path }) =>
      '    <layer name="' +
      name +
      '" x="0" y="0" opacity="1.0" visibility="visible" composite-op="svg:src-over" src="' +
      path +
      '"/>',
  );
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n<image version="0.0.6" w="' +
    width +
    '" h="' +
    height +
    '">\n  <stack>\n' +
    tags.join('\n') +
    '\n  </stack>\n</image>\n'
  );
}
function instructions(layers: Layer[]) {
  const names = layers.map(({ path }) => path).reverse();
  return [
    'Hachurama ink layers',
    '',
    'Ink.png contains the finished drawing on transparent paper.',
    'To edit the layers instead, place these PNGs in a stack from bottom to top.',
    'Use normal blending and 100% opacity. Add your own background underneath.',
    '',
    ...names,
    '',
    'Recovery strokes and grain have already removed ink from the layers below.',
    'To undo those cuts, change visibility in the studio and export again.',
    'Small rounding differences may appear when stacking 8-bit transparent files.',
    '',
  ].join('\n');
}
async function thumbnail(canvas: HTMLCanvasElement, encode: Encoder) {
  const ratio = Math.min(1, 256 / Math.max(canvas.width, canvas.height));
  const thumb = canvasLike(
    canvas,
    Math.max(1, Math.round(canvas.width * ratio)),
    Math.max(1, Math.round(canvas.height * ratio)),
  );
  try {
    const c = thumb.getContext('2d')!;
    c.imageSmoothingQuality = 'high';
    c.drawImage(canvas, 0, 0, thumb.width, thumb.height);
    return await encode(thumb);
  } finally {
    thumb.width = thumb.height = 1;
  }
}

export async function inkFile(
  sketch: Sketch,
  color: Color,
  side: number,
  format: InkFile,
  work: HTMLCanvasElement,
  encode: Encoder,
  progress: Progress = () => {},
) {
  if (!Number.isSafeInteger(side) || side < 1 || side > 4800 || !['png', 'zip', 'ora'].includes(format))
    throw Error('Check the output size and format.');
  const passes = groups(sketch).filter((group) => group.ink);
  if (!passes.length) throw Error('Show a layer with ink before exporting.');
  try {
    progress('Preparing ink…');
    transparent(work, sketch, side, color);
    const { width, height } = work;
    const merged = await encode(work);
    if (format === 'png') return merged;
    const archive = new Archive();
    const ora = format === 'ora';
    if (ora) {
      await archive.add('mimetype', 'image/openraster');
      await archive.add('Thumbnails/thumbnail.png', await thumbnail(work, encode));
    }
    await archive.add(ora ? 'mergedimage.png' : 'Ink.png', merged);
    const layers: Layer[] = [];
    await splitLayers(sketch, side, color, work, async (canvas, name, number) => {
      progress('Layer ' + (layers.length + 1) + ' of ' + passes.length + ' · ' + name);
      const path = ora
        ? 'data/layer' + number + '.png'
        : 'Layers/' + String(number).padStart(2, '0') + ' ' + name + '.png';
      layers.push({ name, path, number });
      await archive.add(path, await encode(canvas));
    });
    if (ora) {
      await archive.add('stack.xml', stack(width, height, layers));
      return archive.build('image/openraster');
    }
    await archive.add('README.txt', instructions(layers));
    return archive.build();
  } finally {
    work.width = work.height = 1;
  }
}
