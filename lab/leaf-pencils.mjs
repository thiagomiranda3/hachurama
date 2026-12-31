// Additional pigment and direction decisions for the paired
// studies. The input contains the manually placed lines and underdrawing.
// No part of this module is imported by the studio or its workers.
import { smooth } from '../src/engine/focus.ts';
const { abs, max, min, hypot, cos, sin, atan2, PI, round } = Math;
const oval = (x, y, u, v, a, b) => smooth((1 - hypot((x - u) / a, (y - v) / b)) / 0.28);
const sculpt = {
  aviators(x, y) {
    const glass = max(oval(x, y, 141, 200, 49, 40), oval(x, y, 218, 208, 20, 32));
    return {
      skin: oval(x, y, 174, 224, 84, 135),
      eye: 0,
      glass,
      lip: oval(x, y, 160, 278, 33, 20),
      drift: 1.21 - 0.48 * sin(y / 36),
      shadow: 0.41,
      light: 23,
      rose: 0.81,
      hair: max(
        oval(x, y, 304, 296, 116, 244),
        oval(x, y, 169, 115, 78, 33),
        oval(x, y, 195, 397, 111, 103),
        oval(x, y, 89, 239, 21, 123),
      ),
      strands: 1.67 - 0.46 * sin(y / 62),
      glaze: 21,
      base: 0,
      green: 18,
    };
  },
  autumn(x, y) {
    return {
      skin: oval(x, y, 296, 217, 62, 109),
      eye: max(oval(x, y, 305, 199, 18, 11), oval(x, y, 335, 198, 9, 8)),
      lip: oval(x, y, 317, 254, 24, 10),
      drift: 1.22 + 0.47 * cos(y / 29),
      shadow: 0.22,
      light: 23,
      rose: 0.64,
      hair: max(
        oval(x, y, 190, 279, 65, 175),
        oval(x, y, 333, 348, 26, 99),
        oval(x, y, 262, 117, 81, 31),
      ),
      strands: 1.86 - 0.3 * cos(y / 48),
      glaze: 22,
      base: 21,
      green: 15,
    };
  },
  balustrade(x, y) {
    return {
      skin: oval(x, y, 233, 152, 65, 165),
      eye: oval(x, y, 215, 107, 19, 15),
      lip: oval(x, y, 204, 217, 17, 19),
      drift: 0.94 + 0.39 * cos(y / 81),
      shadow: 0.61,
      light: 4,
      rose: 0.29,
      hair: max(
        oval(x, y, 355, 219, 96, 371),
        oval(x, y, 449, 364, 108, 282),
        oval(x, y, 279, 136, 37, 206),
      ),
      strands: 1.34 + 0.29 * cos(y / 61),
      glaze: 22,
      base: 21,
      green: 18,
    };
  },
  canopy(x, y) {
    const skin = oval(x, y, 281, 249, 61, 76);
    return {
      skin,
      drift: 0.97 + 0.45 * Math.sin((x - 276) * 0.03),
      eye: max(oval(x, y, 256, 219, 21, 11), oval(x, y, 309, 225, 19, 10)),
      lip: oval(x, y, 279, 282, 28, 11),
      rose: 0.75,
      shadow: 0.44,
      light: 23,
      hair: max(
        oval(x, y, 211, 301, 39, 126),
        oval(x, y, 347, 305, 43, 143),
        oval(x, y, 277, 152, 80, 67),
      ),
      strands: 1.54 - 0.27 * cos(y * 0.026),
      glaze: 11,
      base: 2,
      green: 15,
    };
  },
  burnish(x, y) {
    return {
      skin: oval(x, y, 302, 297, 123, 172),
      drift: 1.35 + 0.39 * cos((y - 303) * 0.018),
      eye: max(oval(x, y, 263, 240, 37, 18), oval(x, y, 371, 246, 32, 19)),
      lip: oval(x, y, 316, 376, 52, 20),
      rose: 0.78,
      shadow: 0.58,
      light: 4,
      hair: max(
        oval(x, y, 416, 236, 61, 211),
        oval(x, y, 359, 93, 109, 102),
        oval(x, y, 382, 467, 68, 105),
      ),
      strands: 1.28 + 0.4 * sin(y * 0.015),
      glaze: 0,
      base: 21,
      green: 18,
    };
  },
  timber(x, y) {
    const orbit = max(oval(x, y, 275, 239, 26, 16), oval(x, y, 322, 239, 25, 16));
    return {
      skin: oval(x, y, 299, 241, 72, 90),
      drift: 0.49 + 0.74 * sin((x - 262) * 0.029),
      eye: max(oval(x, y, 276, 241, 18, 8), oval(x, y, 320, 241, 17, 9)),
      orbit,
      lip: oval(x, y, 300, 290, 26, 9),
      rose: 0.26,
      shadow: 0.74,
      light: 22,
      hair: max(
        oval(x, y, 267, 292, 19, 43),
        oval(x, y, 329, 290, 20, 44),
        oval(x, y, 298, 319, 45, 23),
      ),
      strands: 1.62 + 0.41 * cos(x * 0.078),
      glaze: 2,
      base: 0,
      green: 18,
    };
  },
  cascade(x, y) {
    return {
      skin: oval(x, y, 320, 183, 160, 120),
      drift: -0.23 + 0.59 * sin(y * 0.021),
      eye: max(oval(x, y, 273, 238, 19, 32), oval(x, y, 275, 126, 18, 34)),
      lip: oval(x, y, 404, 187, 19, 56),
      rose: 0.72,
      shadow: 0.29,
      light: 23,
      hair: oval(x, y, 110, 180, 87, 148),
      strands: 0.17 - 0.37 * cos(x * 0.026),
      glaze: 21,
      base: 19,
      green: 18,
    };
  },
  shadowleaf(x, y) {
    return {
      skin: oval(x, y, 222, 278, 142, 198),
      drift: 1.58 - 0.77 * sin(y * 0.016),
      eye: max(oval(x, y, 163, 235, 33, 19), oval(x, y, 282, 234, 35, 22)),
      lip: oval(x, y, 222, 378, 57, 25),
      rose: 0,
      shadow: 0.72,
      light: 24,
      hair: oval(x, y, 360, 274, 71, 272),
      strands: 1.29 + 0.35 * cos(y * 0.014),
      glaze: 2,
      base: 2,
      neutral: true,
    };
  },
  moss(x, y) {
    const fern = max(oval(x, y, 202, 329, 47, 113), oval(x, y, 384, 331, 72, 134));
    return {
      skin: oval(x, y, 250, 150, 181, 213) * (1 - fern),
      drift: 1.12 + 0.46 * sin(x * 0.029),
      eye: max(oval(x, y, 179, 123, 48, 27), oval(x, y, 336, 115, 46, 27)),
      lip: oval(x, y, 258, 286, 58, 25) * (1 - fern),
      rose: 0.72,
      shadow: 0.27,
      light: 23,
      hair: max(oval(x, y, 72, 178, 86, 257), oval(x, y, 425, 130, 62, 190)),
      strands: 1.56 + 0.38 * cos(y * 0.018),
      glaze: 0,
      base: 21,
      green: 19,
    };
  },
  thicket(x, y) {
    return {
      skin: max(oval(x, y, 339, 242, 97, 123), oval(x, y, 271, 227, 38, 51)),
      drift: 0.95 - 0.63 * cos(y * 0.042),
      eye: max(oval(x, y, 355, 211, 23, 17), oval(x, y, 393, 211, 15, 15)),
      lip: oval(x, y, 389, 287, 26, 19),
      rose: 0.2,
      shadow: 0.62,
      light: 22,
      hair: max(
        oval(x, y, 238, 155, 105, 136),
        oval(x, y, 187, 309, 60, 202),
        oval(x, y, 338, 322, 61, 29),
      ),
      strands: 1.51 + 0.24 * sin(x * 0.027),
      glaze: 2,
      base: 0,
      green: 15,
    };
  },
};

