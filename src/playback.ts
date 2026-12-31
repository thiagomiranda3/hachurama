import { tipState } from './engine/hand-time.ts';
import { paletteFor } from './engine/colors.ts';
import { timeline } from './engine/timeline.ts';
import { endProgressivePaint, paint, type Color } from './engine/render.ts';
import type { Sketch } from './engine/types.ts';
import { GIFEncoder, quantize, applyPalette } from 'gifenc';

function elapsedTime(seconds: number) {
  const ticks = Math.round(seconds * 100);
  const two = (v: number) => String(Math.floor(v)).padStart(2, '0');
  const hrs = Math.floor(ticks / 360000);
  return (
    (hrs ? hrs + ':' : '') +
    two((ticks / 6000) % 60) +
    ':' +
    two((ticks / 100) % 60) +
    '.' +
    two(ticks % 100)
  );
}
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
export function player(
  canvas: HTMLCanvasElement,
  play: HTMLButtonElement,
  slider: HTMLInputElement,
  speed: HTMLSelectElement,
  readout: HTMLElement,
) {
  let ticket = 0,
    drawn = 0,
    complete: ImageData | undefined,
    sketch: Sketch | undefined,
    palette: Color = 'blue';
  const nib = document.querySelector<HTMLElement>('#nib')!,
    tip = document.querySelector<HTMLInputElement>('#tip')!;
  const rhythm = document.querySelector<HTMLInputElement>('#rhythm')!,
    trail = document.querySelector<SVGSVGElement>('#motionTrail')!,
    path = trail.querySelector('path')!,
    slow = speed.querySelector<HTMLOptionElement>('[value=slow]')!,
    detail = document.querySelector<HTMLElement>('#handTiming')!,
    previousStroke = document.querySelector<HTMLButtonElement>('#rewindMark')!,
    nextStroke = document.querySelector<HTMLButtonElement>('#forwardMark')!,
    duration = document.querySelector<HTMLElement>('#duration')!;
  let position = 1000;
  let clock: ReturnType<typeof timeline> | undefined;
  function positionTip() {
    const sample = clock?.lift && sketch && position > 0 && drawn < sketch.count;
    nib.hidden = !tip.checked || !sketch || (!drawn && !sample) || drawn === sketch.count;
    trail.setAttribute('hidden', '');
    nib.classList.remove('lift');
    if (!sketch || !clock || (!sample && nib.hidden)) return;
    let x = sketch.points[drawn * 11 - 5],
      y = sketch.points[drawn * 11 - 4];
    const z = Math.min(canvas.clientWidth / sketch.w, canvas.clientHeight / sketch.h);
    if (sample && clock.lift) {
      const { seconds, time, lift } = clock;
      const dot = tipState(
        sketch.points,
        drawn,
        (seconds * position) / 1000 - time[drawn],
        time[drawn + 1] - time[drawn],
        lift[drawn],
      );
      x = dot.x;
      y = dot.y;
      nib.classList.toggle('lift', dot.air);
      if (dot.path && z > 0) {
        const j = drawn * 11,
          p = sketch.points;
        path.setAttribute('d', dot.path);
        path.setAttribute('stroke-width', String(p[j + 8]));
        path.setAttribute('stroke', paletteFor(palette, sketch.nib, sketch)[p[j + 10]]);
        path.setAttribute('opacity', String(p[j + 9]));
        trail.setAttribute('viewBox', [-sketch.margin, -sketch.margin, sketch.w, sketch.h].join(' '));
        trail.style.left = canvas.offsetLeft + 'px';
        trail.style.top = canvas.offsetTop + 'px';
        trail.style.width = canvas.clientWidth + 'px';
        trail.style.height = canvas.clientHeight + 'px';
        trail.removeAttribute('hidden');
      }
    }
    x += sketch.margin;
    y += sketch.margin;
    nib.style.left = canvas.offsetLeft + canvas.clientWidth / 2 + (x - sketch.w / 2) * z + 'px';
    nib.style.top = canvas.offsetTop + canvas.clientHeight / 2 + (y - sketch.h / 2) * z + 'px';
  }
  tip.onchange = positionTip;
  new ResizeObserver(positionTip).observe(canvas);
  function pause() {
    cancelAnimationFrame(ticket);
    ticket = 0;
    play.textContent = 'Play';
  }
  function seek(value: number) {
    if (!sketch || !clock) return;
    const next = clock(value / 1000);
    if (next !== drawn) {
      // A browser may round coverage differently across incremental
      // canvas flushes. Hold only the finished studio preview while
      // seeking, bounded by 1850² RGBA pixels. Exports use the paths.
      const ctx = canvas.getContext('2d')!;
      if (drawn === sketch.count && next < drawn) {
        try {
          complete = ctx.getImageData(0, 0, canvas.width, canvas.height);
        } catch {
          complete = undefined;
        }
      }
      if (next === sketch.count) {
        endProgressivePaint(canvas);
        if (complete && complete.width === canvas.width && complete.height === canvas.height)
          ctx.putImageData(complete, 0, 0);
        else paint(canvas, sketch, 1850, palette);
        complete = undefined;
      } else paint(canvas, sketch, 1850, palette, next > drawn ? drawn : 0, next);
    }
    position = value;
    slider.value = String(value);
    drawn = next;
    positionTip();
    previousStroke.disabled = drawn === 0;
    nextStroke.disabled = drawn >= sketch.count;
    duration.textContent = clock.lift
      ? elapsedTime((clock.seconds * value) / 1000) + ' / ' + elapsedTime(clock.seconds)
      : '';
    const active = clock.lift && drawn < sketch.count && position > 0;
    const pressure = active
      ? nib.classList.contains('lift')
        ? 0
        : sketch.points[drawn * 11 + 9]
      : sketch.points[drawn * 11 - 2] || 0;
    readout.textContent =
      drawn.toLocaleString('en') + ' strokes · ' + Math.round(pressure * 100) + '% pressure';
  }
  function mark(index: number) {
    if (!clock?.lift || !sketch) return;
    pause();
    if (index >= sketch.count) return seek(1000);
    const { seconds, time, lift } = clock;
    const a = time[index] + lift[index];
    seek(((a + 0.65 * (time[index + 1] - a)) * 1000) / seconds);
  }
  previousStroke.onclick = () => mark(Math.max(0, drawn - 1));
  nextStroke.onclick = () => mark(position === 0 ? 0 : drawn + 1);
  rhythm.onchange = () => {
    pause();
    detail.hidden = slow.hidden = !rhythm.checked;
    if (!rhythm.checked && speed.value === 'slow') speed.value = 'real';
    if (!sketch || !clock) return;
    // Preserve the already deposited marks when changing clocks.
    clock = timeline(sketch, rhythm.checked);
    const a = clock.time[drawn];
    seek(drawn === sketch.count ? 1000 : drawn === 0 ? 0 : ((a + 1e-9) * 1000) / clock.seconds);
  };
  slider.oninput = () => {
    pause();
    seek(Number(slider.value));
  };
  play.onclick = () => {
    if (ticket) {
      pause();
      return;
    }
    if (!sketch) return;
    if (drawn === sketch.count) seek(0);
    play.textContent = 'Pause';
    let previous = performance.now();
    const step = (now: number) => {
      position = Math.min(
        1000,
        position +
          (now - previous) *
            (speed.value === 'slow' || speed.value === 'real'
              ? (speed.value === 'slow' ? 0.1 : 1) / Math.max(clock?.seconds ?? 1, 1)
              : Number(speed.value) / 14),
      );
      previous = now;
      seek(position);
      if (position === 1000) pause();
      else ticket = requestAnimationFrame(step);
    };
    ticket = requestAnimationFrame(step);
  };
  return (art?: Sketch, color: Color = 'blue') => {
    pause();
    complete = undefined;
    endProgressivePaint(canvas);
    sketch = art;
    nib.hidden = true;
    trail.setAttribute('hidden', '');
    clock = undefined;
    rhythm.disabled = !art;
    previousStroke.disabled = nextStroke.disabled = !art;
    palette = color;
    drawn = art?.count ?? 0;
    slider.disabled = play.disabled = !art;
    if (art) {
      clock = timeline(art, rhythm.checked);
      seek(1000);
    }
  };
}

