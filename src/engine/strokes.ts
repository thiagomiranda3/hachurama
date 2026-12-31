import type { resolve } from './profiles.ts';
import type { analyze, frameData } from './analysis.ts';
import { clamp } from './focus.ts';
const { sin, cos, abs, min, max, round } = Math;
export function pen(
  frame: ReturnType<typeof frameData>,
  fields: ReturnType<typeof analyze>,
  opts: ReturnType<typeof resolve>,
  g: () => number,
) {
  const { w, h, mask, isolated } = frame;
  const { fine, flow } = fields;
  const pos = (x: number, y: number) => max(0, min(h - 1, round(y))) * w + max(0, min(w - 1, round(x)));
  let points = new Float32Array(11 * 96000),
    size = 0;
  function stroke(
    x: number,
    y: number,
    a: number,
    l: number,
    width: number,
    opacity: number,
    color: number,
    bend: number,
    twist: number,
  ) {
    if (l < 1.4 || opacity < 0.02 || width < 0.12) return;
    if (!isolated) {
      const roomX = min(x, w - x) / max(0.0001, abs(cos(a))),
        roomY = min(y, h - y) / max(0.0001, abs(sin(a)));
      const shorten = clamp((2 * min(roomX, roomY)) / l);
      l *= shorten;
      bend *= shorten;
      twist *= shorten;
      if (l < 1.4) return;
    }
    bend *= opts.profile.curve;
    twist *= opts.profile.curve;
    const u = cos(a),
      v = sin(a),
      dx = u * l,
      dy = v * l;
    if (size + 11 > points.length) {
      const next = new Float32Array(points.length * 2);
      next.set(points);
      points = next;
    }
    points[size++] = x - dx * 0.5;
    points[size++] = y - dy * 0.5;
    points[size++] = x - dx * 0.16 - v * (bend + twist);
    points[size++] = y - dy * 0.16 + u * (bend + twist);
    points[size++] = x + dx * 0.16 - v * (bend - twist);
    points[size++] = y + dy * 0.16 + u * (bend - twist);
    points[size++] = x + dx * 0.5;
    points[size++] = y + dy * 0.5;
    points[size++] = width;
    points[size++] = clamp(opacity);
    points[size++] = color;
  }
  function curve(
    x: number,
    y: number,
    i: number,
    a: number,
    len: number,
    width: number,
    opacity: number,
    color: number,
    flex: number,
    limit: number,
  ) {
    const u = cos(a),
      v = sin(a);
    const first = flow[pos(x - u * len * 0.36, y - v * len * 0.36)],
      last = flow[pos(x + u * len * 0.36, y + v * len * 0.36)];
    let bend = (isolated ? 0.061 : 0.017) * sin(2 * (first - last)) + g() * flex;
    let left = 0.5,
      right = 0.5;
    if (limit) {
      for (const sign of [-1, 1]) {
        const samples = isolated ? 4 : 8;
        for (let j = 1; j <= samples; j++) {
          const d = sign * len * j * (0.5 / samples);
          const xx = x + u * d,
            yy = y + v * d,
            idx = pos(xx, yy);
          if (
            (!isolated && (mask[idx] < 0.1 || xx < 0 || yy < 0 || xx >= w || yy >= h)) ||
            abs(fine[idx] - fine[i]) > limit
          ) {
            if (sign === 1) right = (j - 0.5) * (0.5 / samples);
            else left = (j - 0.5) * (0.5 / samples);
            break;
          }
        }
      }
    }
    const shift = (right - left) * len * 0.5;
    len *= left + right;
    stroke(
      x + shift * u,
      y + shift * v,
      a,
      len,
      width,
      opacity,
      color,
      bend * len,
      g() * flex * len * 0.54,
    );
  }
  return {
    pos,
    curve,
    stroke,
    get points() {
      return points;
    },
    get size() {
      return size;
    },
  };
}
