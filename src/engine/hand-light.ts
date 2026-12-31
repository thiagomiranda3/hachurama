import { clamp, blur, smooth } from './focus.ts';
import type { Exposure } from './illumination.ts';
import type { analyze, frameData } from './analysis.ts';
import { importance, type Face } from './expression.ts';
import type { Sketch } from './types.ts';
const { max, min, round, abs, hypot, exp } = Math;

function envelopes(i: Exposure) {
  const { w, h, red, blue, light } = i,
    n = w * h;
  const warm = new Float32Array(n),
    value = new Float32Array(n);
  let neutral = 0,
    visible = 0,
    black = 0,
    shadows = 0;
  for (let z = 0; z < n; z++) {
    const r = red[z],
      b = blue[z],
      g = 1 - r - b;
    const v = (value[z] = exp(light[z] / 2.2));
    if (v < 0.25) shadows++;
    if (v < 0.035) black++;
    if (v > 0.137 && v < 0.9) {
      visible++;
      if (hypot(r - g, g - b) < 0.025) neutral++;
    }
    const cue = smooth((r - g + 0.024) / 0.146) * smooth((g - b + 0.053) / 0.14);
    // Suppress saturated fabric and isolated red decoration.
    warm[z] =
      cue *
      smooth((r - 0.331) / 0.097) *
      smooth((0.875 - r) / 0.21) *
      smooth((v - 0.09) / 0.19) *
      (1 - smooth((v - 0.83) / 0.155));
  }
  const grey = visible > 0.08 * n && neutral > 0.91 * visible;
  const broad = blur(blur(warm, w, h, 4), w, h, 4);
  const avg = blur(blur(value, w, h, 6), w, h, 4);
  const dist = blur(blur(value, w, h, 21), w, h, 17);
  const nearby = blur(broad, w, h, 17);
  const darkness = blur(blur(value, w, h, 3), w, h, 4);
  const broadBlack = grey ? smooth((black / n - 0.094) / 0.216) : 0;
  const compression = (1 - smooth((shadows / n - 0.002) / 0.063)) * smooth((visible / n - 0.16) / 0.44);
  return { w, h, grey, broad, avg, dist, value, nearby, broadBlack, darkness, compression };
}

