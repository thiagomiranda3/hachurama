import { sample, smooth } from './focus.ts';
import type { frameData } from './analysis.ts';
import type { Subject } from './profiles.ts';
import { texture } from './materials.ts';

export const media = [
  'skin',
  'fur',
  'metal',
  'glass',
  'wood',
  'fabric',
  'water',
  'stone',
  'leaves',
] as const;
export type Material = (typeof media)[number];
export type ResponseWeights = Record<Material, number>;
type Frame = Pick<ReturnType<typeof frameData>, 'w' | 'h' | 'box'>;
type Source = { data: Uint8ClampedArray; width: number; height: number };
const { min, max, abs, floor, hypot } = Math;
const stride = 16;
const blank = () => Object.fromEntries(media.map((name) => [name, 0])) as ResponseWeights;

// Estimate how strongly each kind of mark is supported. These are overlapping
// visual cues, not predictions of the physical composition of an object.
export function response(patch: Float32Array, r: number, g: number, b: number, subject: Subject) {
  const f = texture(patch);
  const vivid = max(r, g, b) - min(r, g, b);
  const green = smooth((g - r + 2) / 26) * smooth((g - b + 3) / 27);
  const blue = smooth((b - r + 2) / 27) * smooth((b - g + 15) / 22);
  const warm = smooth((r - g - 3) / 28) * smooth((g - b + 9) / 34);
  const neutral = 1 - smooth((vivid - 10) / 46);
  const contrast = smooth((f.deviation - 0.018) / 0.15);
  const rough = smooth((f.roughness - 0.009) / 0.062);
  const busy = smooth((f.entropy - 0.25) / 0.51) * smooth((f.lbp - 0.07) / 0.2);
  const fine = smooth((f.energy - 0.006) / 0.042);
  const signal = smooth((f.deviation - 0.004) / 0.023);
  const depth = smooth((f.mean - 0.06) / 0.22) * smooth((1 - f.mean) / 0.17);
  let a = 0,
    c = 0,
    total = 0,
    bright = 0,
    range = 0,
    peaks = 0;
  for (let y = 1; y < 8; y++)
    for (let x = 1; x < 8; x++) {
      const i = x + y * 9;
      const dx = patch[i + 1] - patch[i - 1],
        dy = patch[i + 9] - patch[i - 9];
      if ((patch[i] - patch[i - 9]) * (patch[i] - patch[i + 9]) > 0.00004) peaks++;
      a += dy * dy - dx * dx;
      c -= 2 * dx * dy;
      total += dx * dx + dy * dy;
      bright = max(bright, f.mean - patch[i]);
      range = max(range, abs(dx), abs(dy));
    }
  const undulations = smooth((peaks - 1) / 10);
  const orientation = hypot(a, c) / (total + 0.0001);
  const horizontal = smooth((a / (total + 0.0001) - 0.08) / 0.57);
  const directional = smooth((orientation - 0.28) / 0.51) * signal;
  const ridged = directional * (0.48 + 0.52 * smooth((f.anisotropy - 0.29) / 0.5));
  const brightLine = smooth((bright - 0.082) / 0.23) * smooth((range - 0.08) / 0.3);
  const person = subject === 'person',
    animal = subject === 'animal';
  const landscape = subject === 'landscape',
    natural = landscape || subject === 'botanical';
  const crafted = subject === 'vehicle' || subject === 'objects' || subject === 'architecture';
  const response: ResponseWeights = {
    skin:
      smooth((f.deviation - 0.002) * 100) *
      warm *
      depth *
      (1 - rough) *
      (1 - contrast) *
      (person ? 0.92 : subject === 'objects' ? 0.47 : 0.04),
    fur:
      (animal ? 0.94 : person ? 0.64 : 0.055) *
      (0.73 * ridged + 0.27 * fine) *
      (0.52 + 0.48 * rough) *
      depth *
      (1 - 0.72 * green),
    metal: brightLine * (0.45 + 0.55 * neutral) * (crafted ? 0.96 : 0.21) * (0.55 + 0.45 * orientation),
    glass:
      (0.56 * neutral + 0.83 * blue + 0.39 * warm) *
      signal *
      (1 - 0.68 * rough) *
      (0.16 + 0.84 * contrast) *
      (crafted ? 1 : 0.15),
    wood:
      (0.19 * neutral + 0.93 * warm) *
      ridged *
      (0.18 + 0.82 * rough) *
      (landscape || crafted ? 0.98 : 0.12),
    fabric:
      (person ? 0.89 : subject === 'objects' ? 0.52 : 0.08) *
      signal *
      depth *
      (0.22 + 0.78 * contrast) *
      (0.44 + 0.56 * directional) *
      (1 - 0.53 * brightLine) *
      (1 - 0.65 * green) *
      (1 - 0.68 * warm),
    water:
      (landscape ? 1 : 0.12) *
      (0.89 * blue + 0.45 * neutral) *
      signal *
      (0.29 + 0.71 * horizontal) *
      (0.22 + 0.78 * undulations) *
      (1 - 0.48 * busy),
    stone:
      neutral *
      (0.55 * rough + 0.45 * busy) *
      (1 - 0.75 * orientation) *
      depth *
      (natural || subject === 'architecture' ? 0.91 : 0.19),
    leaves:
      (0.92 * green + (subject === 'botanical' ? 0.62 : 0.16) * warm) *
      rough *
      (0.42 + 0.58 * busy) *
      (natural ? 1 : 0.51),
  };
  // Keep weak evidence weak. Reduce the total effect where many strategies compete.
  const sum = media.reduce((v, key) => v + response[key], 0);
  const strongest = max(...media.map((key) => response[key]));
  const gain = smooth((strongest - 0.083) / 0.21) / max(1, sum * 1.14);
  for (const key of media) response[key] *= gain;
  return response;
}

export function surfaceField(frame: Frame, fine: Float32Array, photo: Source, subject: Subject) {
  const {
    w,
    h,
    box: [left, top, right, bottom],
  } = frame;
  const W = Math.ceil(w / stride) + 1,
    H = Math.ceil(h / stride) + 1;
  const planes = media.map(() => new Float32Array(W * H));
  const patch = new Float32Array(81);
  const { width, height, data } = photo;
  for (let y = 0, j = 0; y < H; y++)
    for (let x = 0; x < W; x++, j++) {
      let r = 0,
        g = 0,
        b = 0;
      for (let k = 0; k < 81; k++) {
        const u = max(0, min(w - 1, x * stride + 3 * ((k % 9) - 4)));
        const v = max(0, min(h - 1, y * stride + 3 * (floor(k / 9) - 4)));
        const px = min(width - 1, floor(width * (left + ((right - left) * (u + 0.5)) / w)));
        const py = min(height - 1, floor(height * (top + ((bottom - top) * (v + 0.5)) / h)));
        const q = 4 * (px + py * width);
        r += data[q];
        g += data[q + 1];
        b += data[q + 2];
        patch[k] = fine[u + v * w];
      }
      const local = response(patch, r / 81, g / 81, b / 81, subject);
      for (let m = 0; m < media.length; m++) planes[m][j] = local[media[m]];
    }
  // Interpolate decisions before changing a stroke. Soft evidence gives quiet
  // transitions and no independently rendered tile contours.
  return (x: number, y: number, out: ResponseWeights = blank()) => {
    for (let k = 0; k < media.length; k++)
      out[media[k]] = sample(planes[k], W, H, x / stride, y / stride);
    return out;
  };
}
