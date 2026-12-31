import { clamp } from './focus.ts';
import { fibers, paperFit, remaining, bearing, type Stock } from './fibers.ts';
import type { Lead } from './lead.ts';

const { floor, ceil, min, max, hypot, exp } = Math;

// Separate the material that can move under the next tip from bonded
// material. Mass is in relative optical units, elevation in micrometers.
// A tile is allocated the first time a point in it is touched.
class Patch {
  relief: Float32Array;
  work: Float32Array;
  dent: Float32Array;
  bonded: Float64Array;
  dust: Float64Array;
  color?: Float32Array;
  water?: Float32Array;
  constructor(count: number) {
    this.relief = new Float32Array(count).fill(NaN);
    this.work = new Float32Array(count);
    this.dent = new Float32Array(count);
    this.bonded = new Float64Array(count);
    this.dust = new Float64Array(count);
  }
}
type Options = {
  pitch?: number;
  tile?: number;
  seed?: number;
  angle?: number;
  stock?: Stock;
  origin?: [number, number];
};
export class Sheet {
  private field: ReturnType<typeof fibers>;
  private fit: ReturnType<typeof paperFit>;
  private patches = new Map<string, Patch>();
  private auxiliary = 0;
  private cached: Patch | null = null;
  private u = 0;
  private v = 0;
  pitch: number;
  tile: number;
  constructor({
    pitch = 0.025,
    tile = 64,
    seed = 9377,
    angle = 0,
    stock = 'printing',
    origin = [0, 0],
  }: Options = {}) {
    if (!(pitch > 0 && Number.isFinite(pitch)) || !Number.isInteger(tile) || tile < 1 || tile > 512)
      throw Error('Invalid paper size');
    const field = fibers(seed, angle);
    const [ox, oy] = origin;
    this.field = (x, y) => field(x + ox, y + oy);
    this.fit = paperFit(stock);
    this.pitch = pitch;
    this.tile = tile;
  }
  get bytes() {
    return this.patches.size * this.tile * this.tile * 28 + this.auxiliary;
  }
  private site(x: number, y: number) {
    const u = floor(x / this.tile),
      v = floor(y / this.tile);
    let p = this.cached;
    if (!p || u !== this.u || v !== this.v) {
      const k = u + ',' + v;
      p = this.patches.get(k) ?? null;
      if (!p) {
        p = new Patch(this.tile ** 2);
        this.patches.set(k, p);
      }
      this.cached = p;
      this.u = u;
      this.v = v;
    }
    const i = x - u * this.tile + (y - v * this.tile) * this.tile;
    if (Number.isNaN(p.relief[i]))
      p.relief[i] = this.field((x + 0.5) * this.pitch, (y + 0.5) * this.pitch);
    return { p, i };
  }
  // Optional channels are allocated per touched tile. Pigment stores
  // relative absorptance in linear red, green and blue light. Moisture
  // stores a fraction of pore capacity independently of material.
  stain(x: number, y: number, rgb: readonly [number, number, number], force: number, coverage = 1) {
    if (!(force > 0 && coverage > 0)) return 0;
    const { p, i } = this.site(x, y);
    if (!p.color) {
      p.color = new Float32Array(3 * this.tile * this.tile);
      this.auxiliary += p.color.byteLength;
    }
    const residual = remaining(this.fit, p.work[i]),
      f = clamp(force);
    const area = clamp(coverage) * bearing(p.relief[i], f, 1 - residual, p.dent[i]);
    const stuck = f * area * residual * 0.58;
    for (let k = 0; k < 3; k++) p.color[3 * i + k] += (1 - clamp(rgb[k])) * stuck;
    p.work[i] += clamp(coverage) * f ** 1.61 * 1.32;
    return stuck;
  }
  reflectance(x: number, y: number) {
    const { p, i } = this.site(x, y);
    const neutral = p.dust[i] + p.bonded[i];
    return [0, 1, 2].map((k) => exp(-neutral - (p.color?.[i * 3 + k] ?? 0)));
  }
  wet(x: number, y: number, dose: number) {
    const { p, i } = this.site(x, y);
    if (!p.water) {
      if (dose <= 0) return 0;
      p.water = new Float32Array(this.tile * this.tile);
      this.auxiliary += p.water.byteLength;
    }
    p.water[i] = clamp(p.water[i] + dose);
    return p.water[i];
  }
  read(x: number, y: number) {
    const { p, i } = this.site(x, y);
    const relief = remaining(this.fit, p.work[i]);
    const mass = p.bonded[i] + p.dust[i];
    return {
      mass,
      moisture: p.water?.[i] ?? 0,
      free: p.dust[i],
      dent: p.dent[i],
      polish: 1 - relief,
      height: this.fit.initial * (p.relief[i] * relief - 1.24 * p.dent[i]),
    };
  }
  // A fixed oblique light for the optional specular shoulder. The original
  // flat view is stable when only the light changes.
  darkness(x: number, y: number, sheen = 0) {
    const { mass, polish } = this.read(x, y);
    const matte = 1 - exp(-mass);
    return matte * (1 - 0.21 * clamp(sheen) * polish * matte * matte);
  }
  // Blind stylus leaves an indentation. Light pressure on a later pass can
  // then miss the channel even when graphite has been lifted from it.
  impress(x: number, y: number, force: number) {
    const { p, i } = this.site(x, y);
    const sink = clamp(force) ** 3;
    p.dent[i] += sink * (1 - p.dent[i]);
  }
  polish(x: number, y: number, force: number) {
    const { p, i } = this.site(x, y);
    const weight = clamp(force) ** 1.56;
    p.work[i] += weight * 6.8;
    const fixed = p.dust[i] * (1 - exp(-1.84 * weight));
    p.dust[i] -= fixed;
    p.bonded[i] += fixed;
  }
  deposit(x: number, y: number, point: Lead, pressure: number, area = 1, displaced = 0) {
    const { p, i } = this.site(x, y);
    const f = clamp(pressure),
      a = clamp(area);
    if (!(f > 0 && a > 0)) return 0;
    const raw = remaining(this.fit, p.work[i]);
    const seat = bearing(p.relief[i], f, 1 - raw, p.dent[i]);
    // Each pass has fewer open pores. Accumulation saturates smoothly
    // even at the edge of a heavily burnished patch.
    // Keep the pre-lift occupancy when a passing point carries loose
    // particles forward. Do not make extra space on the same pass.
    const vacancy = exp(-0.76 * (p.bonded[i] + p.dust[i] + displaced));
    const added = 0.52 * point.optical * f * seat * a * vacancy * raw;
    const powder = added * (0.31 - 0.21 * point.hardnessRatio) * raw;
    p.dust[i] += powder;
    p.bonded[i] += added - powder;
    // A broad burnishing stroke acts even inside a pale valley. On a
    // pencil pass part of the contact is local to the high fibers.
    const ratio = point.hardnessRatio;
    p.work[i] += a * (f / 0.83) ** 1.61 * (0.89 + 0.16 * seat) * (0.94 + 0.49 * ratio);
    p.dent[i] += (1 - p.dent[i]) * max(0, (f - 0.78) / 0.22) ** 2 * a * (0.029 + 0.19 * ratio);
    return added;
  }
  mass() {
    let total = 0;
    for (const p of this.patches.values()) {
      for (let k = 0; k < p.bonded.length; k++) total += p.dust[k] + p.bonded[k];
    }
    return total;
  }
  // A finite sweep in millimetres. Visit a site only once per pass even
  // for a wide tool. Fractional edge coverage uses a one-cell filter.
  sweep(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    radius: number,
    act: (x: number, y: number, f: number, t: number) => void,
  ) {
    const a = this.pitch,
      dx = x1 - x0,
      dy = y1 - y0,
      length2 = dx * dx + dy * dy;
    const b = radius + a * 0.5;
    const loX = floor((min(x0, x1) - b) / a),
      hiX = ceil((max(x0, x1) + b) / a);
    const loY = floor((min(y0, y1) - b) / a),
      hiY = ceil((max(y0, y1) + b) / a);
    for (let y = loY; y <= hiY; y++) {
      for (let x = loX; x <= hiX; x++) {
        const u = (x + 0.5) * a - x0,
          v = (y + 0.5) * a - y0;
        const t = length2 ? clamp((u * dx + v * dy) / length2) : 0;
        const r = hypot(u - dx * t, v - dy * t);
        if (r < b) act(x, y, clamp((b - r) / a), t);
      }
    }
  }
  // Pick up a controllable fraction from one cell. A sharp tip moves
  // surface dust. A soft tool can pick up some of the bonded layer too.
  lift(x: number, y: number, amount: number, grip = 0) {
    const { p, i } = this.site(x, y),
      a = clamp(amount);
    const loose = p.dust[i] * a,
      bound = p.bonded[i] * a * clamp(grip);
    p.dust[i] -= loose;
    p.bonded[i] -= bound;
    return loose + bound;
  }
  drop(x: number, y: number, amount: number) {
    const { p, i } = this.site(x, y);
    const fixed = amount * 0.44;
    p.bonded[i] += fixed;
    p.dust[i] += amount - fixed;
  }
  // Bilinear splatting with no clipping at the boundary of a tile.
  shift(x: number, y: number, amount: number) {
    const i = floor(x),
      j = floor(y),
      u = x - i,
      v = y - j;
    this.drop(i, j, amount * (1 - u) * (1 - v));
    this.drop(i + 1, j, amount * u * (1 - v));
    this.drop(i, j + 1, amount * (1 - u) * v);
    this.drop(i + 1, j + 1, amount * u * v);
  }
}
