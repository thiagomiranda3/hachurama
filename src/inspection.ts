import { paint, type Color } from './engine/render.ts';
import type { Sketch, Request } from './engine/types.ts';
import {
  drawingArea,
  fit,
  magnify,
  photoArea,
  sharedArea,
  viewport,
  type Frame,
  type Rect,
} from './registration.ts';

type Source = Pick<Request, 'pixels' | 'w' | 'h'>;
type Drawing<T> = { sketch: Sketch; color: Color; summary: string; state: T };
type Print<T> = Omit<Drawing<T>, 'sketch' | 'color'> & { canvas: HTMLCanvasElement; frame: Frame };
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const button = (id: string) => $<HTMLButtonElement>(id);
const side = 2200;
const release = (canvas?: HTMLCanvasElement) => {
  if (canvas) canvas.width = canvas.height = 1;
};

// Render from the completed stroke list even if playback is paused part way.
// A pin owns one bounded raster and a recipe, never the worker's stroke buffer.
function snapshot<T>({ sketch, color, summary, state }: Drawing<T>): Print<T> {
  const canvas = document.createElement('canvas');
  paint(canvas, sketch, side, color);
  const { w, h, margin, box } = sketch;
  return { canvas, frame: { w, h, margin, box: [...box] }, summary, state: structuredClone(state) };
}