// Pressure only. The tonal envelope of a gesture changes independently
// of the positions of the fingers and the shadows that separate them.
export function softenHands(
  art: Sketch,
  f: ReturnType<typeof frameData>,
  light: ReturnType<typeof analyze>,
  input: Exposure,
  face: Face | null,
  texture = true,
  relief = true,
  strength = 1,
) {
  const map = envelopes(input),
    { w, h } = map,
    rx = w / f.w,
    ry = h / f.h;
  const p = art.points,
    amount = clamp(strength);
  const stats = { grey: map.grey, adjusted: 0, softened: 0, lifted: 0, protected: 0, ground: 0 };
  let begin = 0;
  for (const layer of art.layers) {
    const shade = layer.name === 'Texture' || layer.name === 'Shadows';
    const line = layer.name === 'Structure' || layer.name === 'Finish';
    if (shade || line)
      for (let i = 11 * begin; i < layer.end * 11; i += 11) {
        if (p[i + 10] === 3 || p[i + 9] < 0.005) continue;
        const x = (p[i] + 3 * (p[i + 2] + p[i + 4]) + p[i + 6]) / 8,
          y = (p[i + 1] + 3 * (p[i + 3] + p[i + 5]) + p[i + 7]) / 8;
        const u = round((x + 0.5) * rx - 0.5),
          v = round((y + 0.5) * ry - 0.5),
          k = u + w * v;
        if (x < 1 || y < 1 || x >= f.w - 1 || y >= f.h - 1 || u < 0 || v < 0 || u >= w || v >= h)
          continue;
        if (face && importance(face, x, y) > 0.26) {
          stats.protected++;
          continue;
        }
        const j = round(x) + round(y) * f.w;
        const a = map.value[k],
          upper = map.avg[k],
          lower = map.dist[k];
        const body = map.grey
          ? 0.88 * smooth((upper - 0.041) / 0.164)
          : smooth((map.broad[k] - 0.048) / 0.56);
        const shadeAt = light.fine[j],
          near = light.mid[j],
          broad = light.low[j];
        const gradient = light.edge[j];
        const crease = smooth((near - broad - 0.035) / 0.118);
        const detail = smooth((abs(shadeAt - near) - 0.002) / 0.04);
        const contact = max(
          crease,
          smooth((gradient - 0.16) / 0.23),
          smooth((shadeAt - broad - 0.09) / 0.13),
        );
        const quiet = 1 - smooth((abs(upper - a) - 0.035) / 0.172);
        let gain = 1;
        const flat = smooth((0.151 - abs(a - upper)) / 0.117);
        if (texture) {
          const mid = smooth((shadeAt - 0.06) / 0.225) * smooth((0.924 - shadeAt) / 0.29);
          const factor = line ? 0.23 + 0.35 * detail : 0.47;
          const reduction = body * mid * (1 - contact) * factor * (0.6 + 0.4 * quiet);
          // A short localized crease can reach full contrast after stretching
          // an evenly lit photograph. Recheck absolute brightness before
          // committing to that much ink. Carry local warmth across a nail.
          const diffuse = smooth((a - 0.215) / 0.194) * smooth((0.79 - upper) / 0.2);
          const support = map.grey ? 0 : max(body, smooth((map.nearby[k] - 0.108) / 0.39));
          const hold = 1 - smooth((abs(a - upper) - 0.085) / 0.203);
          const under = diffuse * support * hold * mid;
          gain *= 1 - under * (0.204 + 0.24 * contact) * (0.29 + 0.71 * map.compression);
          // A bright floor followed by percentile stretching can make
          // joint folds look black. Restore their relative contrast.
          const lightFold =
            map.compression * support * smooth((a - 0.146) / 0.236) * smooth((0.84 - upper) / 0.18);
          gain *=
            1 - lightFold * (0.02 + 0.378 * smooth((shadeAt - 0.534) / 0.3) * (0.26 + 0.74 * contact));
          if (reduction > 0.04 || under > 0.08 || lightFold > 0.13) stats.softened++;
          gain *= 1 - reduction;
        }
        if (relief) {
          const ridge = smooth((a - upper + 0.017) / 0.09);
          const reflected = smooth((upper - lower + 0.045) / 0.208);
          const dark = smooth((shadeAt - 0.45) / 0.315);
          const exposure = smooth((a - 0.035) / 0.227) * smooth((0.62 - a) / 0.29);
          const open =
            body * dark * exposure * (0.45 + 0.55 * reflected) * (0.26 + 0.74 * ridge) * (1 - contact);
          if (open > 0.048) stats.lifted++;
          gain *= 1 - open * (line ? 0.54 : 0.77);
          const border = smooth((hypot(x / f.w - 0.5, y / f.h - 0.5) - 0.24) / 0.314);
          const clear = map.broadBlack * (1 - smooth((map.darkness[k] - 0.017) / 0.092)) * flat;
          gain *= 1 - 0.955 * clear;
          const reflectedBand =
            map.broadBlack * dark * flat * smooth((a - 0.02) / 0.086) * smooth((0.52 - a) / 0.31);
          gain *= 1 - reflectedBand * (0.28 + 0.32 * ridge) * (1 - 0.86 * contact);
          const ground = border * dark * (1 - body) * smooth((0.58 - lower) / 0.43) * quiet;
          if (ground > 0.18) stats.ground++;
          gain *= 1 - ground * (line ? 0.4 : 0.74) * (1 - contact);
        }
        const before = p[i + 9];
        p[i + 9] *= 1 + amount * (gain - 1);
        if (p[i + 9] !== before) stats.adjusted++;
      }
    begin = layer.end;
  }
  return stats;
}
