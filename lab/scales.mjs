// Five scale structural comparison on normalized luminance, with reflected boundaries.
function gaussian(a, w, h) {
  const kernel = Array.from({ length: 11 }, (_, i) => Math.exp(-((i - 5) ** 2) / 4.5));
  const total = kernel.reduce((a, b) => a + b);
  const work = new Float64Array(a.length),
    result = new Float64Array(a.length);
  const mirror = (v, n) => {
    const x = Math.abs(v) % (2 * n);
    return x < n ? x : 2 * n - x - 1;
  };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let i = 0; i < 11; i++) sum += a[y * w + mirror(x + i - 5, w)] * kernel[i];
      work[x + w * y] = sum / total;
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let i = 0; i < 11; i++) sum += work[x + w * mirror(y + i - 5, h)] * kernel[i];
      result[x + w * y] = sum / total;
    }
  return result;
}
function reduce(a, w, h) {
  const next = new Float64Array((w >> 1) * (h >> 1));
  for (let y = 0, j = 0; y < h - 1; y += 2)
    for (let x = 0; x < w - 1; x += 2) {
      const i = x + y * w;
      next[j++] = (a[i] + a[i + 1] + a[i + w] + a[i + w + 1]) / 4;
    }
  return next;
}
export function multiscale(first, second, w, h) {
  let a = Float64Array.from(first, (v) => 1 - v),
    b = Float64Array.from(second, (v) => 1 - v);
  const weights = [0.0448, 0.2856, 0.3001, 0.2363, 0.1333];
  let product = 1;
  for (let k = 0; k < weights.length; k++) {
    const meanA = gaussian(a, w, h),
      meanB = gaussian(b, w, h);
    const aa = gaussian(
        a.map((x) => x * x),
        w,
        h,
      ),
      bb = gaussian(
        b.map((x) => x * x),
        w,
        h,
      ),
      ab = gaussian(
        a.map((x, i) => x * b[i]),
        w,
        h,
      );
    const last = k === weights.length - 1 || Math.min(w, h) < 2;
    let value = 0;
    for (let i = 0; i < a.length; i++) {
      const x = meanA[i],
        y = meanB[i];
      const contrast = (2 * (ab[i] - x * y) + 0.0009) / (aa[i] + bb[i] - x * x - y * y + 0.0009);
      value += contrast * (last ? (2 * x * y + 0.0001) / (x * x + y * y + 0.0001) : 1);
    }
    product *= Math.max(0, Math.min(1, value / a.length)) ** weights[k];
    if (last) break;
    a = reduce(a, w, h);
    b = reduce(b, w, h);
    w >>= 1;
    h >>= 1;
  }
  return product;
}
