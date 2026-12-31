// These positions and the measured direction of the breaking wave are for
// scoring the finished work. Only the test harness knows about them.
export function shoreWindows(study) {
  if (study.id === 'surf')
    return {
      open: [27, 103, 173, 37],
      lip: [257, 140, 66, 14],
      breaker: [107, 196, 126, 38, -3],
    };
  if (study.group.startsWith('shore-') || study.group.startsWith('panel-')) return study.windows;
}

// Integrate the ink that crosses an observed front. A short return touch and
// a long line across much of the white crest should not count equally.
// Include all drawing passes so improvements cannot come from relabeling.
export function transversal(art, study) {
  const zone = shoreWindows(study)?.breaker;
  if (!zone) return;
  const [left, top, w, h, deg] = zone;
  const dx = Math.cos((deg * Math.PI) / 180),
    dy = Math.sin((deg * Math.PI) / 180);
  const p = art.points,
    scale = study.crop[2] / (art.w - art.margin * 2);
  const side = Math.max(study.crop[2], study.crop[3]);
  let transverse = 0,
    mass = 0,
    long = 0,
    total = 0,
    along = 0,
    xx = 0,
    xy = 0;
  for (let i = 0; i < p.length; i += 11) {
    if (p[i + 10] === 3) continue;
    const x = 0.5 * (p[i] + p[i + 6]) * scale,
      y = 0.5 * (p[i + 1] + p[i + 7]) * scale;
    if (x < left || x >= left + w || y < top || y >= top + h) continue;
    const u = (p[i + 6] - p[i]) * scale,
      v = (p[i + 7] - p[i + 1]) * scale;
    const len = Math.hypot(u, v);
    if (len === 0) continue;
    const ink = len * p[i + 8] * scale * p[i + 9];
    total++;
    mass += ink;
    const cross = Math.abs(v * dx - u * dy);
    if (cross > side * 0.012 && cross > len * 0.58) {
      long++;
      transverse += ink;
    }
    if (cross < len * 0.34) along += ink;
    xx += (ink * (u * u - v * v)) / (len * len);
    xy += (ink * 2 * u * v) / (len * len);
  }
  return {
    total,
    long,
    transverse: transverse / (mass || 1),
    mass: mass / (w * h),
    along: along / (mass || 1),
    axis: (Math.atan2(xy, xx) * 90) / Math.PI,
    coherence: Math.hypot(xy, xx) / (mass || 1),
  };
}
