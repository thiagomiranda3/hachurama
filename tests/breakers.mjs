// Analytic crests for the geometry and UI checks. A narrow upright crosses
// the ripples. The sand repeats part of their frequency, with a warm cast.
export const width = 324,
  height = 222;
export function surf(kind = 'foam') {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i += 4) {
      const v = y + 0.061 * x + 1.65 * Math.sin(x * 0.066);
      const ridge = Math.sin(
        v * 1.55 + 0.74 * Math.sin(x * 0.39) + 0.37 * Math.cos(y * 0.92 + x * 0.27),
      );
      const fleck = 18 * Math.sin(0.37 * x + 0.68 * y) + 14 * Math.cos(x * 0.54 - y * 0.82);
      const wet = 0.5 + 0.5 * Math.cos(v * 0.163);
      const burst = 0.5 + 0.5 * Math.sin(x * 0.08 + y * 0.06);
      const foam = 73 * wet ** 2 * (0.26 + 0.74 * burst);
      const wave =
        kind === 'still' ? 0 : foam + wet * 82 - 8 + (0.2 + 0.8 * burst) * (21 * ridge + fleck);
      const sand = 15 * ridge + fleck;
      const sky = 80 + y * 0.73;
      const rgb =
        kind === 'dry' || (kind === 'ridge' && (y < 84 || y > 94)) || y >= 177
          ? [211 + sand, 165 + sand, 78 + sand]
          : kind === 'railings' && (x + Math.floor(y / 19)) % 23 < 5 && y < 124
            ? [221, 229, 251]
            : x > 80 && x < 88 && y > 40 && y < 154
              ? [28, 23, 22]
              : y < 68 && kind !== 'close'
                ? [sky, sky + 58, sky + 112]
                : kind === 'frozen'
                  ? [72 + wave, 74 + wave, 79 + wave]
                  : [31 + wave, 67 + wave, 101 + wave];
      data.set(rgb, i);
      data[i + 3] = 255;
    }
  }
  return data;
}
