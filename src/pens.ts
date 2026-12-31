import { widthOf, type Scale } from './engine/scale.ts';
import type { SampleRequest } from './engine/sample.worker.ts';
import { encodePen, decodePen, maxPenBytes } from './engine/pen-file.ts';
import SampleWorker from './engine/sample.worker.ts?worker&inline';
import { merge, type Gesture } from './engine/gesture.ts';
import { features } from './engine/traces.ts';
import { reviewSheet } from './scan-dialog.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

async function readScan(file: File, correct: boolean, known?: Scale) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type))
    throw Error('Choose a JPG, PNG or WebP scan.');
  const img = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    const widthMm = known && widthOf(known, img.width);
    const limit = known ? 2600 : correct ? 2200 : 1400;
    const scale = Math.min(
      1,
      limit / Math.max(img.width, img.height),
      !correct && widthMm ? (widthMm * 45) / img.width : 1,
    );
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    if (Math.min(canvas.width, canvas.height) < 24) throw Error('Use a larger drawing.');
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (known) ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return { source: ctx.getImageData(0, 0, canvas.width, canvas.height), widthMm };
  } finally {
    img.close();
  }
}

function sample(source: ImageData, worker: Worker, widthMm?: number) {
  return new Promise<Gesture>((resolve, reject) => {
    worker.onmessage = ({ data }) => (data.error ? reject(Error(data.error)) : resolve(data.pen));
    worker.onerror = () => reject(Error('Could not read that drawing.'));
    worker.postMessage({ photo: source, widthMm } satisfies SampleRequest, [source.data.buffer]);
  });
}

