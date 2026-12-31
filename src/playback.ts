import { timeline } from './engine/timeline.ts';
import { endProgressivePaint, paint, type Color } from './engine/render.ts';
import type { Sketch } from './engine/types.ts';
import { GIFEncoder, quantize, applyPalette } from 'gifenc';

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
  let seconds = 0;
  function positionTip() {
    nib.hidden = !tip.checked || !sketch || !drawn || drawn === sketch.count;
    if (nib.hidden || !sketch) return;
    const x = sketch.points[drawn * 11 - 5] + sketch.margin,
      y = sketch.points[drawn * 11 - 4] + sketch.margin;
    const z = Math.min(canvas.clientWidth / sketch.w, canvas.clientHeight / sketch.h);
    nib.style.left = canvas.offsetLeft + canvas.clientWidth / 2 + (x - sketch.w / 2) * z + 'px';
    nib.style.top = canvas.offsetTop + canvas.clientHeight / 2 + (y - sketch.h / 2) * z + 'px';
  }
  tip.onchange = positionTip;
  new ResizeObserver(positionTip).observe(canvas);
  let at = (t: number) => Math.round(t * (sketch?.count ?? 0));
  function pause() {
    cancelAnimationFrame(ticket);
    ticket = 0;
    play.textContent = 'Play';
  }
  function seek(value: number) {
    if (!sketch) return;
    const next = at(value / 1000);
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
    slider.value = String(value);
    drawn = next;
    positionTip();
    readout.textContent =
      drawn.toLocaleString('en') +
      ' strokes · ' +
      Math.round((sketch.points[drawn * 11 - 2] || 0) * 100) +
      '% pressure';
  }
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
    let previous = performance.now(),
      position = Number(slider.value);
    const step = (now: number) => {
      position = Math.min(
        1000,
        position +
          (now - previous) *
            (speed.value === 'real' ? 1 / Math.max(seconds, 1) : Number(speed.value) / 14),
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
    palette = color;
    drawn = art?.count ?? 0;
    slider.disabled = play.disabled = !art;
    if (art) {
      const clock = timeline(art);
      at = clock;
      seconds = clock.seconds;
      seek(1000);
    }
  };
}

export async function record(
  art: Sketch,
  color: Color,
  format: 'gif' | 'webm',
  progress: (n: number) => void,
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
  const at = timeline(art);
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
