import { aspectOf, mapping, type Sheet } from './sheet.ts';

export type Scale = { unit: 'dpi' | 'mm'; value: number };

export function widthOf(scale: Scale, originalWidth: number) {
  if (!Number.isFinite(scale.value)) throw Error('Enter the scale before selecting drawings.');
  if (scale.unit === 'dpi') {
    if (scale.value < 120 || scale.value > 4800) throw Error('Use a scan between 120 and 4800 dpi.');
    return (originalWidth * 25.4) / scale.value;
  }
  if (scale.value < 2 || scale.value > 1500)
    throw Error('Enter the sheet or crop width from 2 to 1500 mm.');
  return scale.value;
}

// Estimate the coarsest useful local scale in either paper direction. A
// projective warp cannot manufacture resolution by enlarging the far edge.
// The smaller singular value also catches a narrow, strongly sheared region.
export function correctedSide(sheet: Sheet, w: number, h: number, widthMm: number) {
  const aspect = aspectOf(sheet, w, h),
    map = mapping(sheet);
  if (!Number.isFinite(aspect) || aspect < 0.12 || aspect > 8) throw Error('Check the page shape.');
  let width = Math.min(2400 * Math.min(aspect, 1), widthMm * 45);
  const step = 1 / 64;
  for (let y = 0; y <= 1; y += 0.125)
    for (let x = 0; x <= 1; x += 0.125) {
      const p = map(x, y, [0, 0]);
      const u = map(x + (x === 1 ? -step : step), y, [0, 0]);
      const v = map(x, y + (y === 1 ? -step : step), [0, 0]);
      const a = ((u[0] - p[0]) * w) / step,
        b = ((u[1] - p[1]) * h) / step;
      const c = ((v[0] - p[0]) * w * aspect) / step,
        d = ((v[1] - p[1]) * h * aspect) / step;
      const norm = a * a + b * b + c * c + d * d;
      const det = a * d - b * c;
      const sigma = Math.sqrt(
        Math.max(0, (norm - Math.sqrt(Math.max(0, norm * norm - 4 * det * det))) / 2),
      );
      width = Math.min(width, sigma);
    }
  return Math.min(2400, Math.round(width / Math.min(1, aspect)));
}
