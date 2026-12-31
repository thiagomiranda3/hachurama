import { toneDifference, colors } from './engine/colors.ts';
import { groups } from './engine/layers.ts';
import { inkFile, type InkFile } from './engine/ink-export.ts';
import type { Sketch } from './engine/types.ts';
import type { Color } from './engine/colors.ts';
import InkWorker from './engine/ink.worker.ts?worker&inline';
import type { InkRequest, InkResponse } from './engine/ink.worker.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const errorText = 'Could not prepare the ink. Try a smaller size.';

async function renderInk(
  request: InkRequest,
  signal: AbortSignal,
  progress: (title: string) => void,
): Promise<Blob> {
  signal.throwIfAborted();
  if (typeof OffscreenCanvas === 'undefined' || !OffscreenCanvas.prototype.convertToBlob) {
    await new Promise(requestAnimationFrame);
    signal.throwIfAborted();
    const encode = (work: HTMLCanvasElement) =>
      new Promise<Blob>((resolve, reject) => {
        signal.throwIfAborted();
        work.toBlob((file) => {
          if (signal.aborted) reject(signal.reason);
          else if (file) resolve(file);
          else reject(Error(errorText));
        }, 'image/png');
      });
    return inkFile(
      request.sketch,
      request.color,
      request.side,
      request.format,
      document.createElement('canvas'),
      encode,
      (stage) => {
        signal.throwIfAborted();
        progress(stage);
      },
    );
  }
  const worker = new InkWorker();
  let abort: () => void = () => {};
  try {
    return await new Promise<Blob>((resolve, reject) => {
      abort = () => reject(signal.reason);
      signal.addEventListener('abort', abort, { once: true });
      worker.onmessage = ({ data }: MessageEvent<InkResponse>) => {
        if ('file' in data) resolve(data.file);
        else if ('stage' in data) progress(data.stage);
        else reject(Error(data.error));
      };
      worker.onerror = () => reject(Error(errorText));
      worker.postMessage(request);
    });
  } finally {
    signal.removeEventListener('abort', abort);
    worker.terminate();
  }
}

export function inkDialog(
  sketch: Sketch,
  color: Color,
  layered: boolean,
  save: (file: Blob, format: InkFile) => void,
) {
  const dialog = $<HTMLDialogElement>('inkDialog'),
    options = $<HTMLFieldSetElement>('inkOptions');
  const format = $<HTMLSelectElement>('inkFormat'),
    size = $<HTMLSelectElement>('inkSize');
  const submit = $<HTMLButtonElement>('saveInk'),
    status = $('inkStatus'),
    image = $<HTMLImageElement>('inkProof');
  const pencil = sketch.nib === 'colored pencil';
  $('inkHeading').textContent = pencil ? 'Transparent drawing' : 'Transparent ink';
  const controls = $('inkGrounds').querySelectorAll('button');
  const session = new AbortController(),
    { signal } = session;
  const active = () => !signal.aborted && dialog.open;
  let url: string | undefined;
  const visible = groups(sketch).filter((group) => group.ink);
  const progress = (stage: string) => {
    if (active()) status.textContent = stage;
  };
  function select(button: HTMLButtonElement) {
    for (const b of controls) b.setAttribute('aria-pressed', String(b === button));
    const ground = button.dataset.ground;
    $('inkBoard').dataset.ground = ground;
    const paper = ground === 'dark' ? '#1e283f' : ground === 'white' ? '#ffffff' : '#e7eaf0';
    const difference = toneDifference({ ink: colors(color).ink, paper });
    $('inkContrast').textContent =
      sketch.nib === 'colored pencil'
        ? 'Use light backgrounds to see the full pencil palette.'
        : Math.abs(difference) < 52
          ? 'Low contrast. Try ' + (ground === 'dark' ? 'lighter' : 'darker') + ' ink in the studio.'
          : 'Backgrounds are for preview only.';
  }
  for (const button of controls) button.addEventListener('click', () => select(button), { signal });
  select(controls[0]);
  function refresh() {
    const scale = Number(size.value) / Math.max(sketch.w, sketch.h);
    $('inkDimensions').textContent =
      Math.round(sketch.w * scale) + ' × ' + Math.round(sketch.h * scale) + ' px';
    $('inkLayers').textContent = visible.length ? visible.map((layer) => layer.name).join(' · ') : '';
    const kind = format.value as InkFile;
    const copy = {
      png: 'Save the visible drawing on a transparent background.',
      ora: 'Open the editable stack in an OpenRaster editor.',
      zip: 'Includes the finished drawing and numbered PNGs. Place 01 at the bottom.',
    };
    $('inkExplanation').textContent =
      copy[kind] +
      (kind !== 'png'
        ? ' Recovery marks already cut through the layers below. Change layer visibility in the studio to undo those cuts.'
        : '');
    submit.textContent = 'Save ' + kind.toUpperCase();
  }
  format.value = layered ? 'ora' : 'png';
  options.disabled = false;
  submit.disabled = true;
  image.hidden = true;
  options.addEventListener('input', refresh, { signal });
  $('cancelInk').addEventListener('click', () => dialog.close(), { signal });
  dialog.addEventListener(
    'close',
    () => {
      session.abort();
      image.hidden = true;
      image.removeAttribute('src');
      if (url) URL.revokeObjectURL(url);
      options.disabled = false;
      status.textContent = '';
    },
    { once: true },
  );
  submit.addEventListener(
    'click',
    async () => {
      submit.disabled = options.disabled = true;
      const fileType = format.value as InkFile;
      try {
        const file = await renderInk(
          { sketch, color, side: Number(size.value), format: fileType },
          signal,
          progress,
        );
        if (active()) {
          save(file, fileType);
          dialog.close();
        }
      } catch (error) {
        if (!active()) return;
        progress(error instanceof Error ? error.message : errorText);
        submit.disabled = options.disabled = false;
      }
    },
    { signal },
  );
  refresh();
  dialog.showModal();
  if (!visible.length) {
    options.disabled = true;
    progress('Show at least one layer with ink in Drawing layers.');
    return;
  }
  progress('Preparing a preview…');
  renderInk({ sketch, color, side: 1080, format: 'png' }, signal, () => {})
    .then(async (file) => {
      if (!active()) return;
      url = URL.createObjectURL(file);
      image.src = url;
      await image.decode();
      if (!active()) return;
      image.hidden = false;
      submit.disabled = false;
      progress('');
    })
    .catch(() => progress(errorText));
}
