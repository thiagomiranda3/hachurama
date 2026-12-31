// Same frozen geometry and pressure in all variants. Re-evaluate color
// against the directed drawing and the input photograph independently.
import { strict as assert } from 'node:assert';
import { createCanvas } from '@napi-rs/canvas';
import { compare } from './proof-suite.mjs';
import { route } from './registration.mjs';
import { paletteDetails } from './palette-details.mjs';
import { pigmentErrors } from './color-distance.mjs';
import { recolor } from '../src/engine/recolor.ts';
import { pencilBox } from '../src/engine/pencil-box.ts';
import { draw } from '../src/engine/draw.ts';
const configs = {
  RGB2: ['studio', { slots: 2, metric: 'rgb', weight: 0 }],
  OK2: ['studio', { slots: 2, weight: 0 }],
  OK3: ['studio', { weight: 0 }],
  OK5: ['studio', { slots: 5, weight: 0 }],
  Compact: ['compact', {}],
  Studio: ['studio', {}],
  Many: ['studio', { slots: 5 }],
  Extended: ['extended', {}],
  Wide: ['extended', { slots: 5 }],
  NoAccent: ['extended', { accent: 0, suppress: 0 }],
  Tiny: ['extended', { accent: 1.1, suppress: 0.21 }],
  NoShield: ['extended', { shade: 0, rim: 0 }],
};
const variants = Object.fromEntries(
  Object.entries(configs).map(([name, [pencilSet, config]]) => [
    name,
    ({ w, h, pixels, settings, base }) => {
      const art = { ...base, points: base.points.slice() };
      const stats = recolor(art, pixels, w, h, { ...settings, pencilSet }, config);
      return { art, stats };
    },
  ]),
);
function prepare(input) {
  const { w, h, pixels } = input;
  const c = createCanvas(w, h).getContext('2d');
  const data = c.createImageData(w, h);
  data.data.set(pixels);
  c.putImageData(data, 0, 0);
  return c.canvas;
}
function measure({ s, input, name, trial, reference, page, shared }) {
  const { art } = trial,
    base = input.base.points,
    p = art.points;
  let previous = -1,
    switches = 0;
  const usage = Array(pencilBox(art.pencilSet).length).fill(0);
  for (let j = 0; j < p.length; j += 11) {
    for (let k = 0; k < 10; k++)
      if (p[j + k] !== base[j + k]) throw Error('Changed geometry or pressure');
    assert.equal(p[j + 10] === 3, base[j + 10] === 3);
    const id = p[j + 10];
    if (id === 3) continue;
    assert.ok(Number.isInteger(id) && id >= 0 && id < usage.length);
    usage[id]++;
    switches += Number(previous >= 0 && previous !== id);
    previous = id;
  }
  let ms;
  if (process.env.FULL_MIX === '1' && ['Compact', 'Studio', 'Extended'].includes(name)) {
    const t = performance.now();
    const actual = draw(input.pixels, input.w, input.h, {
      ...input.settings,
      pencilSet: art.pencilSet,
    });
    ms = performance.now() - t;
    assert.deepEqual(actual.points, p);
  }
  return {
    usage,
    details: paletteDetails(s, art, page, reference, shared),
    pencils: usage.filter(Boolean).length,
    switches,
    route: route(art),
    ms,
    colors: pigmentErrors(s, art, page, reference, shared),
  };
}
await compare(process.argv[2], variants, prepare, { measure });