const irises = {
  aviators: [],
  balustrade: [],
  autumn: [
    [305, 199, 4.7, 3.2],
    [336, 198, 2, 2],
  ],
  canopy: [
    [257.3, 218.7, 4.6, 3.57],
    [309.7, 224.6, 4.72, 3.56],
  ],
  burnish: [
    [261, 239, 12, 9.3],
    [368, 247.7, 11.6, 10.4],
  ],
  timber: [
    [277.5, 239.25, 4.06, 3.09],
    [323.3, 240.6, 4.06, 3.1],
  ],
  cascade: [
    [271.4, 245.2, 7.2, 11],
    [278.2, 132.3, 6.34, 10.29],
  ],
  shadowleaf: [
    [286.4, 232.9, 11.21, 9.32],
    [163.1, 237.5, 10.9, 9.23],
  ],
  moss: [
    [180, 124.2, 14.9, 11.42],
    [334.4, 120.6, 14.9, 10.7],
  ],
  thicket: [[359.3, 214.38, 4.77, 5.62]],
};
function swing(p, i, angle, amount) {
  const x = (p[i] + p[i + 6]) * 0.5,
    y = (p[i + 1] + p[i + 7]) * 0.5;
  const a = 2 * (angle - atan2(p[i + 7] - p[i + 1], p[i + 6] - p[i]));
  const t = amount * max(-0.54, min(0.54, 0.5 * atan2(sin(a), cos(a))));
  for (let k = 0; k < 8; k += 2) {
    const u = p[i + k] - x,
      v = p[i + k + 1] - y;
    p[i + k] = x + cos(t) * u - sin(t) * v;
    p[i + k + 1] = y + sin(t) * u + cos(t) * v;
  }
}

