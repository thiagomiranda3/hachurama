import { soft } from './surface-studies.mjs';
// A directed study specifies two hand-placed cubic boundaries per band.
// Ink may run along them, or cross from one to the other with a chosen slant.
// Each boundary is in study pixels, so no path depends on the renderer.
const mix = (a, b, f) => a + (b - a) * f;
export function point(p, t) {
  const u = 1 - t;
  const at = (k) =>
    p[k] * u ** 3 + 3 * p[k + 2] * t * u * u + 3 * p[k + 4] * u * t * t + p[k + 6] * t ** 3;
  return [at(0), at(1)];
}
function part(p, t, u) {
  const a = point(p, t),
    d = point(p, u);
  function tangent(k, r) {
    const s = 1 - r;
    return (
      (u - t) *
      (s * s * (p[k + 2] - p[k]) + 2 * r * s * (p[k + 4] - p[k + 2]) + r * r * (p[k + 6] - p[k + 4]))
    );
  }
  return [
    ...a,
    a[0] + tangent(0, t),
    a[1] + tangent(1, t),
    d[0] - tangent(0, u),
    d[1] - tangent(1, u),
    ...d,
  ];
}
export function run(a, b, n, opacity, width = 0.43, color = 1, chop = 1) {
  return Array.from({ length: n }, (_, j) => {
    const f = (j + 0.45 + 0.36 * Math.sin(7.79 * j)) / n,
      r = Math.sin(j * 1.314 + a[0]),
      s = Math.cos(j * 2.41 + b[1]),
      sweep = a.map((v, i) => mix(v, b[i], f) + 0.27 * Math.sin(j * 0.957 + i * 1.346)),
      t = 0.5 * (1 + r) * (1 - chop),
      u = t + chop * (0.96 + 0.04 * s);
    return [
      ...part(sweep, t, u),
      width * (0.99 + 0.18 * s),
      opacity * (0.7 + 0.29 * Math.sin(j * 2.475)),
      color,
    ];
  });
}
export function cross(a, b, n, slant, opacity, width = 0.38, bend = 0.8, color = 1) {
  return Array.from({ length: n }, (_, j) => {
    const t = (j + 0.47 + 0.32 * Math.sin(j * 3.741)) / n,
      u = t + slant * (0.96 + 0.09 * Math.sin(j * 0.35));
    if (u < 0 || u > 1) return [];
    const [x, y] = point(a, t),
      [X, Y] = point(b, u),
      len = Math.hypot(X - x, Y - y);
    if (len < 2) return [];
    const amount = (bend + 0.47 * Math.cos(1.913 * j)) / len,
      dx = (Y - y) * amount,
      dy = (x - X) * amount;
    const p = [
      x,
      y,
      mix(x, X, 0.36) + dx,
      mix(y, Y, 0.36) + dy,
      mix(x, X, 0.68) + dx,
      mix(y, Y, 0.68) + dy,
      X,
      Y,
    ];
    return [
      [
        ...part(p, 0.05 + 0.05 * Math.sin(0.74 * j), 0.93 + 0.067 * Math.cos(3.74 * j)),
        width * (1 + 0.22 * Math.cos(j * 1.11)),
        opacity * (0.75 + 0.25 * Math.sin(j * 2.858)),
        color,
      ],
    ];
  }).flat();
}
export const bands = (rows) =>
  rows.flatMap(([a, b, n, opacity, slant, bend, strength = 0.5]) => [
    ...run(a, b, n, opacity),
    ...cross(a, b, Math.round(n * 2.3), slant, opacity * strength, 0.44, bend),
  ]);
export function border(path, weight = 0.83, alpha = 0.86, color = 2) {
  const out = [];
  for (let i = 0; i < path.length - 7; i += 6)
    out.push([
      ...path.slice(i, i + 8),
      weight * (0.91 + 0.09 * Math.cos(i * 1.11)),
      alpha * (0.94 + 0.06 * Math.sin(i * 1.67)),
      color,
    ]);
  return out;
}

export function register(
  id,
  label,
  author,
  digest,
  sourceCrop,
  shape,
  detail,
  properties,
  marks,
  pressure,
  options = {},
) {
  const file = label + '.jpg';
  return {
    id,
    source: 'https://commons.wikimedia.org/wiki/File:' + file,
    file: '.local/' + file,
    digest,
    license: 'CC0, ' + author,
    date: '2026-12-31',
    subject: 'Objects',
    group: 'hatch-' + id,
    split: 'development',
    region: detail,
    crop: [0, 0, ...shape],
    properties,
    sourceCrop,
    guides: marks,
    pressure,
    ...options,
  };
}
export const glints = (...lines) => lines.flatMap((p) => border(p, 1.22, 0.94, 3));
export const fine = (...lines) => lines.flatMap((p) => border(p, 0.52, 0.62, 1));
export const mask = (x, y, ...rows) => Math.max(...rows.map((r) => soft(x, y, ...r)));
