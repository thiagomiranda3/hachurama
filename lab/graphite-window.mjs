// Local contact model for comparing the graphite tools on actual paths.
// These high resolution patches are measurements. They are never embedded
// in the vector drawing, downloaded exports, or the public application.
import { strict as assert } from 'node:assert';
import { createCanvas } from '@napi-rs/canvas';
import { patchSuite, rasterize } from './material-window.mjs';
import { Sheet } from '../src/engine/tooth-map.ts';
import { Point } from '../src/engine/lead.ts';
import { Stump, smudge, knead } from '../src/engine/tooth-tools.ts';
import { settings } from './matching.mjs';

assert.equal(settings.instrument, 'graphite');
const { PI, min, max, sqrt, cos, sin, abs, ceil } = Math;
function proof({
  grade = '2B',
  wear,
  roll,
  push,
  press,
  sheen,
  polish,
  chip,
  protect,
  tool,
  angle = 0,
  stock,
  tile,
} = {}) {
  return (frame) => {
    const { w, h, pitch, X, Y } = frame;
    const paper = new Sheet({ pitch, seed: settings.seed, angle, stock, tile, origin: [X, Y] });
    let added = 0,
      lifted = 0,
      shifted = 0,
      carry = 0,
      skips = 0;
    let polished = false;
    const gesture = {
      x: w * pitch * 0.16,
      y: h * pitch * 0.56,
      u: w * pitch * 0.84,
      v: h * pitch * 0.45,
      pressure: 0.81,
      radius: h * pitch * 0.168,
    };
    function work() {
      paper.sweep(gesture.x, gesture.y, gesture.u, gesture.v, gesture.radius, (j, k, area) => {
        if (polish) paper.polish(j, k, area * 0.97);
        if (press) paper.impress(j, k, 0.99 * area);
      });
    }
    if (press) {
      gesture.radius = 0.092;
      work();
    }
    const strokes = rasterize(frame, {
      prepare(c) {
        if (polish && !polished && c.id > frame.curves.at(-1).id * 0.5) {
          work();
          polished = true;
        }
        const force = min(1, 0.23 + 0.85 * sqrt(c.alpha));
        const point = new Point(grade, max(0.014, c.radius), c.id ^ settings.seed);
        // Sharpen after 1.5 m of equivalent travel. Prior distance comes
        // from the full drawing even though this is a local observation.
        if (wear) point.advance(c.prior % 1500, 0.68);
        if (roll) point.turn(c.prior * 0.019);
        const n = ceil(c.length / 0.08) || 1;
        const gaps = chip
          ? Float32Array.from({ length: n }, () => {
              const d = point.continuity(c.length / n, force * 2.3, protect);
              skips += Number(d < 0.5);
              return d;
            })
          : null;
        const dust = [];
        return {
          radius(angle, t) {
            if (c.recovery) return c.radius;
            return roll ? point.contact(angle - 0.3 * t, 0.75) : point.radius;
          },
          hit(x, y, a, angle, t) {
            if (c.recovery) {
              lifted += paper.lift(x, y, a * c.alpha, 1);
              return;
            }
            const area = a * (gaps?.[min(n - 1, Math.floor(t * n))] ?? 1);
            const carried = push ? paper.lift(x, y, area * 0.69 * force) : 0;
            if (carried > 0) {
              const l = (min(0.95, c.length * (1 - t)) * force * point.radius) / pitch;
              dust.push([x + cos(angle) * l, y + sin(angle) * l, carried]);
            }
            added += paper.deposit(x, y, point.lead, force, area, carried);
          },
          end() {
            for (const [x, y, value] of dust) {
              paper.shift(x, y, value);
              shifted += value;
            }
          },
        };
      },
    });
    if (tool === 'smudge') shifted += smudge(paper, gesture);
    if (tool === 'stump') {
      const stump = new Stump();
      const t = stump.stroke(paper, gesture);
      shifted += t.release;
      carry = t.retained;
    }
    if (tool === 'eraser')
      lifted += knead(paper, w * pitch * 0.5, h * pitch * 0.5, min(w, h) * pitch * 0.19, 0.78);
    const end = paper.mass(),
      residual = abs(end + lifted + carry - added) / max(1, added);
    assert.ok(residual < 1e-9, 'Unbalanced graphite');
    const page = createCanvas(w, h),
      ctx = page.getContext('2d');
    const pixels = ctx.createImageData(w, h);
    for (let j = 0, i = 0; j < h; j++)
      for (let k = 0; k < w; k++, i += 4) {
        const mass = paper.darkness(k, j, sheen ? 1 : 0);
        pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = 255 - 241 * mass;
        pixels.data[i + 3] = 255;
      }
    ctx.putImageData(pixels, 0, 0);
    return {
      page,
      added,
      lifted,
      shifted,
      carry,
      hits: strokes.hits,
      storage: paper.bytes + strokes.bytes,
      skips,
      gestures: Number(!!(tool || press || polish)),
      relativeErrorInPartsPerBillion: residual * 1e9,
    };
  };
}
const plans = {
  Core: proof(),
  Seams: proof({ tile: 37 }),
  Fiber: proof({ angle: PI / 2 }),
  Kraft: proof({ stock: 'kraft' }),
  Hard: proof({ grade: '4H' }),
  Soft: proof({ grade: '6B' }),
  Worn: proof({ wear: true }),
  Rolled: proof({ wear: true, roll: true }),
  Groove: proof({ press: true }),
  Polish: proof({ polish: true }),
  Glint: proof({ sheen: true, polish: true }),
  Shift: proof({ push: true }),
  Rub: proof({ tool: 'smudge' }),
  Carry: proof({ tool: 'stump' }),
  Dab: proof({ tool: 'eraser' }),
  Chips: proof({ chip: true }),
  Guard: proof({ chip: true, protect: true }),
};
await patchSuite(process.argv[2], plans);
