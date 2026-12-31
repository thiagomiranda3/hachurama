import {
  type Color,
  type Preset,
  colors,
  colorChoice,
  toneDifference,
  palettes,
  presetFor,
} from './engine/colors.ts';

// Keep the pickers in sync without changing the drawing until a selection is committed.
export function colorPanel(change: (color: Color) => void) {
  const input = (id: string) => document.getElementById(id) as HTMLInputElement;
  const ink = input('customInk'),
    paper = input('paperColor');
  const sample = document.getElementById('paletteExample')!;
  const help = document.getElementById('paletteHint')!;
  const options = document.querySelectorAll<HTMLButtonElement>('#colors button');
  const stock = document.querySelectorAll<HTMLButtonElement>('[data-stock]');
  let current: Color = 'blue',
    pencil = false;
  function sync(value: Color) {
    const pair = colors(value);
    current = value;
    ink.value = pair.ink;
    paper.value = pair.paper;
    for (const button of options)
      button.setAttribute('aria-pressed', String(button.dataset.color === presetFor(pair.ink)));
    for (const button of stock)
      button.setAttribute('aria-pressed', String(button.dataset.stock === pair.paper));
    sample.style.color = pair.ink;
    sample.style.backgroundColor = pair.paper;
    for (const [picker, field] of [
      [ink, input('inkHex')],
      [paper, input('paperHex')],
    ]) {
      field.value = picker.value;
      field.removeAttribute('aria-invalid');
    }
    const difference = toneDifference(pair);
    help.textContent = pencil
      ? 'Light paper keeps the pencil colors vivid. The sheet also applies to exports.'
      : Math.abs(difference) < 58
        ? 'Low contrast. Light strokes may disappear.'
        : difference > 0
          ? 'Light ink reverses the tones. The strokes stay in place.'
          : 'Ink and paper colors also apply to exports.';
  }
  function commit(a: string, b: string) {
    const next = colorChoice(a, b);
    const pair = colors(current);
    sync(next);
    if (a !== pair.ink || b !== pair.paper) change(next);
  }
  for (const button of options)
    button.onclick = () => commit(palettes[button.dataset.color as Preset][0], paper.value);
  for (const button of stock) button.onclick = () => commit(ink.value, button.dataset.stock!);
  document.getElementById('swapInk')!.onclick = () => commit(paper.value, ink.value);
  for (const [picker, field] of [
    [ink, input('inkHex')],
    [paper, input('paperHex')],
  ]) {
    picker.oninput = () => {
      field.value = picker.value;
      sample.style.color = ink.value;
      sample.style.backgroundColor = paper.value;
    };
    picker.onchange = () => commit(ink.value, paper.value);
    field.onchange = () => {
      const hex = field.value.trim().toLowerCase().replace(/^#/, '');
      if (!/^[a-f0-9]{6}$/.test(hex)) {
        field.setAttribute('aria-invalid', 'true');
        help.textContent = 'Enter a six-digit hex color, such as #173965.';
        return;
      }
      picker.value = '#' + hex;
      commit(ink.value, paper.value);
    };
    field.onkeydown = (e) => {
      if (e.key === 'Enter') field.blur();
      if (e.key === 'Escape') sync(current);
    };
  }
  sync(current);
  return {
    sync,
    medium(colored: boolean) {
      if (colored !== pencil) {
        pencil = colored;
        sync(current);
      }
    },
  };
}
