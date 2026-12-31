import { neutral, roles, type Balance } from './engine/balance.ts';
import type { Sketch } from './engine/types.ts';

// Keep the pressure mix outside the worker settings. Each change reuses the
// immutable stroke list so it never alters a later sample or the drawing seed.
export function balancePanel(changed: () => void) {
  const root = document.getElementById('balance')!;
  const info = document.getElementById('balanceInfo')!;
  const labels = { line: 'Line strength', hatch: 'Hatching', shade: 'Deep shadows' };
  const presets = [
    ['balanceLight', { line: 124, hatch: 56, shade: 62 }],
    ['balanceLines', { line: 145, hatch: 0, shade: 0 }],
    ['balanceReset', neutral],
  ] as const;
  let value = { ...neutral };
  const controls = roles.map((key) => {
    const field = document.createElement('div'),
      row = document.createElement('label'),
      track = document.createElement('input'),
      level = document.createElement('output');
    track.type = 'range';
    track.id = 'ink-' + key;
    track.min = '0';
    track.max = '180';
    track.setAttribute('aria-describedby', 'balanceInfo');
    row.className = 'row';
    row.htmlFor = track.id;
    row.append(labels[key], level);
    level.htmlFor.add(track.id);
    field.append(row, track);
    root.append(field);
    track.oninput = () => {
      value = { ...value, [key]: track.valueAsNumber };
      level.value = track.value + '%';
      changed();
    };
    return { key, level, track };
  });
  function set(mix: Balance = neutral) {
    value = { ...mix };
    for (const { key, level, track } of controls) {
      track.value = String(value[key]);
      level.value = track.value + '%';
    }
  }
  const buttons = presets.map(([id, mix]) => {
    const button = document.getElementById(id) as HTMLButtonElement;
    button.onclick = () => {
      set(mix);
      changed();
    };
    return button;
  });
  function update(art: Sketch) {
    const paused = art.protectedFace === null;
    for (const { key, track } of controls)
      track.disabled = paused || (key !== 'line' && !!art.continuous);
    for (const button of buttons)
      button.disabled = button.id !== 'balanceReset' && (paused || !!art.continuous);
    info.textContent = paused
      ? 'Line balance paused. Preserve expression could not locate a face.'
      : art.continuous
        ? 'A continuous drawing uses line strength only.'
        : art.protectedFace
          ? 'Preserve expression keeps the eyes and mouth close to the original pressure.'
          : 'Adjust ink without moving strokes. Paper highlights and hand-drawn contours stay intact.';
  }
  set();
  return { get: () => value, set, update };
}
