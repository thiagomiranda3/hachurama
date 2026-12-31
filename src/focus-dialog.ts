import MatteWorker from './engine/preview-worker.ts?worker&inline';
import type { Matte } from './engine/background.ts';
import type { Options, Request, BackgroundHint } from './engine/types.ts';

type Point = { cx: number; cy: number };
const coord = (x: number) => Math.max(0.02, Math.min(0.98, x));
export const validHints = (hints: unknown): hints is BackgroundHint[] =>
  Array.isArray(hints) &&
  hints.length <= 24 &&
  hints.every(
    (h) =>
      Array.isArray(h) &&
      h.length === 3 &&
      (h[2] === 1 || h[2] === -1) &&
      h.slice(0, 2).every((z) => Number.isFinite(z) && coord(z) === z),
  );

export function focusDialog(
  apply: (params: Point & { reach: number; backgroundHints?: BackgroundHint[] }) => void,
) {
  const dialog = document.querySelector<HTMLDialogElement>('#focusDialog')!;
  const element = (id: string) => dialog.querySelector<HTMLElement>('#' + id)!;
  const area = element('focusArea'),
    reach = dialog.querySelector<HTMLInputElement>('#reach')!;
  const stage = dialog.querySelector<HTMLCanvasElement>('#mattePreview')!;
  const ink = stage.getContext('2d')!;
  const modes = dialog.querySelectorAll<HTMLButtonElement>('[data-hint]');
  const undo = dialog.querySelector<HTMLButtonElement>('#undoHint')!;
  const status = element('matteStatus');
  let mode: 0 | 1 | -1 = 0;
  let center: Point, cursor: Point;
  let marks: BackgroundHint[] = [];
  let timer: number | undefined, worker: Worker | undefined;
  let preview: Pick<Request, 'pixels' | 'w' | 'h'> | undefined;
  function stop() {
    clearTimeout(timer);
    worker?.terminate();
    worker = undefined;
  }
  function update() {
    if (!preview) return;
    stop();
    status.textContent = 'Checking the boundary…';
    stage.hidden = true;
    timer = window.setTimeout(() => {
      if (!preview) return;
      const failed = () => {
        stop();
        status.textContent = 'Preview unavailable. Apply to try the drawing.';
      };
      try {
        const active = new MatteWorker();
        worker = active;
        worker.onerror = failed;
        worker.onmessage = ({
          data: m,
        }: MessageEvent<Pick<Matte, 'w' | 'h' | 'mask' | 'coverage'> | null>) => {
          if (worker !== active) return;
          stop();
          if (!m) {
            status.textContent = 'Uncertain boundary. Move focus or change reach.';
            return;
          }
          stage.width = m.w;
          stage.height = m.h;
          const frame = ink.createImageData(m.w, m.h);
          for (let i = 0; i < m.mask.length; i++) {
            const k = i * 4;
            frame.data[k] = frame.data[k + 1] = frame.data[k + 2] = 255;
            frame.data[k + 3] = 205 * (1 - m.mask[i]);
          }
          ink.putImageData(frame, 0, 0);
          stage.hidden = false;
          status.textContent =
            'Estimated subject · ' + Math.round(m.coverage * 100) + '% of photo. Pale areas will fade.';
        };
        const { w, h, pixels } = preview;
        worker.postMessage({
          w,
          h,
          pixels,
          options: { ...center, reach: +reach.value / 100, backgroundHints: marks },
        });
      } catch {
        failed();
      }
    }, 120);
  }
  function pin(redraw = true) {
    const at = (el: HTMLElement, x: number, y: number) => {
      el.style.left = x * 100 + '%';
      el.style.top = y * 100 + '%';
    };
    at(element('pin'), center.cx, center.cy);
    element('reachValue').textContent = reach.value + '%';
    const list = element('matteHints');
    list.replaceChildren();
    const symbol = (x: number, y: number, sign: number, pending = false) => {
      const tag = document.createElement('span');
      tag.textContent = sign === 1 ? '+' : '−';
      tag.className = (sign === 1 ? 'retain' : 'suppress') + (pending ? ' pending' : '');
      at(tag, x, y);
      list.append(tag);
    };
    for (const [x, y, s] of marks) symbol(x, y, s);
    if (mode) symbol(cursor.cx, cursor.cy, mode, true);
    undo.disabled = !marks.length;
    if (redraw) update();
  }
  function setMode(value: typeof mode) {
    mode = value;
    for (const btn of modes)
      btn.setAttribute('aria-pressed', String(Number(btn.dataset.hint) === mode));
    area.setAttribute(
      'aria-label',
      mode
        ? 'Move with arrows and press Enter to ' + (mode > 0 ? 'keep' : 'fade') + ' the selected area.'
        : 'Focus point. Move with the arrow keys.',
    );
    cursor = { ...center };
    pin(false);
  }
  function place() {
    if (!mode) center = { ...cursor };
    else if (marks.length < 24) marks.push([cursor.cx, cursor.cy, mode]);
    else {
      status.textContent = 'Up to 24 hints. Undo one to place another.';
      return;
    }
    pin();
  }
  undo.onclick = () => {
    marks.pop();
    pin();
  };
  for (const btn of modes)
    btn.onclick = () => {
      setMode(Number(btn.dataset.hint) as typeof mode);
      area.focus({ preventScroll: true });
    };
  reach.oninput = () => pin();
  function pick(e: PointerEvent) {
    const box = area.getBoundingClientRect();
    cursor = {
      cx: coord((e.clientX - box.left) / box.width),
      cy: coord((e.clientY - box.top) / box.height),
    };
    if (mode) pin(false);
    else place();
  }
  area.onpointerdown = (e) => {
    if (e.isPrimary) {
      area.setPointerCapture(e.pointerId);
      pick(e);
    }
  };
  area.onpointermove = (e) => {
    if (area.hasPointerCapture(e.pointerId)) pick(e);
  };
  area.onpointerup = (e) => {
    if (mode && area.hasPointerCapture(e.pointerId)) place();
  };
  area.onkeydown = (e) => {
    if (mode && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      place();
      return;
    }
    if (!e.key.startsWith('Arrow')) return;
    e.preventDefault();
    cursor.cx = coord(
      cursor.cx + 0.015 * (Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')),
    );
    cursor.cy = coord(
      cursor.cy + 0.015 * (Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp')),
    );
    if (mode) pin(false);
    else place();
  };
  element('center').onclick = () => {
    center = { cx: 0.5, cy: 0.5 };
    reach.value = '100';
    marks = [];
    setMode(0);
    pin();
  };
  element('apply').onclick = () => {
    const params = {
      ...center,
      reach: Number(reach.value) / 100,
      ...(preview ? { backgroundHints: marks.slice() } : {}),
    };
    dialog.close();
    apply(params);
  };
  dialog.addEventListener('close', () => {
    stop();
    preview = undefined;
    marks = [];
    stage.width = stage.height = 1;
    stage.hidden = true;
    element('matteHints').replaceChildren();
  });
  return (settings: Options, photo: typeof preview) => {
    preview = settings.scene ? photo : undefined;
    element('focusHeading').textContent = preview ? 'Background focus' : 'Portrait focus';
    element('focusInstructions').textContent = preview
      ? 'Tap the animal. If subjects overlap, tap Keep or Fade and mark the photo. This preview shows the full effect.'
      : 'Click on your subject. Adjust the reach to include more or less of the surrounding area.';
    element('center').textContent = preview ? 'Reset focus' : 'Center';
    element('matteTools').hidden = status.hidden = !preview;
    marks = preview ? (settings.backgroundHints?.slice() ?? []) : [];
    center = { cx: settings.cx, cy: settings.cy };
    reach.value = String(Math.round(settings.reach * 100));
    setMode(0);
    pin();
    dialog.showModal();
  };
}
