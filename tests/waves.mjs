// A quiet gradient, a dark post, a repeating horizontal signal and warm sand.
export const w = 224,
  h = 168;
export function bands(kind = 'water') {
  const p = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const crest = 14 * Math.sin(y * 1.7 + 0.24 * Math.cos(x * 0.19)) + 3 * Math.cos(x * 0.08);
      const sky = 0.66 * y;
      const value = kind === 'flat' ? 0 : crest;
      const rgb =
        x > 82 && x < 87 && y > 53 && y < 100
          ? [15, 16, 20]
          : y < 78
            ? [104 + sky, 159 + sky, 192 + sky]
            : y >= 137
              ? [239, 213, 164]
              : kind === 'grass'
                ? [59 + crest, 140 + crest, 33 + crest]
                : [43 + value, 115 + value, 166 + value];
      p.set([...rgb, 255], 4 * (x + w * y));
    }
  }
  return p;
}
