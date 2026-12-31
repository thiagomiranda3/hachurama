import { pencilTones, pencilBox, type BoxChoice } from './pencil-box.ts';
import type { Nib } from './nib.ts';

// The first three entries correspond to normal, lighter and heavier ink.
// Index 3 always returns the stroke to the current paper color.
export const palettes = {
  blue: ['#121b64', '#1c338d', '#0a1047', '#ffffff'],
  black: ['#202024', '#323238', '#09090b', '#ffffff'],
  sepia: ['#532d22', '#804131', '#321a18', '#ffffff'],
};
export type Preset = keyof typeof palettes;
export type Colors = { ink: string; paper: string };
export type Color = Preset | Colors;
const presets = Object.keys(palettes) as Preset[];
const hex = (value: unknown): value is string =>
  typeof value === 'string' && /^#[a-f0-9]{6}$/.test(value);

export function validColor(value: unknown): value is Color {
  if (typeof value === 'string') return Object.hasOwn(palettes, value);
  return (
    !!value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.keys(value).length === 2 &&
    'ink' in value &&
    'paper' in value &&
    hex(value.ink) &&
    hex(value.paper)
  );
}

export function colors(color: Color): Colors {
  return typeof color === 'string' ? { ink: palettes[color][0], paper: '#ffffff' } : color;
}

export function presetFor(ink: string) {
  return presets.find((name) => palettes[name][0] === ink);
}

export function colorChoice(ink: string, paper: string): Color {
  if (!hex(ink) || !hex(paper)) throw Error('Invalid colors.');
  return (paper === '#ffffff' ? presetFor(ink) : undefined) ?? { ink, paper };
}

export function labelFor(color: Color, instrument?: string, choice?: BoxChoice) {
  if (instrument === 'colored pencil')
    return pencilBox(choice?.pencilSet).length - 1 + ' pencils on ' + colors(color).paper;
  return typeof color === 'string' ? color : color.ink + ' on ' + color.paper;
}

const channel = (c: string, k: number) => parseInt(c.slice(k, k + 2), 16);
export function paletteFor(color: Color, nib?: Nib, choice?: BoxChoice) {
  if (nib === 'colored pencil') {
    if (!validColor(color)) throw Error('Invalid colors.');
    return pencilTones(colors(color).paper, choice);
  }
  if (typeof color === 'string') return palettes[color];
  if (!validColor(color)) throw Error('Invalid colors.');
  const { ink, paper } = color;
  const preset = presetFor(ink);
  if (preset && paper === '#ffffff') return palettes[preset];
  const mix = (amount: number) =>
    '#' +
    [1, 3, 5]
      .map((i) => {
        const value = channel(ink, i);
        const next = Math.round(value + amount * (channel(paper, i) - value));
        return Math.min(255, Math.max(0, next)).toString(16).padStart(2, '0');
      })
      .join('');
  // Signed differences work on light and dark paper, including pale chalk.
  return [ink, mix(0.14), mix(-0.17), paper];
}

export function toneDifference({ ink, paper }: Colors) {
  const delta = (i: number) => channel(ink, i) - channel(paper, i);
  return 0.2126 * delta(1) + 0.7152 * delta(3) + 0.0722 * delta(5);
}
