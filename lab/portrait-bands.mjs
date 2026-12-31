import { point, register, cross, run, mask } from './hatch-bands.mjs';
import { shade } from './coat-studies.mjs';

// Only the directed drawings know these bands and windows. A closed lid has
// one dark fold. The lower lip is carried by short oblique strokes that
// follow its surface and stop at the bright wet edge.
function study(
  id,
  subject,
  label,
  author,
  digest,
  rect,
  shape,
  detail,
  properties,
  guides,
  pressure,
  windows,
  split = 'development',
) {
  return register(id, label, author, digest, rect, shape, detail, properties, guides, pressure, {
    subject,
    group: 'value-' + id,
    split,
    windows,
  });
}
const light = (x, y, w, h, angle = 0.1, opacity = 0.87) =>
  shade(x, y, w, h, angle, opacity).map((p) => [...p.slice(0, 9), Math.min(1, p[9]), 3]);
const fan = (rows) => rows.flatMap((row) => run(...row));
// Break up the creases near the highlight. The lengths and slants
// change independently to avoid a row of equally bright rectangles.
function folds(rows) {
  return rows.flatMap((row) =>
    cross(...row).map((p, j) => {
      const start = 0.03 + 0.32 * (1 + Math.sin(9.2567 * j + p[1])) * 0.5;
      const end = 0.68 + 0.3 * (1 + Math.cos(2.384 * j + p[0])) * 0.5;
      const a = point(p, start),
        b = point(p, end);
      const shift = 1.12 * Math.cos(1.37 * j + p[1]);
      return [
        a[0] + shift,
        a[1],
        ...point(p, 0.66 * start + 0.34 * end),
        ...point(p, 0.34 * start + 0.66 * end),
        b[0] - shift,
        b[1],
        p[8],
        p[9] * (0.48 + 0.52 * Math.sin(j * 1.134) ** 2),
        p[10],
      ];
    }),
  );
}
const shadow = (rows) => rows.flatMap((row) => shade(...row));
const strength = (x, y, base, ...regions) =>
  Math.max(
    0.04,
    Math.min(
      1.28,
      regions.reduce((value, [gain, ...args]) => value + gain * mask(x, y, args), base),
    ),
  );

export { study, light, fan, folds, shadow, strength };
