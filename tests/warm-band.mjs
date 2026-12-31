// A small rose swatch on dark backing and a narrow uninked reflection.
// No portrait or personal image is needed for the automated checks.
export const w = 312,
  h = 256;
export function swatch({
  hue = [203, 124, 141],
  copies = 1,
  tilt = 0,
  plain = false,
  round = false,
  width = w,
  height = h,
} = {}) {
  const pixels = new Uint8ClampedArray(width * height * 4);
  const c = Math.cos(tilt),
    s = Math.sin(tilt);
  for (let y = 0, k = 0; y < height; y++)
    for (let x = 0; x < width; x++, k += 4) {
      const shade = x < width * 0.04 ? 35 : x >= width * 0.96 ? 247 : 173;
      let rgb = [shade, shade, shade];
      for (let j = 0; j < copies; j++) {
        const dx = x - (width * (j + 1)) / (copies + 1),
          dy = y - height * 0.52;
        const a = ((c * dx + s * dy) * w) / width,
          b = ((c * dy - s * dx) * h) / height;
        const rad = round ? 16 : 6.5,
          long = round ? 16 : 34;
        if (!plain && (a / (long + 6)) ** 2 + (b / (rad + 4)) ** 2 < 1) rgb = [44, 41, 40];
        if ((a / long) ** 2 + (b / rad) ** 2 < 1)
          rgb = !round && Math.abs(a) < 4 && Math.abs(b) < 2.5 ? [246, 245, 245] : hue;
      }
      pixels.set(rgb, k);
      pixels[k + 3] = 255;
    }
  return pixels;
}
