const { min, max, round } = Math;

// Test a curve against a summed-area table of forbidden pixels. The caller
// supplies an integral image with a zero top row and left column.
export function clearance(
  blocked: Uint32Array,
  w: number,
  h: number,
  limit = h,
  pad = max(2, round(max(w, h) * 0.0019)),
) {
  const stride = w + 1;
  const halves = Array.from({ length: 3 }, () => new Float32Array(14));
  // A cubic stays within the convex hull of its controls. Test the
  // enclosing box of each hull, with a nib-sized allowance on all sides.
  function open(v: Float32Array, j: number, depth = 0): boolean {
    const x0 = min(v[j], v[j + 2], v[j + 4], v[j + 6]);
    const y0 = min(v[j + 1], v[j + 3], v[j + 5], v[j + 7]);
    const x1 = max(v[j], v[j + 2], v[j + 4], v[j + 6]);
    const y1 = max(v[j + 1], v[j + 3], v[j + 5], v[j + 7]);
    if (x0 < 0 || x1 >= w || y0 < 0 || y1 >= limit) return false;
    const a = max(0, (x0 | 0) - pad),
      b = max(0, (y0 | 0) - pad) * stride;
    const c = min(w, (x1 | 0) + pad + 1),
      d = min(h, (y1 | 0) + pad + 1) * stride;
    if (blocked[d + c] - blocked[d + a] === blocked[b + c] - blocked[b + a]) return true;
    if (depth === halves.length || x1 - x0 + y1 - y0 < 7) return false;
    // Split once the hull is large enough to touch a neighboring feature.
    // Each child must still clear the full barrier.
    const half = halves[depth];
    for (let axis = 0; axis < 2; axis++) {
      const u = j + axis;
      half[axis] = v[u];
      half[2 + axis] = 0.5 * (v[u] + v[u + 2]);
      half[4 + axis] = 0.25 * (v[u] + 2 * v[u + 2] + v[u + 4]);
      half[6 + axis] = 0.125 * (v[u] + 3 * v[u + 2] + 3 * v[u + 4] + v[u + 6]);
      half[8 + axis] = 0.25 * (v[u + 2] + 2 * v[u + 4] + v[u + 6]);
      half[10 + axis] = 0.5 * (v[u + 4] + v[u + 6]);
      half[12 + axis] = v[u + 6];
    }
    return open(half, 0, depth + 1) && open(half, 6, depth + 1);
  }
  return open;
}
