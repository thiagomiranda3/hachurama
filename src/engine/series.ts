import { Archive } from './archive.ts';
import { neutral } from './balance.ts';
import { decodeRecipe, defaults, styleOf, type Recipe } from './settings.ts';
import { profileVersion } from './profiles.ts';
import type { Options } from './types.ts';

export const maxPhotos = 12;
export const seriesSizes = [1200, 2400, 4800] as const;
export type SeriesSize = (typeof seriesSizes)[number];
export type SeriesChoices = {
  frame: 'auto' | 'full' | 'center';
  subject: Options['subject'];
  quality: Options['quality'];
  includePen: boolean;
  expression: boolean;
};
export function studioStart(): Recipe {
  return {
    settings: { ...defaults, backgroundHints: [] },
    color: 'blue',
    balance: { ...neutral },
    edits: [],
    penAmount: 100,
    hidden: [],
  };
}

// Do not copy photo-specific coordinates or manually traced features into
// the next image. The ordinary recipe decoder also validates this profile.
export function seriesState(base: Recipe, choices: SeriesChoices) {
  const state = studioStart();
  state.settings = {
    ...state.settings,
    ...styleOf(base.settings),
    quality: choices.quality,
    subject: choices.subject,
    expression:
      choices.subject === 'person' && base.settings.style !== 'continuous' && choices.expression,
    autoFrame: choices.frame === 'auto',
    scene: choices.frame === 'full',
  };
  state.balance = { line: base.balance.line, hatch: base.balance.hatch, shade: base.balance.shade };
  state.color = base.color;
  state.hidden = base.hidden;
  if (choices.includePen && base.gesture) {
    state.gesture = base.gesture;
    state.penAmount = base.penAmount;
  }
  return decodeRecipe(seriesSettings(state));
}

export function seriesSettings(state: Recipe) {
  return (
    JSON.stringify(
      {
        version: 3,
        settings: { ...state.settings, color: state.color, profileVersion },
        balance: state.balance,
        hidden: state.hidden,
        gesture: state.gesture,
        penAmount: state.gesture ? state.penAmount : undefined,
      },
      null,
      2,
    ) + '\n'
  );
}

export type Result = {
  png: Blob;
  thumb: Blob;
  count: number;
  width: number;
  height: number;
  protected?: boolean;
};
export type Entry<T> = {
  item?: T;
  status: 'waiting' | 'drawing' | 'done' | 'failed';
  message: string;
  output?: Result;
};
type Task<T> = (item: T, signal: AbortSignal, progress: (stage: string) => void) => Promise<Result>;

export const order = (index: number) => String(index + 1).padStart(2, '0');

export class Series<T> {
  readonly entries: Entry<T>[];
  private running?: AbortController;
  constructor(input: readonly T[]) {
    if (input.length < 1 || input.length > maxPhotos)
      throw Error('Choose 1 to ' + maxPhotos + ' photos at a time.');
    this.entries = input.map((item) => ({ item, status: 'waiting', message: 'Waiting' }));
  }
  get busy() {
    return !!this.running;
  }
  get ready() {
    return this.entries.filter((e) => e.status === 'done').length;
  }
  get pending() {
    return this.entries.filter((e) => e.status === 'waiting').length;
  }
  get failures() {
    return this.entries.filter((e) => e.status === 'failed').length;
  }
  stop() {
    this.running?.abort();
  }
  async run(process: Task<T>, notify: (index: number) => void) {
    if (this.running) throw Error('A series is already running.');
    const run = (this.running = new AbortController());
    try {
      for (const [index, entry] of this.entries.entries()) {
        if (run.signal.aborted) break;
        if (entry.status !== 'waiting' || entry.item === undefined) continue;
        entry.status = 'drawing';
        const tick = (message: string) => {
          if (!run.signal.aborted && entry.status === 'drawing') {
            entry.message = message;
            notify(index);
          }
        };
        tick('Reading photo');
        try {
          run.signal.throwIfAborted();
          const result = await process(entry.item, run.signal, tick);
          run.signal.throwIfAborted();
          entry.output = result;
          entry.status = 'done';
          entry.message = result.width + ' × ' + result.height + ' px';
          entry.item = undefined;
        } catch (error) {
          if (run.signal.aborted) {
            entry.status = 'waiting';
            entry.message = 'Paused';
          } else {
            entry.status = 'failed';
            entry.message =
              error instanceof Error && error.name === 'Error'
                ? error.message
                : 'Could not process this photo.';
            entry.item = undefined;
          }
        }
        notify(index);
      }
    } finally {
      this.running = undefined;
    }
  }
  async zip(signal: AbortSignal, settings?: Recipe) {
    if (this.busy || !this.ready) throw Error('Finish at least one drawing first.');
    const result = new Archive();
    for (const [index, { output }] of this.entries.entries()) {
      signal.throwIfAborted();
      if (output) await result.add(order(index) + '.png', output.png);
    }
    if (settings) await result.add('Settings.json', seriesSettings(settings));
    signal.throwIfAborted();
    return result.build();
  }
}
