import { pencilSets } from './pencil-box.ts';
import { type Balance, lineBalance, validBalance, neutral } from './balance.ts';
import { crossingAngles } from './crossing.ts';
import { edit, validMark, layerNames, visibleLayers, type Mark } from './edits.ts';
import { validGesture, type Gesture, applyGesture } from './gesture.ts';
import { validAmount } from './pen-file.ts';
import { choices, initial, profileVersion } from './profiles.ts';
import { validColor, type Color } from './colors.ts';
import type { BackgroundHint, Options, Request, Sketch } from './types.ts';

export const defaults: Required<Options> = {
  ...initial,
  natural: false,
  adaptive: false,
  surfaceLines: false,
  expression: false,
  lightTones: false,
  coast: false,
  breakers: false,
  contours: false,
  crossing: 0,
  coat: false,
  fringe: false,
  quiet: 0,
  pattern: 0,
  emphasis: 0,
  form: 'off',
  pencilSurface: 'off',
  pencilSet: 'original',
  colorIntensity: 1,
  backgroundHints: [],
  cx: 0.5,
  cy: 0.5,
  reach: 1,
  ink: 1,
  length: 1,
  detail: 1,
  scene: false,
  autoFrame: true,
  seed: 928371,
};
export const controls = Object.keys(initial) as Array<keyof typeof initial>;
export const ranges: ReadonlyArray<['ink' | 'detail' | 'length', string, number, number]> = [
  ['ink', 'Ink density', 45, 150],
  ['detail', 'Detail', 35, 185],
  ['length', 'Stroke length', 45, 165],
];

export type Recipe = {
  settings: Options;
  color: Color;
  balance: Balance;
  edits: Mark[];
  gesture?: Gesture;
  penAmount: number;
  keep?: boolean;
  hidden: string[];
};

const styleControls = ['subject', 'style', 'instrument', 'finish'] as const;
const switches = [
  'adaptive',
  'surfaceLines',
  'natural',
  'expression',
  'lightTones',
  'coast',
  'breakers',
  'contours',
  'coat',
  'fringe',
] as const;
const styleKeys = [
  ...styleControls,
  ...switches,
  'quiet',
  'pattern',
  'emphasis',
  'form',
  'pencilSurface',
  'pencilSet',
  'colorIntensity',
  'crossing',
  'ink',
  'length',
  'detail',
] as const;
export type Style = Pick<typeof defaults, (typeof styleKeys)[number]>;

const valid = (x: number, min: number, max: number) => Number.isFinite(x) && x >= min && x <= max;
const validHints = (hints: unknown): hints is BackgroundHint[] =>
  Array.isArray(hints) &&
  hints.length <= 24 &&
  hints.every(
    (h) =>
      Array.isArray(h) &&
      h.length === 3 &&
      (h[2] === 1 || h[2] === -1) &&
      h.slice(0, 2).every((z) => valid(z, 0.02, 0.98)),
  );

export function validStyle(s: Style) {
  return (
    !!s &&
    Object.keys(s).length === styleKeys.length &&
    styleControls.every((key) => choices[key].some((v) => v === s[key])) &&
    switches.every((key) => typeof s[key] === 'boolean') &&
    valid(s.quiet, 0, 1) &&
    valid(s.pattern, 0, 1) &&
    valid(s.emphasis, 0, 1) &&
    ['off', 'open', 'polished'].includes(s.pencilSurface) &&
    pencilSets.includes(s.pencilSet) &&
    valid(s.colorIntensity, 0, 1.5) &&
    ['off', 'hands', 'vessels'].includes(s.form) &&
    crossingAngles.includes(s.crossing) &&
    ranges.every(([id, , lo, hi]) => valid(s[id], lo / 100, hi / 100))
  );
}

// Project through a positive list. A new engine option never becomes portable by accident.
export function styleOf(options: Options): Style {
  return Object.fromEntries(
    styleKeys.map((k) => [k, options[k] === undefined ? defaults[k] : options[k]]),
  ) as Style;
}

export function decodeRecipe(text: string): Recipe {
  if (text.length > 65536) throw Error('Settings are too large.');
  const {
    version,
    settings: p,
    edits = [],
    balance = neutral,
    hidden = [],
    gesture,
    penAmount = 100,
  } = JSON.parse(text);
  if (
    !p ||
    ![1, 2, 3].includes(version) ||
    !validAmount(penAmount) ||
    !validBalance(balance) ||
    (gesture !== undefined && !validGesture(gesture)) ||
    (p.backgroundHints !== undefined && !validHints(p.backgroundHints)) ||
    !Array.isArray(hidden) ||
    hidden.length > layerNames.length ||
    new Set(hidden).size !== hidden.length ||
    !hidden.every((name) => layerNames.includes(name)) ||
    !Array.isArray(edits) ||
    edits.length > 100 ||
    !edits.every(validMark) ||
    (version === 3 &&
      (p.profileVersion !== profileVersion ||
        !controls.every((key) => choices[key].some((v) => v === p[key])))) ||
    (version >= 2 && typeof p.autoFrame !== 'boolean') ||
    !valid(p.cx, 0.02, 0.98) ||
    !valid(p.cy, 0.02, 0.98) ||
    !valid(p.reach, 0.55, 1.5) ||
    !validColor(p.color) ||
    typeof p.scene !== 'boolean' ||
    p.seed !== defaults.seed ||
    !ranges.every(([id]) => Number.isFinite(p[id]))
  )
    throw Error('Invalid settings.');
  const style = styleOf(version === 3 ? p : { ...p, ...initial });
  if (!validStyle(style)) throw Error('Invalid style.');
  const settings: Options = {
    ...defaults,
    ...style,
    quality: version === 3 ? p.quality : initial.quality,
    backgroundHints: p.backgroundHints ?? [],
    cx: p.cx,
    cy: p.cy,
    reach: p.reach,
    scene: p.scene,
    autoFrame: version === 1 ? false : p.autoFrame,
  };
  return {
    settings,
    color: p.color,
    gesture,
    penAmount,
    hidden,
    balance,
    edits: edits.map(({ tool, radius, amount, path }: Mark) => ({ tool, radius, amount, path })),
  };
}

export function inked(base: Sketch, state: Recipe) {
  return lineBalance(applyGesture(base, state.gesture, state.penAmount), state.balance);
}

export function composeDrawing(
  base: Sketch,
  state: Recipe,
  source?: Pick<Request, 'pixels' | 'w' | 'h'>,
) {
  return visibleLayers(edit(inked(base, state), state.edits, true, { source }), state.hidden);
}