export function penPanel(
  render: () => void,
  notice: (message: string) => void,
  download: (blob: Blob) => void,
) {
  let value: Gesture | undefined, session: AbortController | undefined;
  const scan = $<HTMLInputElement>('scan'),
    button = $<HTMLButtonElement>('chooseScan');
  const correctScan = $<HTMLInputElement>('correctScan');
  const scale = $<HTMLSelectElement>('scanScale'),
    density = $<HTMLInputElement>('scanDensity');
  const updateScale = () => {
    const correct = correctScan.checked;
    $<HTMLOptionElement>('dpiOption').disabled = correct;
    if (correct && scale.value === 'dpi') scale.value = 'mm';
    const dpi = scale.value === 'dpi';
    $('densityLabel').hidden = density.hidden = $('scaleHint').hidden = scale.value === 'off';
    $('densityLabel').textContent = dpi ? 'Scan dpi' : 'Width (mm)';
    density.placeholder = dpi ? '600' : '210';
    density.min = dpi ? '120' : '2';
    density.max = dpi ? '4800' : '1500';
    density.value = '';
    $('scaleHint').textContent =
      (dpi
        ? 'Use the true scanner setting on unscaled scans.'
        : correct
          ? 'Enter the width between the corrected corners, such as 210 mm for portrait A4.'
          : 'Enter the real width of the full scan or crop in millimeters.') +
      ' Choose a few isolated strokes on plain paper. Use one scale per group.';
  };
  correctScan.onchange = scale.onchange = updateScale;
  updateScale();
  const contactTools = ['stiffness', 'deposit'] as const;
  for (const key of contactTools) {
    const input = $<HTMLInputElement>(key);
    input.oninput = () => {
      if (!value?.contact) return;
      value = { ...value, contact: { ...value.contact, [key]: input.valueAsNumber } };
      $(key + 'Value').textContent = input.value + '%';
      render();
    };
  }
  const remove = $<HTMLButtonElement>('removeScan');
  const keep = $<HTMLInputElement>('keepPen'),
    amount = $<HTMLInputElement>('penAmount');
  const savePen = $<HTMLButtonElement>('savePen'),
    load = $<HTMLInputElement>('penFile');
  let loadId = 0;
  function set(pen?: Gesture, influence = 100, retain = false) {
    session?.abort();
    loadId++;
    value = pen;
    amount.value = String(influence);
    keep.checked = retain;
    $('amountValue').textContent = influence + '%';
    $('penTools').hidden = !pen;
    savePen.disabled = !pen;
    $('penInfo').textContent = pen
      ? (pen.samples ? pen.samples + ' scan' + (pen.samples === 1 ? '' : 's') + ' · ' : '') +
        'Width ' +
        pen.width.toFixed(2) +
        '× · Ink ' +
        pen.pressure.toFixed(2) +
        '×'
      : '';
    $('contactPanel').hidden = !pen?.contact;
    if (pen?.contact) {
      $('penInfo').textContent += ' · Median ' + pen.contact.widthMm[1].toFixed(3) + ' mm on paper';
      for (const key of contactTools) {
        $<HTMLInputElement>(key).value = String(pen.contact[key]);
        $(key + 'Value').textContent = pen.contact[key] + '%';
      }
    }
    $('measurements').hidden = !pen?.stats && !pen?.contact;
    const body = $('penTable').querySelector('tbody')!;
    body.replaceChildren();
    const labels = [
      'Length (px)',
      'Curvature',
      'Width (px)',
      'Ink intensity',
      'Angle (°)',
      'Crossings / 100 px',
      'Hatch regularity',
      'Local wobble (px)',
    ];
    if (pen?.stats)
      for (const [i, name] of features.entries()) {
        const row = body.insertRow();
        row.insertCell().textContent = labels[i];
        for (const n of pen.stats[name])
          row.insertCell().textContent = (name === 'angle' ? (n * 180) / Math.PI : n).toFixed(2);
      }

    if (pen?.contact)
      for (const key of ['widthMm', 'depth'] as const) {
        const row = body.insertRow();
        row.insertCell().textContent = key === 'widthMm' ? 'Width (mm)' : 'Relative darkness';
        for (const n of pen.contact[key]) row.insertCell().textContent = n.toFixed(3);
      }
    remove.disabled = !pen;
  }
  amount.oninput = () => {
    $('amountValue').textContent = amount.value + '%';
    render();
  };
  savePen.onclick = () => {
    if (value)
      download(new Blob([encodePen(value, Number(amount.value))], { type: 'application/json' }));
  };
  $('loadPen').onclick = () => load.click();
  load.onchange = async () => {
    const file = load.files?.[0];
    load.value = '';
    if (!file) return;
    const id = ++loadId;
    try {
      if (file.size > maxPenBytes) throw Error();
      const parsed = decodePen(await file.text());
      if (loadId !== id) return;
      set(parsed.gesture, parsed.amount);
      render();
    } catch {
      if (loadId === id) notice('Choose a pen JSON file created with Save pen.');
    }
  };
  button.onclick = () => scan.click();
  remove.onclick = () => {
    set();
    render();
  };
  scan.onchange = async () => {
    const files = Array.from(scan.files ?? []);
    scan.value = '';
    if (!files.length) return;
    if (files.length > 12) {
      notice('Choose at most 12 drawings at a time.');
      return;
    }
    const known: Scale | undefined =
      scale.value === 'off'
        ? undefined
        : { unit: scale.value === 'dpi' ? 'dpi' : 'mm', value: density.valueAsNumber };
    if (known && (!Number.isFinite(known.value) || !density.checkValidity())) {
      notice('Enter a valid scale before selecting the scans.');
      density.focus();
      return;
    }
    session?.abort();
    loadId++;
    const current = (session = new AbortController());
    const correct = correctScan.checked,
      pens: Gesture[] = [];
    scale.disabled = density.disabled = correctScan.disabled = button.disabled = true;
    try {
      for (const [index, file] of files.entries()) {
        button.textContent = 'Measuring ' + (index + 1) + ' of ' + files.length + '…';
        const { source, widthMm } = await readScan(file, correct, known);
        if (current.signal.aborted) return;
        const worker = new SampleWorker();
        try {
          const pen = correct
            ? await reviewSheet(source, index, files.length, worker, current.signal, widthMm)
            : await sample(source, worker, widthMm);
          if (!pen || current.signal.aborted) return;
          pens.push(pen);
        } finally {
          worker.terminate();
        }
      }
      set(merge(pens));
      render();
    } catch (error) {
      if (!current.signal.aborted)
        notice(error instanceof Error ? error.message : 'Could not read that drawing.');
    } finally {
      if (session === current) {
        session = undefined;
        scale.disabled = density.disabled = correctScan.disabled = button.disabled = false;
        button.textContent = 'Choose drawings';
      }
    }
  };
  return {
    set,
    newPhoto() {
      if (value && keep.checked) set(value, Number(amount.value), true);
      else set();
    },
    get keep() {
      return keep.checked;
    },
    get amount() {
      return Number(amount.value);
    },
    get value() {
      return value;
    },
  };
}
