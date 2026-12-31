import SampleWorker from './engine/sample.worker.ts?worker&inline';
import { merge, type Gesture } from './engine/gesture.ts';
import { features } from './engine/traces.ts';
import { reviewSheet } from './scan-dialog.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

async function readScan(file: File, correct: boolean) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type))
    throw Error('Choose a JPG, PNG or WebP scan.');
  const img = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, (correct ? 2200 : 1400) / Math.max(img.width, img.height));
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    if (Math.min(canvas.width, canvas.height) < 24) throw Error('Use a larger drawing.');
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return ctx.getImageData(0, 0, canvas.width, canvas.height);
  } finally {
    img.close();
  }
}

function sample(source: ImageData, worker: Worker) {
  return new Promise<Gesture>((resolve, reject) => {
    worker.onmessage = ({ data }) => (data.error ? reject(Error(data.error)) : resolve(data.pen));
    worker.onerror = () => reject(Error('Could not read that drawing.'));
    worker.postMessage(source, [source.data.buffer]);
  });
}

export function penPanel(render: () => void, notice: (message: string) => void) {
  let value: Gesture | undefined, session: AbortController | undefined;
  const scan = $<HTMLInputElement>('scan'),
    button = $<HTMLButtonElement>('chooseScan');
  const correctScan = $<HTMLInputElement>('correctScan');
  const remove = $<HTMLButtonElement>('removeScan');
  function set(pen?: Gesture) {
    session?.abort();
    value = pen;
    $('penInfo').textContent = pen
      ? (pen.samples ? pen.samples + ' scan' + (pen.samples === 1 ? '' : 's') + ' · ' : '') +
        'Width ' +
        pen.width.toFixed(2) +
        '× · Pressure ' +
        pen.pressure.toFixed(2) +
        '×'
      : '';
    $('measurements').hidden = !pen?.stats;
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

    remove.disabled = !pen;
  }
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
    session?.abort();
    const current = (session = new AbortController());
    const correct = correctScan.checked,
      pens: Gesture[] = [];
    correctScan.disabled = button.disabled = true;
    try {
      for (const [index, file] of files.entries()) {
        button.textContent = 'Measuring ' + (index + 1) + ' of ' + files.length + '…';
        const source = await readScan(file, correct);
        if (current.signal.aborted) return;
        const worker = new SampleWorker();
        try {
          const pen = correct
            ? await reviewSheet(source, index, files.length, worker, current.signal)
            : await sample(source, worker);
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
        correctScan.disabled = button.disabled = false;
        button.textContent = 'Choose drawings';
      }
    }
  };
  return {
    set,
    get value() {
      return value;
    },
  };
}