export function tintStudy(s, art, rgb) {
  const [, , w, h] = s.crop,
    sx = w / (art.w - 2 * art.margin),
    sy = h / (art.h - 2 * art.margin);
  const p = art.points;
  let first = 0;
  for (const { name, end } of art.layers) {
    const base = ['Base', 'Color', 'Glaze'].indexOf(name);
    const directed = name === 'Guide';
    for (let i = first * 11; i < end * 11; i += 11) {
      const x = (p[i] + p[i + 6]) * sx * 0.5,
        y = (p[i + 1] + p[i + 7]) * sy * 0.5;
      if (p[i + 10] === 3) {
        if (!directed && s.id === 'timber') p[i + 9] *= 1 - 0.41 * oval(x, y, 298, 239, 62, 31);
        continue;
      }
      const z = 4 * (max(0, min(w - 1, round(x))) + w * max(0, min(h - 1, round(y))));
      const r = rgb[z],
        g = rgb[z + 1],
        b = rgb[z + 2];
      const d = 1 - (0.31 * r + 0.58 * g + 0.11 * b) / 255;
      const plan = sculpt[s.id](x, y);
      const { skin, hair, eye, lip, shadow, neutral, rose, orbit = 0 } = plan;
      const noise = (0.5 + 0.5 * sin(i * 1.853)) * 0.5 + 0.5 * (0.5 + 0.5 * sin(i * 0.2367));
      const q = smooth((d - 0.41) / 0.4),
        red = smooth((r - g - 16) / 59),
        black = d > 0.76;
      let hue = p[i + 10],
        gain = 1;
      const pupil = min(...irises[s.id].map(([a, b, u, v]) => hypot((x - a) / u, (y - b) / v)));
      const low = s.id === 'thicket' || s.id === 'timber';
      if (plan.glass > 0.2 && r > g * 1.11) {
        hue = d < 0.24 ? 4 : d > 0.73 ? 0 : noise < 0.26 ? 6 : noise < 0.65 ? 7 : 8;
        gain = directed ? 0.98 : 0.93;
      } else if (pupil < 0.99) {
        const amber = s.id === 'burnish' || s.id === 'moss';
        hue =
          pupil < 0.53 || pupil > 0.86
            ? 2
            : s.id === 'cascade' || s.id === 'autumn'
              ? noise > 0.61
                ? 11
                : 1
              : amber
                ? noise < (s.id === 'moss' ? 0.21 : 0.32)
                  ? 19
                  : 0
                : neutral
                  ? 2
                  : 0;
        gain = pupil < 0.53 ? 1.2 : 0.95;
      } else if (plan.neutral) {
        hue = base === 0 ? 24 : d > 0.52 ? 2 : noise < 0.51 ? 24 : 1;
        gain = 0.78 + 0.28 * d;
      } else if (eye > 0.14 && !low) {
        hue = d < 0.33 ? 24 : base === 0 ? 21 : base === 1 ? 1 : base === 2 ? 0 : black ? 2 : 0;
        gain = (directed ? 0.93 : 0.86) * (1 - 0.25 * orbit);
      } else if (lip > 0.09 && r > g + 11 && !low) {
        hue = d > 0.68 ? 0 : noise < rose * red ? (base === 0 ? 9 : 8) : noise < 0.62 ? 23 : 21;
        gain = directed ? 0.64 : 0.77;
      } else if (low && skin > 0.06 && hair < 0.61) {
        const line = directed && d > 0.68;
        const depth = smooth((d - 0.59) / 0.36);
        hue = line
          ? 2
          : noise < 0.08
            ? 24
            : noise < 0.49 * depth
              ? 2
              : noise < 0.32 + 0.67 * depth
                ? 0
                : 21;
        gain = directed ? 0.9 : (s.id === 'timber' ? 1.25 : 1.01) - 0.19 * orbit;
        if (s.id === 'timber') {
          const ridge = oval(x, y, 298, 235, 47, 22);
          if (noise < ridge * (0.18 + 0.39 * depth) && d > 0.69) hue = 2;
          gain += 0.16 * ridge * d;
          if (
            (oval(x, y, 277.5, 239, 10.8, 4.3) > 0.3 || oval(x, y, 323.3, 240.2, 12.3, 4.4) > 0.3) &&
            !directed
          )
            gain *= 0.61;
          if (directed && d > 0.76 && ridge > 0.41) gain *= 1.06;
        }
        if (base >= 0) swing(p, i, plan.drift + base * 0.23 - 0.14, 0.44 * (1 - eye));
      } else if (skin > 0.12 && d < 0.87 && hair < 0.56) {
        const soft = base >= 0 ? (base === 1 ? 0.61 : base === 2 ? 0.31 : 0.79) : 0.07;
        if (!directed && base >= 0)
          swing(p, i, plan.drift + (base === 2 ? -0.43 : base === 1 ? 0.18 : 0), skin * soft);
        if (d > 0.71) hue = base === 0 ? 21 : noise < 0.5 ? 2 : 0;
        else if (base === 0) hue = noise < red * 0.61 ? 23 : plan.light;
        else if (base === 1) hue = noise < 0.16 ? 24 : noise < shadow ? 21 : 23;
        else if (base === 2) hue = noise < shadow * q ? 0 : noise < 0.67 ? 24 : 22;
        else
          hue =
            d < 0.18
              ? 23
              : noise < q * shadow
                ? 0
                : noise < 0.31
                  ? 24
                  : noise < 0.52 && s.id === 'moss'
                    ? 9
                    : 21;
        gain = (directed ? 0.71 : base === -1 ? 0.51 : 1.24) * (1 - 0.19 * orbit);
        if (s.id === 'canopy' && !directed) {
          const dose = d < 0.38 ? 0.79 : 1.21;
          gain *= dose;
          if (d > 0.46 && noise > 0.31) hue = noise > 0.76 ? 0 : 21;
        }
      } else if (hair > 0.28 && d > 0.34) {
        if (!directed) swing(p, i, plan.strands, 0.53 * hair);
        hue = black ? 2 : noise < 0.61 ? plan.base : plan.glaze;
        gain = 0.78 + 0.27 * d;
      } else if (g > r + 9 && g > b + 9) hue = noise > 0.5 ? plan.green : 18;
      else if (directed) hue = d > 0.58 ? 2 : d > 0.38 ? 0 : 24;
      if (s.id === 'canopy' && skin > 0.27 && d < 0.69 && lip < 0.07 && eye < 0.05) {
        if (base < 0 && !directed) gain *= 0.75;
        if (d > 0.44 && noise > 0.85) hue = 0;
      }
      if (s.id === 'aviators' && y > 271 && y < 291 && x > 148 && x < 181 && d < 0.31) gain *= 0.28;
      if (s.id === 'balustrade' && hair > 0.18 && x > 229) {
        hue =
          d > 0.63
            ? noise < 0.12
              ? 2
              : noise < 0.74
                ? 0
                : 21
            : noise < 0.12
              ? 22
              : noise < 0.54
                ? 21
                : 0;
        if (!directed && d > 0.52) gain *= 0.92;
      }
      if (s.id === 'balustrade' && skin < 0.15 && hair < 0.2 && x < 215) {
        const softened = 1 - smooth((x - 67) / 158);
        hue = noise < 0.37 ? 0 : noise > 0.69 ? 24 : 21;
        gain *= 1 - 0.36 * softened;
      }
      if (s.id === 'aviators' && plan.glass > 0.27 && r > 1.25 * g && d < 0.61) {
        hue = d < 0.21 ? 4 : d < 0.34 ? 6 : 7;
      }
      if (s.id === 'autumn' && skin > 0.21 && d < 0.39 && eye < 0.12 && lip < 0.16) gain *= 0.66;
      if (s.id === 'autumn' && lip > 0.15 && hue === 8 && noise > 0.38) hue = 22;
      if (directed && s.id === 'moss' && y > 259 && x < 246) gain *= 0.58;
      p[i + 10] = hue;
      p[i + 9] = min(1, p[i + 9] * gain);
    }
    first = end;
  }
  return art;
}
