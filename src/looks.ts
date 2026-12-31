import { drawingArea, sharedArea, photoArea, type Frame } from './registration.ts';
import {
  decodeLook,
  encodeLook,
  maxLookBytes,
  protectedPortrait,
  variations,
  withLook,
  type Look,
} from './engine/look.ts';
import { composeDrawing, type Recipe } from './engine/settings.ts';
import { paint } from './engine/render.ts';
import type { Request, Response } from './engine/types.ts';
import DrawingWorker from './engine/worker.ts?worker&inline';

type Source = Pick<Request, 'pixels' | 'w' | 'h'>;
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const button = (id: string) => $<HTMLButtonElement>(id);

function photoCard() {
  const card = document.createElement('button');
  const canvas = document.createElement('canvas');
  card.id = 'lookPhoto';
  card.disabled = true;
  card.innerHTML = '<span></span><strong>Photo</strong><small>Tap a detail to zoom all views</small>';
  card.querySelector('span')!.append(canvas);
  return {
    card,
    canvas,
    fill({ w, h, pixels }: Source, frame: Frame, width: number, height: number) {
      if (!card.disabled) return;
      const area = sharedArea(frame.box, frame.box);
      if (!area) return;
      const raw = document.createElement('canvas');
      raw.width = w;
      raw.height = h;
      const image = raw.getContext('2d')!.createImageData(w, h);
      image.data.set(pixels);
      raw.getContext('2d')!.putImageData(image, 0, 0);
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d')!;
      context.fillStyle = '#fff';
      context.fillRect(0, 0, width, height);
      context.imageSmoothingQuality = 'high';
      context.drawImage(
        raw,
        ...photoArea(w, h, area),
        ...drawingArea(frame, Math.max(width, height), area),
      );
      raw.width = raw.height = 1;
      card.disabled = false;
    },
  };
}

