// Synthetic fixtures. Use the same bytes in the renderer and in the
// browser to exercise the optional layer without distributing photos.
export const w = 456,
  h = 296,
  cx = 187,
  cy = 164,
  radius = 71;
export function wall(kind = 'wheel') {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const row = Math.floor(y / 16);
      const gap = y % 16 < 2 || (x + row * 19) % 42 < 2;
      const tone =
        103 +
        17 * Math.cos(0.74 * row - 0.05 * x) +
        8 * Math.sin(x * 2.41 + y * 0.42) +
        6 * Math.cos(y * 5.9 - x * 0.75);
      const block = kind === 'plain' || kind === 'bars' || kind === 'empty';
      let color = gap ? [209, 189, 153] : [tone + 38, tone, tone - 23];
      const d = Math.hypot(x - cx, y - cy);
      const a = Math.atan2(y - cy, x - cx);
      const spoke = d < radius - 3 && Math.abs(Math.sin(16 * a + 0.2)) * d < 11;
      if (!block) {
        if ((d < 10 || Math.abs(d - radius) < 5) && kind !== 'fan') color = [21, 23, 24];
        if (kind !== 'rim' && spoke) color = [28, 29, 30];
        if (x > 292 && x < 350 && y > 64 && y < 226) color = [25, 46, 77];
      }
      if (kind === 'plain') color = [183, 174, 169];
      if (kind === 'bars') {
        const v = x > 215 && x < 325 && y > 161 && y < 243 ? 27 : 153 + 96 * Math.cos(0.41 * y);
        color = [v, v, v];
      }
      if (kind === 'dots') color = x % 5 < 2 && y % 5 < 2 ? [54, 56, 64] : [183, 174, 169];
      data.set([...color, 255], 4 * (y * w + x));
    }
  return data;
}
