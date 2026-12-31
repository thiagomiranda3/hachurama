import { calibrated, measureContact } from './contact.ts';
import { correctedSide } from './scale.ts';
import { blur, clamp } from './focus.ts';
import { measureStrength, type Gesture } from './gesture.ts';
import { rectify, type Sheet } from './sheet.ts';

// Estimate paper with repeated normalized box filters. Reweight ink on each
// pass so a heavy shadow or broad hatch does not set the local white point.
function background(luma: Float32Array, w: number, h: number) {
  let paper = blur(luma, w, h, 21);
  const weights = new Float32Array(luma.length),
    light = new Float32Array(luma.length);
  for (const [radius, tolerance] of [
    [18, 0.11],
    [13, 0.054],
    [9, 0.03],
  ]) {
    for (let i = 0; i < light.length; i++) {
      const d = Math.max(0, paper[i] - luma[i]) / Math.max(0.025, tolerance * paper[i]);
      const weight = 1 / (1 + d * d * d * d);
      weights[i] = weight;
      light[i] = luma[i] * weight;
    }
    const total = blur(light, w, h, radius),
      weight = blur(weights, w, h, radius);
    for (let i = 0; i < light.length; i++) {
      const candidate = total[i] / Math.max(0.00001, weight[i]);
      if (weight[i] > 0.006) paper[i] = candidate;
    }
  }
  return paper;
}

// Measure the two panels independently. Otherwise a real illumination step
// at the crease would create an artificial long stroke in the corrected image.
function illuminate(luma: Float32Array, w: number, h: number, sheet: Sheet) {
  if (sheet.fold === 'flat') return background(luma, w, h);
  const horizontal = sheet.fold === 'horizontal';
  const edge = horizontal ? h : w,
    middle = Math.round(sheet.fraction * edge);
  const paper = new Float32Array(luma.length);
  for (const [from, to] of [
    [0, middle],
    [middle, edge],
  ]) {
    const cols = horizontal ? w : to - from,
      rows = horizontal ? to - from : h;
    const offset = horizontal ? from * w : from;
    const panel = new Float32Array(cols * rows);
    for (let y = 0; y < rows; y++)
      panel.set(luma.subarray(offset + y * w, offset + y * w + cols), y * cols);
    const result = background(panel, cols, rows);
    for (let y = 0; y < rows; y++) paper.set(result.subarray(y * cols, (y + 1) * cols), offset + y * w);
  }
  return paper;
}

// Use the lower half of local high-pass magnitudes to estimate camera noise.
// Clamp the threshold so a dense pencil study still retains its light lines.
function noiseThreshold(luma: Float32Array, paper: Float32Array, w: number, h: number) {
  const bins = new Uint32Array(64);
  let count = 0;
  for (let y = 1; y < h - 1; y += 2)
    for (let x = 1; x < w - 1; x += 2) {
      const i = y * w + x;
      if (paper[i] < 0.25 || luma[i] < paper[i] * 0.87) continue;
      const mean = (luma[i - w] + luma[i + w] + luma[i + 1] + luma[i - 1]) / 4;
      const level = Math.abs(luma[i] - mean) / Math.max(0.16, paper[i]);
      bins[Math.min(63, Math.round(1000 * level))]++;
      count++;
    }
  let k = 0,
    total = 0;
  while (k < 63 && total + bins[k] < count * 0.5) total += bins[k++];
  return Math.min(0.055, 0.013 + (2.65 * k) / 1000);
}

export function normalizePage(gray: Float32Array, w: number, h: number, sheet: Sheet) {
  const paper = illuminate(gray, w, h, sheet),
    threshold = noiseThreshold(gray, paper, w, h);
  const strength = new Float32Array(w * h);
  let dark = 0,
    ink = 0;
  for (let i = 0; i < gray.length; i++) {
    const value = clamp((1 - gray[i] / Math.max(0.08, paper[i]) - threshold) / (1 - threshold));
    strength[i] = value;
    if (paper[i] < 0.3) dark++;
    if (value > 0.095) ink++;
  }
  // Discard single-pixel sensor defects while keeping connected faint marks.
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (!strength[i]) continue;
      if (
        Math.max(
          strength[i - 1],
          strength[i + 1],
          strength[i - w],
          strength[i + w],
          strength[i - w - 1],
          strength[i - w + 1],
          strength[i + w - 1],
          strength[i + w + 1],
        ) < 0.025
      )
        strength[i] = 0;
    }
  return { strength, noise: threshold, dark: dark / (w * h), coverage: ink / (w * h) };
}

export type ScanResult = {
  pen?: Gesture;
  error?: string;
  caution?: string;
  proof: Uint8ClampedArray;
  w: number;
  h: number;
};

export function inspectSheet(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  sheet: Sheet,
  widthMm?: number,
): ScanResult {
  const side = widthMm === undefined ? 1400 : correctedSide(sheet, width, height, widthMm);
  const { gray, w, h } = rectify(pixels, width, height, sheet, side);
  const { strength, noise, dark, coverage } = normalizePage(gray, w, h, sheet);
  const proof = new Uint8ClampedArray(w * h);
  for (let i = 0; i < proof.length; i++) proof[i] = (1 - strength[i]) * 255;
  const result: ScanResult = { proof, w, h };
  try {
    if (widthMm === undefined) result.pen = measureStrength(strength, w, h);
    else {
      for (let i = 0; i < strength.length; i++) gray[i] = 1 - strength[i];
      result.pen = calibrated(measureContact(gray, w, h, w / widthMm));
    }
    if (dark > 0.06) result.caution = 'Deep shadows may affect the measurements.';
    else if (coverage > 0.34) result.caution = 'Dense areas may hide individual strokes.';
    else if (noise > 0.039) result.caution = 'Paper texture may affect the fine lines.';
  } catch (error) {
    result.error =
      widthMm !== undefined && error instanceof Error
        ? error.message
        : 'Too few distinct lines. Adjust the crop or choose a clearer page.';
  }
  return result;
}