export function compareLooks(
  source: () => Source | null,
  read: () => Recipe | undefined,
  apply: (state: Recipe) => void,
  save: (blob: Blob) => void,
) {
  const dialog = $<HTMLDialogElement>('lookDialog'),
    start = button('looks'),
    input = $<HTMLInputElement>('lookFiles'),
    gallery = $('lookGallery'),
    status = $('lookStatus'),
    use = button('useLook'),
    zoom = button('lookDetail');
  let worker: Worker | undefined,
    serial = 0,
    fileRequest = 0;
  let current: Recipe | undefined,
    selected: Recipe | undefined,
    loaded: Look[] = [];
  function stop() {
    serial++;
    worker?.terminate();
    worker = undefined;
    selected = undefined;
    use.disabled = true;
    for (const canvas of gallery.querySelectorAll('canvas')) canvas.width = canvas.height = 1;
    gallery.replaceChildren();
    gallery.scrollTop = 0;
  }
  function close() {
    if (dialog.open) dialog.close();
    fileRequest++;
    current = undefined;
    stop();
  }
  function setZoom(on: boolean, x = 0.5, y = 0.5) {
    zoom.setAttribute('aria-pressed', String(on));
    zoom.textContent = on ? 'Zoom out' : 'Zoom in';
    gallery.classList.toggle('detail', on);
    const origin = (point: number) => Math.min(100, Math.max(0, (100 * (2.5 * point - 0.5)) / 1.5));
    gallery.style.setProperty('--look-center', String(origin(x)) + '% ' + origin(y) + '%');
  }
  zoom.onclick = () => setZoom(!gallery.classList.contains('detail'));
  function show() {
    if (!current || !dialog.open) return;
    stop();
    const target = current;
    const options = [...variations(target), ...loaded];
    button('forgetLooks').hidden = !loaded.length;
    $('lookGuard').hidden = !protectedPortrait(target);
    setZoom(false);
    use.textContent = 'Apply at ' + target.settings.quality + ' quality';
    status.textContent = 'Preparing drafts…';
    const cards = options.map((look, i) => {
      const card = document.createElement('button');
      card.disabled = true;
      card.setAttribute('aria-pressed', 'false');
      const label = document.createElement('strong'),
        info = document.createElement('small'),
        frame = document.createElement('span'),
        canvas = document.createElement('canvas');
      label.textContent =
        [
          'Current',
          look.style.style === 'fine hatching' ? 'Fine hatching' : 'Realistic',
          'Light lines',
        ][i] ?? 'Loaded ' + (i - 2);
      frame.append(canvas);
      card.append(frame, label, info);
      gallery.append(card);
      canvas.hidden = true;
      info.textContent = 'Waiting…';
      let state: Recipe;
      try {
        state = withLook(target, look);
      } catch {
        info.textContent = 'Unavailable with Preserve expression';
        return;
      }
      card.onclick = (event) => {
        const bounds = canvas.getBoundingClientRect();
        if (event.target === canvas && gallery.classList.contains('detail') && event.detail) {
          // A tap on a magnified drawing recenters all drafts on the same paper point.
          setZoom(
            true,
            (event.clientX - bounds.left) / bounds.width,
            (event.clientY - bounds.top) / bounds.height,
          );
        }
        for (const choice of gallery.querySelectorAll('button[aria-pressed]'))
          choice.setAttribute('aria-pressed', String(choice === card));
        selected = i === 0 ? undefined : state;
        use.disabled = !selected;
        status.textContent = i === 0 ? 'Current drawing selected.' : label.textContent + ' selected.';
      };
      return { card, state, canvas, info };
    });
    const original = photoCard();
    gallery.append(original.card);
    original.card.onclick = (event) => {
      if (event.target === original.canvas && event.detail) {
        const rect = original.canvas.getBoundingClientRect();
        setZoom(
          true,
          (event.clientX - rect.left) / rect.width,
          (event.clientY - rect.top) / rect.height,
        );
      } else setZoom(!gallery.classList.contains('detail'));
    };
    const id = serial;
    let index = 0;
    function next() {
      const photo = source();
      if (!photo || !dialog.open || id !== serial) return;
      while (index < cards.length && !cards[index]) index++;
      if (index >= cards.length) {
        worker?.terminate();
        worker = undefined;
        if (!selected && status.textContent === 'Preparing drafts…')
          status.textContent = 'Select a draft to apply its look.';
        return;
      }
      const { card, state, canvas, info } = cards[index++]!;
      info.textContent = 'Drawing…';
      const fail = () => {
        if (id !== serial) return;
        worker?.terminate();
        worker = undefined;
        info.textContent = 'Draft unavailable';
        next();
      };
      try {
        // Never ask for a full production pass just to preview a choice.
        worker ??= new DrawingWorker();
        worker.onerror = fail;
        worker.onmessage = ({ data }: MessageEvent<Response>) => {
          if (id !== serial || !dialog.open) return;
          if ('error' in data) return fail();
          if (!('art' in data)) return;
          try {
            const art = composeDrawing(data.art, state, photo);
            paint(canvas, art, 1120, state.color);
            original.fill(photo, art, canvas.width, canvas.height);
            canvas.hidden = false;
            card.disabled = false;
            info.textContent = [
              state.settings.style,
              state.settings.instrument,
              state.settings.subject,
            ].join(' · ');
          } catch {
            return fail();
          }
          next();
        };
        const { w, h, pixels } = photo;
        worker.postMessage({
          w,
          h,
          pixels,
          options: { ...state.settings, quality: 'draft' },
        } satisfies Request);
      } catch {
        fail();
      }
    }
    next();
  }
  start.onclick = () => {
    current = read();
    if (!current) return;
    dialog.showModal();
    show();
    dialog.scrollTop = 0;
  };
  dialog.addEventListener('close', () => {
    if (!dialog.open) close();
  });
  use.onclick = () => {
    if (!selected) return;
    const state = selected;
    close();
    apply(state);
  };
  button('saveLook').onclick = () => {
    if (!current) return;
    save(new Blob([encodeLook(current)], { type: 'application/json' }));
    status.textContent = 'Saved the current studio look.';
  };
  button('loadLooks').onclick = () => input.click();
  input.onchange = async () => {
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (!files.length) return;
    const id = ++fileRequest;
    try {
      if (files.length > 3 || files.some((f) => f.size > maxLookBytes)) throw Error();
      const parsed = await Promise.all(files.map(async (f) => decodeLook(await f.text())));
      if (id !== fileRequest || !dialog.open) return;
      loaded = parsed;
      show();
      gallery.querySelector('button:nth-child(4)')?.scrollIntoView({ block: 'nearest' });
    } catch {
      if (id === fileRequest)
        status.textContent =
          'Choose one to three Hachurama look files. A full settings file belongs in Load settings.';
    }
  };
  button('forgetLooks').onclick = () => {
    fileRequest++;
    loaded = [];
    show();
  };
  return {
    ready: (enabled: boolean) => {
      start.disabled = !enabled;
    },
    close,
  };
}
