import { layout, formats, type Page, type PageSettings } from './engine/page.ts';
import { paint, type Color } from './engine/render.ts';
import type { Sketch } from './engine/types.ts';
import PrintWorker from './engine/print.worker.ts?worker&inline';
import type { PrintRequest, PrintResponse } from './engine/print.worker.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const mm = (n: number) => String(Math.round(n * 10) / 10);
const size = ({ w, h }: { w: number; h: number }) => mm(w) + ' × ' + mm(h) + ' mm';

function preview(canvas: HTMLCanvasElement, drawing: HTMLCanvasElement, page: Page) {
  const scale = 1250 / Math.max(page.w, page.h);
  canvas.width = Math.round(page.w * scale);
  canvas.height = Math.round(page.h * scale);
  const context = canvas.getContext('2d')!;
  context.fillStyle = 'white';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.scale(scale, scale);
  const visible = page.visible,
    r = page.drawing;
  context.beginPath();
  context.rect(visible.x, visible.y, visible.w, visible.h);
  context.clip();
  context.imageSmoothingQuality = 'high';
  context.drawImage(drawing, r.x, r.y, r.w, r.h);
}

export function printDialog(
  sketch: Sketch,
  color: Color,
  source: HTMLCanvasElement | undefined,
  save: (pdf: Blob) => void,
) {
  const dialog = $<HTMLDialogElement>('printDialog'),
    canvas = $<HTMLCanvasElement>('pageCanvas');
  const fields = $<HTMLFieldSetElement>('printOptions');
  const format = $<HTMLSelectElement>('printSize'),
    orientation = $<HTMLSelectElement>('printOrientation');
  const margin = $<HTMLInputElement>('printMargin'),
    fit = $<HTMLSelectElement>('printFit'),
    position = $<HTMLInputElement>('printPosition');
  const status = $('printStatus'),
    submit = $<HTMLButtonElement>('savePDF');
  let worker: Worker | undefined;
  const drawing = source ?? document.createElement('canvas');
  const settings = (): PageSettings => ({
    format: format.value as PageSettings['format'],
    orientation: orientation.value as PageSettings['orientation'],
    fit: fit.value as PageSettings['fit'],
    margin: margin.valueAsNumber,
    position: position.valueAsNumber,
  });
  function refresh() {
    const options = settings();
    margin.max = String((formats[options.format][0] - 10) / 2);
    orientation.disabled = options.format === 'Square';
    status.textContent = '';
    $('trimControl').hidden = true;
    try {
      const page = layout(sketch, options);
      submit.disabled = false;
      margin.removeAttribute('aria-invalid');
      $('printMeasures').textContent = size(page) + ' sheet · ' + size(page.visible) + ' artwork';
      if (page.trim) {
        $('trimControl').hidden = false;
        $('trimAxis').textContent = page.trim === 'horizontal' ? 'Left to right' : 'Top to bottom';
        $('trimAmount').textContent = position.value + '%';
      }
      const percentage = Math.round(
        100 * (1 - (page.visible.w * page.visible.h) / (page.drawing.w * page.drawing.h)),
      );
      $('printHint').textContent =
        (page.trim
          ? 'Crops ' +
            (percentage === 100 ? 'over 99' : percentage === 0 ? 'under 1' : percentage) +
            '% of the drawing area. Clipped strokes remain in the file.'
          : 'Includes the full drawing and its border.') +
        ' Only visible layers are printed. Margins stay white.';
      preview(canvas, drawing, page);
    } catch (error) {
      submit.disabled = true;
      margin.setAttribute('aria-invalid', 'true');
      $('printMeasures').textContent = 'Check the margin to see the layout.';
      $('printHint').textContent = '';
      canvas.width = canvas.height = 1;
      status.textContent = error instanceof Error ? error.message : 'Check your settings.';
    }
  }
  function stop() {
    worker?.terminate();
    worker = undefined;
    fields.disabled = false;
    submit.disabled = false;
  }
  function failed(message: string) {
    stop();
    status.textContent = message;
  }
  fields.oninput = refresh;
  $('printCancel').onclick = () => dialog.close();
  dialog.onclose = () => {
    stop();
    fields.oninput = submit.onclick = dialog.onclose = $('printCancel').onclick = null;
    canvas.width = canvas.height = 1;
    if (!source) drawing.width = drawing.height = 1;
  };
  submit.onclick = () => {
    if (worker || submit.disabled) return;
    fields.disabled = submit.disabled = true;
    status.textContent = 'Preparing the vector drawing…';
    const message = 'Could not save the PDF. Try a lower drawing quality.';
    try {
      const current = (worker = new PrintWorker());
      current.onerror = () => failed(message);
      current.onmessage = ({ data }: MessageEvent<PrintResponse>) => {
        if (worker !== current || !dialog.open) return;
        if ('error' in data) return failed(data.error);
        if ('percent' in data) {
          status.textContent = 'Preparing PDF · ' + data.percent + '%';
          return;
        }
        try {
          save(data.pdf);
          dialog.close();
        } catch {
          failed(message);
        }
      };
      current.postMessage({ sketch, color, page: settings() } satisfies PrintRequest);
    } catch {
      failed(message);
    }
  };
  // Reopen with a safe fit. A crop chosen for a different drawing could
  // otherwise remove features silently when the aspect ratio changes.
  fit.value = 'contain';
  position.value = '50';
  if (!margin.checkValidity()) margin.value = '10';
  if (!source) paint(drawing, sketch, 1440, color);
  refresh();
  dialog.showModal();
}