export async function record(
  art: Sketch,
  color: Color,
  format: 'gif' | 'webm',
  progress: (n: number) => void,
  rhythm = false,
) {
  const canvas = document.createElement('canvas'),
    gif = format === 'gif',
    frames = gif ? 42 : 120,
    side = gif ? 560 : 960;
  const encoder = gif ? GIFEncoder() : null;
  paint(canvas, art, side, color, 0, 0);
  const ctx = canvas.getContext('2d')!;
  const chunks: Blob[] = [];
  const stream = gif ? null : canvas.captureStream(24);
  const recorder = stream ? new MediaRecorder(stream, { mimeType: 'video/webm' }) : null;
  const done = recorder
    ? new Promise<void>((resolve, reject) => {
        recorder.ondataavailable = (e) => chunks.push(e.data);
        recorder.onstop = () => resolve();
        recorder.onerror = reject;
      })
    : null;
  const at = timeline(art, rhythm);
  let start = 0;
  try {
    recorder?.start();
    for (let i = 1; i <= frames; i++) {
      const end = at(i / frames);
      paint(canvas, art, side, color, start, end);
      start = end;
      if (encoder) {
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        const palette = quantize(data, 64);
        encoder.writeFrame(applyPalette(data, palette), canvas.width, canvas.height, {
          palette,
          delay: i === frames ? 1500 : 130,
        });
      }
      progress(Math.round((i / frames) * 100));
      await wait(gif ? 0 : 55);
    }
    if (encoder) {
      encoder.finish();
      return new Blob([encoder.bytes()], { type: 'image/gif' });
    }
    await wait(600);
    recorder!.stop();
    await done;
    return new Blob(chunks, { type: 'video/webm' });
  } finally {
    stream?.getTracks().forEach((track) => track.stop());
  }
}
