import { edit, visibleLayers, type Mark } from './engine/edits.ts';
import { terrainFor, type Source } from './engine/guide-field.ts';
import { paint, type Color } from './engine/render.ts';
import type { Sketch } from './engine/types.ts';

export type EditorFrame = { base: Sketch; source: Source; hidden: string[]; color: Color };
export const staged = (tool: string) => ['guide', 'protect', 'release'].includes(tool);

export function guidePreview(
  canvas: HTMLCanvasElement,
  frame: () => EditorFrame | undefined,
  commit: (mark: Mark) => void,
) {
  const overlay = document.querySelector<HTMLCanvasElement>('#guideOverlay')!;
  // Use the same Canvas rasterization path as the printable drawing.
  // Mixing GPU and CPU antialiasing can change even untouched pixels.
  const ctx = overlay.getContext('2d', { willReadFrequently: true })!;
  const panel = document.querySelector<HTMLElement>('#guideProposal')!;
  const status = document.querySelector<HTMLElement>('#guideStatus')!;
  const apply = document.querySelector<HTMLButtonElement>('#guideApply')!;
  const discard = document.querySelector<HTMLButtonElement>('#guideDiscard')!;
  const toggle = document.querySelector<HTMLButtonElement>('#guideToggle')!;

  let current: Mark | undefined;
  function clear() {
    current = undefined;
    overlay.hidden = panel.hidden = true;
    overlay.width = overlay.height = 1;
    toggle.onclick = null;
    status.textContent = '';
  }
  function surface() {
    overlay.width = canvas.width;
    overlay.height = canvas.height;
    overlay.hidden = false;
  }
  function track(points: number[][], radius: number) {
    if (points.length === 1) surface();
    if (overlay.hidden) return;
    const w = overlay.width,
      h = overlay.height;
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = '#c65111';
    ctx.lineWidth = Math.max(w, h) * 0.0036;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x * w, y * h);
    ctx.stroke();
    const [x, y] = points[points.length - 1];
    ctx.beginPath();
    ctx.arc(x * w, y * h, Math.max(w, h) * radius, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(238,103,30,.08)';
    ctx.fill();
    ctx.setLineDash([10, 9]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function show(marks: Mark[], mark?: Mark) {
    clear();
    const state = frame();
    if (!state) return;
    const { base, source, hidden, color } = state;
    current = mark;
    const weights = new Float32Array(base.count + marks.length);
    const candidate = edit(base, mark ? [...marks, mark] : marks, true, {
      source,
      changed: mark
        ? (index, w) => {
            weights[index] = w;
          }
        : undefined,
      protected: mark ? undefined : (mask) => weights.set(mask),
    });
    let count = 0,
      other = 0;
    const p = candidate.points;
    let n = 0;
    for (const layer of candidate.layers) {
      const skip = hidden.includes(layer.name);
      for (; n < layer.end; n++) {
        if (!weights[n]) continue;
        if (skip || !p[n * 11 + 9]) {
          weights[n] = 0;
          other++;
        } else count++;
      }
    }
    const guide = mark?.tool === 'guide',
      release = mark?.tool === 'release';
    const verb = guide ? 'to turn' : release ? 'to unlock' : mark ? 'to protect' : 'protected';
    const none = guide
      ? base.protectedFace === null
        ? 'Preserve expression paused this gesture.'
        : base.continuous
          ? 'Choose a style with shading to use Guide direction.'
          : 'No open shading. Start away from an edge or enlarge the brush.'
      : release || !mark
        ? 'No protected strokes in view.'
        : 'No new strokes to protect.';
    status.textContent =
      (count
        ? count.toLocaleString('en') + ' visible ' + (count === 1 ? 'stroke ' : 'strokes ') + verb + '.'
        : none) + (other ? ' Also includes ' + other.toLocaleString('en') + ' hidden strokes.' : '');
    panel.hidden = false;
    apply.hidden = !mark;
    apply.disabled = !count;
    toggle.hidden = !guide || !count;
    discard.textContent = mark ? 'Discard' : 'Close';

    function highlight() {
      surface();
      ctx.setTransform(overlay.width / candidate.w, 0, 0, overlay.height / candidate.h, 0, 0);
      ctx.translate(candidate.margin, candidate.margin);
      ctx.strokeStyle = release ? '#ca1662' : guide ? '#d44a00' : '#007e70';
      ctx.lineCap = 'round';
      for (let k = 0; k < candidate.count; k++) {
        if (!weights[k]) continue;
        const j = k * 11;
        ctx.beginPath();
        ctx.moveTo(p[j], p[j + 1]);
        ctx.bezierCurveTo(p[j + 2], p[j + 3], p[j + 4], p[j + 5], p[j + 6], p[j + 7]);
        ctx.lineWidth = Math.max(p[j + 8] * 1.5, candidate.w * 0.0011);
        ctx.globalAlpha = 0.28 + 0.69 * weights[k];
        ctx.stroke();
      }
      ctx.resetTransform();
      ctx.globalAlpha = 1;
      toggle.textContent = 'Show result';
    }
    if (count) {
      highlight();
      let showing = false;
      toggle.onclick = () => {
        showing = !showing;
        if (showing) {
          paint(overlay, visibleLayers(candidate, hidden), 1850, color);
          toggle.textContent = 'Highlight strokes';
        } else highlight();
      };
    }
  }
  function limits() {
    clear();
    const state = frame();
    if (!state) return;
    const { base, source } = state;
    const { cost, w, h } = terrainFor(source, base);
    const temp = document.createElement('canvas');
    temp.width = w;
    temp.height = h;
    const pen = temp.getContext('2d')!;
    const map = pen.createImageData(w, h);
    for (let i = 0; i < cost.length; i++)
      if (cost[i] === 255) {
        map.data[4 * i] = 220;
        map.data[4 * i + 1] = 36;
        map.data[4 * i + 2] = 65;
        map.data[4 * i + 3] = 138;
      }
    pen.putImageData(map, 0, 0);
    surface();
    ctx.imageSmoothingEnabled = false;
    ctx.setTransform(overlay.width / base.w, 0, 0, overlay.height / base.h, 0, 0);
    const m = base.margin;
    ctx.drawImage(temp, m, m, base.w - 2 * m, base.h - 2 * m);
    ctx.resetTransform();
    panel.hidden = false;
    toggle.hidden = apply.hidden = true;
    discard.textContent = 'Close';
    status.textContent = 'Red marks stop a guide. Start your drag on open shading.';
  }
  apply.onclick = () => {
    if (!apply.disabled && current) {
      const next = current;
      clear();
      commit(next);
    }
  };
  discard.onclick = clear;
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !panel.hidden && !document.querySelector('dialog[open]')) clear();
  });
  return { show, track, clear, limits, pending: () => current };
}
