export interface Options {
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
}
export interface Sketch {
  w: number;
  h: number;
  margin: number;
  box: number[];
  isolated: boolean;
  count: number;
  points: Float32Array;
}
export interface Request {
  pixels: Uint8ClampedArray;
  w: number;
  h: number;
  options: Options;
}
export type Response = { stage: string } | { error: string } | { art: Sketch };