export function inspection<T>(
  read: () => Drawing<T> | undefined,
  source: () => Source | null,
  restore: (value: T) => void,
  notice: (message: string) => void,
) {
  const dialog = $<HTMLDialogElement>('proofDialog'),
    stage = $('proofStage'),
    canvas = $<HTMLCanvasElement>('proofCanvas');
  const slider = $('divider'),
    pin = button('pinDrawing'),
    inspect = button('inspect'),
    restorePin = button('restoreDrawing');
  const usePhoto = button('usePhoto'),
    usePin = button('usePin'),
    plus = button('proofMore'),
    minus = button('proofLess');
  let saved: Print<T> | undefined, current: Print<T> | undefined, photo: HTMLCanvasElement | undefined;
  let pinned = false,
    position = 50,
    view = fit(),
    dest: Rect = [0, 0, 1, 1],
    left: Rect = [0, 0, 1, 1],
    right: Rect = [0, 0, 1, 1];
  let frame = 0;

  function clear() {
    release(saved?.canvas);
    saved = undefined;
    $('pinnedSummary').textContent = '';
    $('pinnedProof').hidden = true;
    pin.hidden = false;
  }
  function ready(value: boolean) {
    inspect.disabled = pin.disabled = restorePin.disabled = !value;
  }
  pin.onclick = () => {
    const drawing = read();
    if (!drawing || saved) return;
    try {
      saved = snapshot(drawing);
      pin.hidden = true;
      $('pinnedSummary').textContent = 'Pinned · ' + saved.summary;
      $('pinnedProof').hidden = false;
    } catch {
      notice('Could not keep this drawing. Try a smaller photo.');
    }
  };
  button('removeDrawing').onclick = clear;
  restorePin.onclick = () => {
    if (saved) restore(structuredClone(saved.state));
  };
  function present() {
    frame = 0;
    if (!dialog.open || !current || !photo) return;
    const width = stage.clientWidth,
      height = stage.clientHeight;
    if (!width || !height) return;
    const density = Math.min(2, window.devicePixelRatio || 1, 4096 / Math.max(width, height));
    const w = Math.round(density * width),
      h = Math.round(density * height);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext('2d')!;
    ({ dest, view } = viewport(right[2] / right[3], width, height, view));
    const cut = (width * position) / 100;
    ctx.setTransform(w / width, 0, 0, h / height, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(current.canvas, ...right, ...dest);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, cut, height);
    ctx.clip();
    ctx.drawImage(pinned && saved ? saved.canvas : photo, ...left, ...dest);
    ctx.restore();
    slider.style.left = position + '%';
    slider.setAttribute('aria-valuenow', String(position));
    slider.setAttribute(
      'aria-valuetext',
      position +
        '% ' +
        (pinned ? 'pinned' : 'photo') +
        ', ' +
        Number((100 - position).toFixed(1)) +
        '% current',
    );
    $('proofScale').textContent = Number(view.zoom.toFixed(2)) + '×';
    plus.disabled = view.zoom >= 12;
    minus.disabled = view.zoom <= 1;
    stage.classList.toggle('magnified', view.zoom > 1);
  }
  function redraw() {
    if (!frame && dialog.open) frame = requestAnimationFrame(present);
  }
  function select(comparePin: boolean) {
    if (!current || !photo) return;
    const box = current.frame.box;
    const overlap = saved ? sharedArea(box, saved.frame.box) : null;
    const cropped = saved && saved.frame.box.some((v, i) => v !== box[i]);
    usePin.hidden = !saved;
    usePin.disabled = !overlap;
    pinned = Boolean(comparePin && overlap);
    const area = pinned && overlap ? overlap : sharedArea(box, box)!;
    right = drawingArea(current.frame, side, area);
    left =
      pinned && saved
        ? drawingArea(saved.frame, side, area)
        : photoArea(photo.width, photo.height, area);
    $('proofCrop').textContent =
      saved && !overlap ? 'No overlap' : pinned && cropped ? 'Shared crop' : '';
    usePhoto.setAttribute('aria-pressed', String(!pinned));
    usePin.setAttribute('aria-pressed', String(pinned));
    if (cropped) view = fit();
    redraw();
  }
  function dispose() {
    cancelAnimationFrame(frame);
    frame = 0;
    pointers.clear();
    release(canvas);
    release(current?.canvas);
    release(photo);
    current = undefined;
    photo = undefined;
  }
  inspect.onclick = () => {
    const drawing = read(),
      input = source();
    if (!drawing || !input || dialog.open) return;
    try {
      current = snapshot(drawing);
      photo = document.createElement('canvas');
      photo.width = input.w;
      photo.height = input.h;
      const ctx = photo.getContext('2d')!;
      const data = ctx.createImageData(input.w, input.h);
      data.data.set(input.pixels);
      ctx.putImageData(data, 0, 0);
      position = 50;
      view = fit();
      select(!!saved);
      dialog.showModal();
      slider.focus({ preventScroll: true });
      present();
    } catch {
      if (dialog.open) dialog.close();
      dispose();
      notice('Could not open the comparison. Try a smaller photo.');
    }
  };
  dialog.addEventListener('close', dispose);
  usePhoto.onclick = () => select(false);
  usePin.onclick = () => select(true);
  function zoom(ratio: number, x = 0, y = 0) {
    view = magnify(view, dest, ratio, x, y);
    redraw();
  }
  function pan(dx: number, dy: number) {
    view.x -= dx / dest[2];
    view.y -= dy / dest[3];
    redraw();
  }
  plus.onclick = () => zoom(1.6);
  minus.onclick = () => zoom(1 / 1.6);
  button('proofFit').onclick = () => {
    view = fit();
    redraw();
  };
  function slide(value: number) {
    position = Math.min(100, Math.max(0, Math.round(value * 10) / 10));
    redraw();
  }
  slider.onkeydown = (e) => {
    const dx = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft');
    const dy = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp');
    if (e.shiftKey && (dx || dy)) pan(-dx * 42, -dy * 42);
    else if (dx || dy) slide(position + dx - dy);
    else if (e.key === 'Home') slide(0);
    else if (e.key === 'End') slide(100);
    else if (e.key === 'PageUp') slide(position + 10);
    else if (e.key === 'PageDown') slide(position - 10);
    else if (e.key === '+' || e.key === '=') zoom(1.6);
    else if (e.key === '-') zoom(1 / 1.6);
    else return;
    e.preventDefault();
  };
  type Point = { x: number; y: number };
  const pointers = new Map<number, Point>();
  let splitting = false,
    initialPosition = 50;
  const toPoint = (e: MouseEvent) => {
    const r = stage.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const distance = ([a, b]: Point[]) => Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
  stage.onpointerdown = (e) => {
    if (e.button !== 0 || pointers.size >= 2) return;
    e.preventDefault();
    stage.setPointerCapture(e.pointerId);
    slider.focus({ preventScroll: true });
    const p = toPoint(e);
    if (!pointers.size) initialPosition = position;
    else if (splitting) slide(initialPosition);
    pointers.set(e.pointerId, p);
    splitting = pointers.size === 1 && (view.zoom === 1 || slider.contains(e.target as Node));
    if (splitting) slide((100 * p.x) / stage.clientWidth);
  };
  stage.onpointermove = (e) => {
    const last = pointers.get(e.pointerId);
    if (!last) return;
    const p = toPoint(e),
      before = [...pointers.values()];
    pointers.set(e.pointerId, p);
    if (before.length === 2) {
      const [a, b] = before;
      const originalZoom = view.zoom;
      zoom(
        distance([...pointers.values()]) / distance(before),
        (a.x + b.x - stage.clientWidth) / 2,
        (a.y + b.y - stage.clientHeight) / 2,
      );
      const offset = (0.5 * originalZoom) / view.zoom;
      pan((p.x - last.x) * offset, (p.y - last.y) * offset);
    } else if (splitting) slide((100 * p.x) / stage.clientWidth);
    else pan(p.x - last.x, p.y - last.y);
  };
  stage.onpointerup =
    stage.onpointercancel =
    stage.onlostpointercapture =
      (e) => {
        pointers.delete(e.pointerId);
      };
  stage.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const p = toPoint(e);
      zoom(
        Math.exp(-Math.max(-0.5, Math.min(0.5, e.deltaY * 0.002))),
        p.x - stage.clientWidth / 2,
        p.y - stage.clientHeight / 2,
      );
    },
    { passive: false },
  );
  new ResizeObserver(redraw).observe(stage);
  return { clear, ready };
}
