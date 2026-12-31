import type { BoxChoice } from './pencil-box.ts';
import type { Impression, PencilSurface } from './pencil-paper.ts';
import type { Face } from './expression.ts';
import type { Nib } from './nib.ts';
import type { ResponseWeights } from './surface-field.ts';
import type { Controls, Subject } from './profiles.ts';
export type BackgroundHint = [x: number, y: number, sign: -1 | 1];
export interface Options extends Controls, BoxChoice {
  natural?: boolean;
  pencilSurface?: 'off' | PencilSurface;
  quiet?: number;
  pattern?: number;
  emphasis?: number;
  form?: 'off' | 'hands' | 'vessels';
  fringe?: boolean;
  coast?: boolean;
  breakers?: boolean;
  crossing?: number;
  contours?: boolean;
  backgroundHints?: BackgroundHint[];
  coat?: boolean;
  adaptive?: boolean;
  surfaceLines?: boolean;
  expression?: boolean;
  lightTones?: boolean;
  cx: number;
  cy: number;
  reach: number;
  ink: number;
  length: number;
  detail: number;
  scene: boolean;
  autoFrame: boolean;
  seed: number;
}
export interface Region {
  w: number;
  h: number;
  mask: Float32Array;
  box: number[];
  bust?: boolean;
  shaped?: boolean;
  broad?: boolean;
}
export interface Sketch extends BoxChoice {
  nib?: Nib;
  impression?: Impression;
  dry?: boolean;
  // Calibrated dry pens keep the original taper as deposit changes.
  tipPressure?: Float32Array;
  continuous?: boolean;
  w: number;
  h: number;
  margin: number;
  box: number[];
  isolated: boolean;
  subject: Subject;
  foreground?: number;
  patterned?: number;
  emphasized?: number;
  formPass?: { kind: 'hands' | 'vessels'; adjusted: number; relocated: number };
  paleEdges?: boolean;
  // Signed fraction of each original stroke used to build tone.
  toneMix?: Float32Array;
  crossings?: { total: number; changed: number; before: number; after: number; turn: number };
  breakers?: number;
  seascape?: { level: number; bottom: number; air: number; waves: number };
  materialUse?: ResponseWeights;
  materialConfidence?: number;
  // Internal drawing-space geometry for selective pen application. A null
  // result means the requested protection could not be established.
  protectedFace?: Face | null;
  expressionConfidence?: number;
  iterations: number[];
  layers: { name: string; end: number }[];
  count: number;
  points: Float32Array;
}
export interface Request {
  pixels: Uint8ClampedArray;
  w: number;
  h: number;
  options: Options;
}
export type Response = { draft: Sketch } | { stage: string } | { error: string } | { art: Sketch };
