// Bilinear samples every quarter pixel. Divide by the lighter of the two shoulders
// to remove local paper brightness, including the yellow page of the blue biro study.
export function scan(ctx, [x0, y0, x1, y1, r]) {
  const x = Math.floor(Math.min(x0, x1) - r - 2),
    y = Math.floor(Math.min(y0, y1) - r - 2);
  const w = Math.ceil(Math.abs(x1 - x0) + r * 2 + 6),
    h = Math.ceil(Math.abs(y1 - y0) + r * 2 + 6);
  const { data } = ctx.getImageData(x, y, w, h);
  const length = Math.hypot(x1 - x0, y1 - y0),
    dx = (x1 - x0) / length,
    dy = (y1 - y0) / length;
  const luma = (i) => 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
  function pixel(u, v) {
    const a = x0 + dx * u - dy * v - x,
      b = y0 + dy * u + dx * v - y;
    const p = Math.floor(a),
      q = Math.floor(b);
    const i = 4 * (q * w + p);
    const top = luma(i) * (1 - a + p) + luma(i + 4) * (a - p);
    const bottom = luma(i + 4 * w) * (1 - a + p) + luma(i + 4 * w + 4) * (a - p);
    return top * (1 - b + q) + bottom * (b - q);
  }
  const sections = [];
  for (let u = 0; u < length; u++) {
    const count = 8 * r + 1;
    const values = Float64Array.from({ length: count }, (_, k) => pixel(u, k / 4 - r));
    let paperLeft = 0,
      paperRight = 0,
      center = 4 * r;
    for (let k = 0; k < r; k++) {
      paperLeft += values[k] / r;
      paperRight += values[count - 1 - k] / r;
    }
    const paper = Math.max(paperLeft, paperRight);
    for (let k = 2 * r; k <= 6 * r; k++) if (values[k] < values[center]) center = k;
    const depth = 1 - values[center] / Math.max(1, paper);
    if (depth < 0.085) continue;
    const threshold = (paper + values[center]) / 2;
    function extent(dir) {
      let k = center;
      while (k > 0 && k < count - 1 && values[k] < threshold) k += dir;
      if (values[k] < threshold) return NaN;
      const a = values[k - dir],
        b = values[k];
      return (Math.abs(k - center) - 1 + (threshold - a) / (b - a)) / 4;
    }
    const left = extent(-1),
      right = extent(1);
    const width = right + left;
    if (!Number.isFinite(width) || width <= 0) continue;
    const mid = center + 2 * (right - left);
    let interior = 0;
    for (let q = -2; q <= 2; q++) {
      const k = Math.round(mid + q * width * 0.4);
      interior += (1 - values[k] / Math.max(1, paper)) / 5;
    }
    sections.push({ depth, width, interior });
  }
  if (!sections.length) throw Error('No measurable line');
  return { sections, coverage: sections.length / Math.ceil(length) };
}

export function statistics(sets) {
  const samples = sets.flatMap(({ sections }) => sections);
  const pct = (f) => {
    const sorted = samples.map(f).sort((a, b) => a - b);
    return [0.1, 0.5, 0.9].map((t) => +sorted[Math.round(t * (sorted.length - 1))].toFixed(3));
  };
  const widths = pct((s) => s.width),
    depths = pct((s) => s.depth);
  const ripple = sets.flatMap(({ sections: a }) =>
    a.slice(1).map((p, i) => Math.abs(p.depth - a[i].depth)),
  );
  const changes = sets.flatMap(({ sections: a }) =>
    a.slice(1).map((p, i) => Math.abs(p.interior - a[i].interior)),
  );
  return {
    interiorVariation: +(changes.reduce((a, b) => a + b, 0) / (changes.length || 1)).toFixed(4),
    count: samples.length,
    coverage: +(sets.reduce((a, s) => a + s.coverage, 0) / sets.length).toFixed(3),
    widths,
    depths,
    grain: +(ripple.reduce((a, b) => a + b, 0) / (ripple.length || 1)).toFixed(4),
  };
}
