// Recover compact highlights inside dark masses. No shape or location is assumed.
// The values encode darkness, so a local minimum is a bright point.
const directions = [
  [1, 0],
  [0.707, 0.707],
  [0, 1],
  [-0.707, 0.707],
  [-1, 0],
  [-0.707, -0.707],
  [0, -1],
  [0.707, -0.707],
] as const;
const radii = [3, 5, 7, 9] as const;
const { round, min, max } = Math;
export function glintAt(dark: Float32Array, w: number, x: number, y: number) {
  const h = dark.length / w;
  if (x < 9 || x >= w - 9 || y < 9 || y >= h - 9) return;
  const index = x + y * w;
  const center = dark[index];
  // Break ties in raster order on a plateau.
  for (const [dx, dy] of directions) {
    const d = round(dx) + round(dy) * w;
    if (dark[index + d] < center || (d < 0 && dark[index + d] === center)) return;
  }
  for (const r of radii) {
    let smallest = 1,
      mean = 0,
      large = 0;
    for (const [dx, dy] of directions) {
      const gap = dark[index + round(dx * r) + round(dy * r) * w] - center;
      smallest = min(smallest, gap);
      large = max(large, gap);
      mean += gap / 8;
    }
    if (
      mean < 0.045 ||
      mean + center < 0.72 ||
      smallest < max(0.013, 0.24 * mean) ||
      large > mean * 2.2
    )
      continue;
    return { radius: r, contrast: mean };
  }
}
