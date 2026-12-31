import type { Sketch } from './types.ts';
import { paletteFor, type Color } from './colors.ts';
export function timeline(art: Sketch) {
  const p = art.points,
    time = new Float64Array(art.count + 1);
  for (let i = 0, j = 0; i < art.count; i++, j += 11) {
    const distance = Math.hypot(p[j + 6] - p[j], p[j + 7] - p[j + 1]);
    time[i + 1] = time[i] + 0.035 + (distance * (1 + 0.34 * p[j + 9])) / 230;
  }
  return Object.assign(
    (fraction: number) => {
      let l = 0,
        r = art.count;
      while (l < r) {
        const m = Math.ceil((l + r) / 2);
        if (time[m] <= time[art.count] * fraction) l = m;
        else r = m - 1;
      }
      return l;
    },
    { seconds: time[art.count], time },
  );
}

// Stream rows in chunks to avoid keeping an array of hundreds of thousands of objects.
export function sequence(art: Sketch, color: Color) {
  const { time, seconds } = timeline(art);
  const meta = {
    version: art.tipPressure ? 3 : art.nib ? 2 : 1,
    nib: art.nib,
    order: 'calculation',
    mark: art.continuous ? 'round' : art.nib ? 'nib' : art.dry ? 'dry' : 'tapered',
    durationModel: 'estimated',
    seconds,
    width: art.w,
    height: art.h,
    margin: art.margin,
    palette: paletteFor(color, art.nib),
    layers: art.layers,
    columns: [
      'startSeconds',
      'durationSeconds',
      'x0',
      'y0',
      'x1',
      'y1',
      'x2',
      'y2',
      'x3',
      'y3',
      'width',
      'pressure',
      'colorIndex',
      ...(art.tipPressure ? ['tipPressure'] : []),
    ],
  };
  const parts = [JSON.stringify(meta).slice(0, -1) + ',"strokes":['];
  let text = '';
  for (let i = 0; i < art.count; i++) {
    if (i) text += ',';
    text += JSON.stringify([
      time[i],
      time[i + 1] - time[i],
      ...art.points.subarray(i * 11, i * 11 + 11),
      ...(art.tipPressure ? [art.tipPressure[i]] : []),
    ]);
    if (text.length >= 65536) {
      parts.push(text);
      text = '';
    }
  }
  parts.push(text + ']}');
  return new Blob(parts, { type: 'application/json' });
}
