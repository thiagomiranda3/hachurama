import { type Recipe, type Style, validStyle, styleOf } from './settings.ts';
import { type Balance, validBalance } from './balance.ts';
import { validColor, type Color } from './colors.ts';

const format = 'hachurama-look';
export const maxLookBytes = 4096;
export type Look = { format: typeof format; version: 1; style: Style; color: Color; balance: Balance };

export function lookOf({ settings, color, balance: { line, hatch, shade } }: Recipe): Look {
  return { format, version: 1, style: styleOf(settings), color, balance: { line, hatch, shade } };
}

function validate(value: Look) {
  if (
    !value ||
    Object.keys(value).length !== 5 ||
    value.format !== format ||
    value.version !== 1 ||
    !validStyle(value.style) ||
    !validColor(value.color) ||
    !validBalance(value.balance)
  )
    throw Error('Invalid look.');
  return value;
}

export function encodeLook(state: Recipe) {
  // Keep the original v1 payload when neither optional control is used.
  const look = validate(lookOf(state));
  const { pencilSet, colorIntensity, ...legacy } = look.style;
  const style = pencilSet === 'original' && colorIntensity === 1 ? legacy : look.style;
  return JSON.stringify({ ...look, style }, null, 2) + '\n';
}

export function decodeLook(text: string): Look {
  if (text.length > maxLookBytes || new TextEncoder().encode(text).length > maxLookBytes)
    throw Error('The look is too large.');
  const look = JSON.parse(text);
  // Early v1 files predate some optional passes. Preserve the saved appearance.
  if (look?.style && typeof look.style === 'object') {
    if (!Object.hasOwn(look.style, 'lightTones')) look.style.lightTones = false;
    if (!Object.hasOwn(look.style, 'emphasis')) look.style.emphasis = 0;
    if (!Object.hasOwn(look.style, 'pencilSurface')) look.style.pencilSurface = 'off';
    if (!Object.hasOwn(look.style, 'pencilSet')) look.style.pencilSet = 'original';
    if (!Object.hasOwn(look.style, 'colorIntensity')) look.style.colorIntensity = 1;
    if (!Object.hasOwn(look.style, 'form')) look.style.form = 'off';
    if (!Object.hasOwn(look.style, 'pattern')) look.style.pattern = 0;
    if (!Object.hasOwn(look.style, 'breakers')) look.style.breakers = false;
  }
  return validate(look);
}

export function protectedPortrait({ settings }: Recipe) {
  return settings.subject === 'person' && settings.expression && settings.style !== 'continuous';
}

export function withLook(target: Recipe, look: Look): Recipe {
  const { style, color, balance } = validate(look);
  const settings = { ...target.settings, ...style };
  if (protectedPortrait(target)) {
    if (style.style === 'continuous') throw Error('Continuous lines cannot preserve expression.');
    settings.subject = 'person';
    settings.expression = true;
  }
  return { ...target, settings, color, balance: { ...balance } };
}

export function variations(current: Recipe) {
  const finer = lookOf(current);
  finer.style.style = finer.style.style === 'fine hatching' ? 'realistic' : 'fine hatching';
  const detail = lookOf(current);
  detail.style.style = 'realistic';
  detail.style.contours = true;
  detail.style.natural = true;
  detail.style.instrument = 'fineliner';
  detail.balance = { line: 124, hatch: 56, shade: 62 };
  return [lookOf(current), finer, detail];
}
