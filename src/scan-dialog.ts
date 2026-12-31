import { creaseFor, fullPage, type Fold, type Point } from './engine/sheet.ts';
import { clamp } from './engine/focus.ts';
import type { Gesture } from './engine/gesture.ts';
import type { ScanResult } from './engine/scan.ts';
import type { SheetRequest } from './engine/sample.worker.ts';

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const pointNames = [
  'Top left',
  'Top right',
  'Bottom right',
  'Bottom left',
  'First fold end',
  'Second fold end',
];

// One worker owns the original until the dialog closes. Only measurement
// summaries cross into the studio. A late proof can never confirm a new crop.
export function reviewSheet(
  source: ImageData,
  index: number,
  total: number,
  sampler: Worker,
  signal: AbortSignal,
  widthMm?: number,
) {
  return new Promise<Gesture | undefined>((resolve, reject) => {
    const dialog = el<HTMLDialogElement>('pageDialog');
    const photo = el<HTMLCanvasElement>('scanPhoto'),
      proof = el<HTMLCanvasElement>('scanProof');
    const ctx = photo.getContext('2d')!;
    const fold = el<HTMLSelectElement>('pageFold'),
      ratio = el<HTMLSelectElement>('pageRatio');
    const slider = el<HTMLInputElement>('creaseRatio'),
      confirm = el<HTMLButtonElement>('acceptSheet');
    const status = el('pageStatus'),
      handles = el('cornerHandles');
    const controls = new AbortController();
    const options = { signal: controls.signal };
    let sheet = fullPage(),
      version = 0,
      timer: number | undefined,
      first = true,
      computing = false,
      queued = false;
    let measured: Gesture | undefined, accepted: Gesture | undefined;
    el('pageNumber').textContent = 'Page ' + (index + 1) + ' of ' + total;
    photo.width = source.width;
    photo.height = source.height;
    fold.value = 'flat';
    ratio.value = '0';
    slider.value = '50';
    confirm.textContent = index + 1 === total ? 'Use page' : 'Next page';
    handles.replaceChildren();
    const lens = el<HTMLCanvasElement>('pageLens');
    const raw = document.createElement('canvas');
    raw.width = source.width;
    raw.height = source.height;
    raw.getContext('2d')!.putImageData(source, 0, 0);
    let lensTimer: number | undefined;
    function hideLens() {
      clearTimeout(lensTimer);
      lens.hidden = true;
    }
    function enlarge(i: number) {
      const [x, y] = pin(i);
      const c = lens.getContext('2d')!,
        side = (source.width * 32) / Math.max(100, photo.clientWidth);
      lens.style.left = x > 0.5 ? '0' : 'auto';
      lens.style.right = x > 0.5 ? 'auto' : '0';
      lens.style.top = y > 0.5 ? '0' : 'auto';
      lens.style.bottom = y > 0.5 ? 'auto' : '0';
      c.fillStyle = '#fff';
      c.fillRect(0, 0, 224, 224);
      c.drawImage(
        raw,
        source.width * x - side / 2,
        source.height * y - side / 2,
        side,
        side,
        0,
        0,
        224,
        224,
      );
      c.beginPath();
      c.moveTo(112, 8);
      c.lineTo(112, 95);
      c.moveTo(112, 129);
      c.lineTo(112, 216);
      c.moveTo(8, 112);
      c.lineTo(95, 112);
      c.moveTo(129, 112);
      c.lineTo(216, 112);
      c.strokeStyle = '#fffd';
      c.lineWidth = 7;
      c.stroke();
      c.strokeStyle = i < 4 ? '#102da3' : '#ac3e11';
      c.lineWidth = 3;
      c.stroke();
      lens.hidden = false;
      clearTimeout(lensTimer);
    }
    const pins = pointNames.map((name, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = String(i + 1);
      button.setAttribute('aria-label', name + ' handle');
      button.addEventListener(
        'pointerdown',
        (event) => {
          event.preventDefault();
          button.focus({ preventScroll: true });
          button.setPointerCapture(event.pointerId);
          enlarge(i);
        },
        options,
      );
      button.addEventListener('lostpointercapture', hideLens, options);
      button.addEventListener(
        'pointermove',
        (event) => {
          if (!button.hasPointerCapture(event.pointerId)) return;
          const rect = photo.getBoundingClientRect();
          move(i, (event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height);
          enlarge(i);
        },
        options,
      );
      button.addEventListener(
        'keydown',
        (event) => {
          if (!event.key.startsWith('Arrow')) return;
          event.preventDefault();
          const [x, y] = pin(i),
            step = event.shiftKey ? 10 : 1;
          move(
            i,
            x +
              ((Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft')) * step) /
                photo.width,
            y +
              ((Number(event.key === 'ArrowDown') - Number(event.key === 'ArrowUp')) * step) /
                photo.height,
          );
          enlarge(i);
          lensTimer = window.setTimeout(hideLens, 1000);
        },
        options,
      );
      handles.append(button);
      return button;
    });
    function pin(i: number): Point {
      return i < 4 ? sheet.corners[i] : sheet.crease[i - 4];
    }
    function move(i: number, x: number, y: number) {
      const point = pin(i);
      point[0] = clamp(x);
      point[1] = clamp(y);
      refresh();
    }
    function outline() {
      ctx.putImageData(source, 0, 0);
      const w = photo.width,
        h = photo.height;
      const order =
        sheet.fold === 'vertical'
          ? [0, 4, 1, 2, 5, 3]
          : sheet.fold === 'horizontal'
            ? [0, 1, 5, 2, 3, 4]
            : [0, 1, 2, 3];
      ctx.beginPath();
      for (const i of order) {
        const [x, y] = pin(i);
        ctx.lineTo(w * x, h * y);
      }
      ctx.closePath();
      ctx.lineWidth = Math.max(1, Math.max(w, h) / 210);
      ctx.strokeStyle = '#264ccb';
      ctx.stroke();
      ctx.rect(0, 0, w, h);
      ctx.fillStyle = '#0c173b85';
      ctx.fill('evenodd');
      if (sheet.fold !== 'flat') {
        ctx.beginPath();
        for (const [x, y] of sheet.crease) ctx.lineTo(w * x, h * y);
        ctx.setLineDash([ctx.lineWidth * 3, ctx.lineWidth * 2]);
        ctx.strokeStyle = '#dd6b19';
        ctx.stroke();
        ctx.setLineDash([]);
      }
      for (const [i, button] of pins.entries()) {
        const [x, y] = pin(i);
        button.hidden = i >= 4 && sheet.fold === 'flat';
        button.style.left = x * 100 + '%';
        button.style.top = y * 100 + '%';
        button.title =
          pointNames[i] + ' · ' + (x * 100).toFixed(1) + '%, ' + (y * 100).toFixed(1) + '%';
      }
      el('foldRatio').hidden = el('foldHelp').hidden = sheet.fold === 'flat';
      el('creaseValue').textContent = slider.value + '%';
    }
    function submit() {
      if (computing) {
        queued = true;
        return;
      }
      computing = true;
      const request: SheetRequest = { sheet, id: version, source: first ? source : undefined, widthMm };
      first = false;
      sampler.postMessage(request);
    }
    function refresh() {
      outline();
      version++;
      clearTimeout(timer);
      queued = false;
      confirm.disabled = true;
      measured = undefined;
      status.classList.remove('error');
      status.textContent = 'Correcting page…';
      proof.style.opacity = '.45';
      timer = window.setTimeout(submit, 135);
    }
    sampler.onmessage = ({ data }: MessageEvent<Partial<ScanResult> & { id: number }>) => {
      computing = false;
      if (data.id !== version) {
        if (queued) {
          queued = false;
          submit();
        }
        return;
      }
      if (data.proof && data.w && data.h) {
        proof.width = data.w;
        proof.height = data.h;
        const context = proof.getContext('2d')!,
          picture = context.createImageData(data.w, data.h);
        for (let i = 0; i < data.proof.length; i++) {
          const v = data.proof[i];
          picture.data[4 * i] = picture.data[4 * i + 1] = picture.data[4 * i + 2] = v;
          picture.data[4 * i + 3] = 255;
        }
        context.putImageData(picture, 0, 0);
      } else proof.width = proof.height = 1;
      proof.style.opacity = '1';
      measured = data.pen;
      confirm.disabled = !measured;
      status.classList.toggle('error', !!data.error);
      status.textContent =
        data.error ??
        data.caution ??
        (measured?.contact
          ? 'Median width ' +
            measured.contact.widthMm[1].toFixed(3) +
            ' mm · Check the page width and corners.'
          : data.w + ' × ' + data.h + ' px · Check faint lines and shadows.');
    };
    sampler.onerror = () => {
      reject(Error('Could not correct this page.'));
      dialog.close();
    };
    function showProof(active: boolean) {
      el('pagePreview').classList.toggle('proof', active);
      el('showSheet').setAttribute('aria-pressed', String(!active));
      el('showProof').setAttribute('aria-pressed', String(active));
    }
    el('showProof').addEventListener('click', () => showProof(true), options);
    el('showSheet').addEventListener('click', () => showProof(false), options);
    fold.addEventListener(
      'change',
      () => {
        sheet.fold = fold.value as Fold;
        sheet.crease = creaseFor(sheet.corners, sheet.fold, sheet.fraction);
        showProof(false);
        refresh();
      },
      options,
    );
    ratio.addEventListener(
      'change',
      () => {
        sheet.aspect = Number(ratio.value);
        refresh();
      },
      options,
    );
    slider.addEventListener(
      'input',
      () => {
        sheet.fraction = Number(slider.value) / 100;
        refresh();
      },
      options,
    );
    el('pageReset').addEventListener(
      'click',
      () => {
        sheet = fullPage();
        fold.value = 'flat';
        ratio.value = '0';
        slider.value = '50';
        showProof(false);
        refresh();
      },
      options,
    );
    confirm.addEventListener(
      'click',
      () => {
        if (measured) {
          accepted = measured;
          dialog.close();
        }
      },
      options,
    );
    signal.addEventListener('abort', () => dialog.close(), options);
    dialog.addEventListener(
      'close',
      () => {
        hideLens();
        controls.abort();
        clearTimeout(timer);
        handles.replaceChildren();
        raw.width = raw.height = photo.width = photo.height = proof.width = proof.height = 1;
        sampler.terminate();
        resolve(accepted);
      },
      { once: true },
    );
    showProof(false);
    dialog.showModal();
    dialog.scrollTop = 0;
    refresh();
  });
}
