// Clip a copy of the frozen stroke sequence to a physical inspection
// window. The reference crop is for measurement and rendering only.
// Keep the pressure and direction fields independent of window labels.
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { paint } from '../src/engine/render.ts';
import { inputFor, workspace, settings, digest } from './matching.mjs';
import { draw } from '../src/engine/draw.ts';
import { readFile, writeFile } from 'node:fs/promises';
import { strict as assert } from 'node:assert';
import { compact } from './registration.mjs';
const { min, max, ceil, round, hypot, sqrt, abs, floor } = Math;
const safe = (x, a, b) => min(b, max(a, x));
export function cropFrame(art, source, [x, y, a, b], W, H, pitch = 0.055) {
  const kx = (art.w - 2 * art.margin) / W,
    ky = (art.h - 2 * art.margin) / H;
  const mm = 245 / max(art.w, art.h),
    m = art.margin;
  const w = ceil((a * kx * mm) / pitch),
    h = ceil((b * ky * mm) / pitch);
  const from = (image, border) => {
    const g = createCanvas(w, h).getContext('2d');
    g.imageSmoothingQuality = 'high';
    const sx = border ? image.width / art.w : 1,
      sy = border ? image.height / art.h : 1;
    const rect = border
      ? [(m + kx * x) * sx, (m + ky * y) * sy, ((w * pitch) / mm) * sx, ((h * pitch) / mm) * sy]
      : [x, y, (w * pitch) / (kx * mm), (h * pitch) / (ky * mm)];
    g.drawImage(image, ...rect, 0, 0, w, h);
    return g.canvas;
  };
  const X = x * kx * mm,
    Y = y * ky * mm;
  const p = art.points,
    curves = [];
  let accumulated = 0;
  for (let i = 0; i < p.length; i += 11) {
    let left = Infinity,
      right = -Infinity,
      top = Infinity,
      bottom = -Infinity;
    const line = [];
    for (let k = 0; k < 8; k += 2) {
      const x = p[i + k] * mm - X,
        y = p[i + k + 1] * mm - Y;
      line.push(x, y);
      left = min(left, x);
      right = max(right, x);
      top = min(top, y);
      bottom = max(bottom, y);
    }
    const recovery = p[i + 10] === 3;
    const prior = accumulated,
      alpha = p[i + 9];
    if (!recovery) accumulated += hypot(line[6] - line[0], line[7] - line[1]) * sqrt(alpha);
    if (left > w * pitch + 1 || top > h * pitch + 1 || right < -1 || bottom < -1 || !alpha) continue;
    const length = hypot(line[6] - line[0], line[7] - line[1]);
    curves.push({
      line,
      recovery,
      alpha,
      radius: (mm * p[i + 8]) / 2,
      ink: p[i + 10],
      id: i / 11,
      prior,
      length,
    });
  }
  return { curves, w, h, pitch, mm, X, Y, from, source: from(source, false) };
}

// Use continuous coverage at each mark's caps and accumulate one contact
// per cell. A thin diagonal visits a narrow band instead of the entire
// chord's bounding box.
export function rasterize(frame, tool) {
  const { w, h, pitch, curves } = frame;
  const contact = new Float32Array(w * h),
    direction = new Float32Array(w * h);
  const ids = new Uint32Array(w * h);
  const frac = new Float32Array(w * h);
  let hits = 0;
  for (const c of curves) {
    const brush = tool.prepare(c);
    const p = c.line,
      parts = max(2, ceil(c.length / 0.31));
    let count = 0;
    let x = p[0],
      y = p[1];
    for (let n = 1; n <= parts; n++) {
      const t = n / parts,
        s = 1 - t;
      const u = s ** 3 * p[0] + 3 * s * s * t * p[2] + 3 * s * t * t * p[4] + t ** 3 * p[6];
      const v = s ** 3 * p[1] + 3 * s * s * t * p[3] + 3 * s * t * t * p[5] + t ** 3 * p[7];
      const dx = u - x,
        dy = v - y,
        len = max(1e-10, dx * dx + dy * dy);
      const angle = Math.atan2(dy, dx);
      const f = (n - 0.5) / parts;
      const width = brush.radius(angle, f) * (0.52 + 0.48 * Math.sin(Math.PI * f));
      const reach = width + 0.5 * pitch;
      const y0 = max(0, floor((min(y, v) - reach) / pitch)),
        y1 = min(h - 1, ceil((max(y, v) + reach) / pitch));
      const x0 = max(0, floor((min(x, u) - reach) / pitch)),
        x1 = min(w - 1, ceil((max(x, u) + reach) / pitch));
      for (let b = y0; b <= y1; b++)
        for (let a = x0; a <= x1; a++) {
          const A = (a + 0.5) * pitch - x,
            B = (b + 0.5) * pitch - y;
          const z = safe((A * dx + B * dy) / len, 0, 1);
          const dist2 = (A - dx * z) ** 2 + (B - dy * z) ** 2;
          if (dist2 >= reach * reach) continue;
          const depth = sqrt(dist2),
            index = a + b * w;
          const area = safe((reach - depth) / pitch, 0, 1);
          const touch = area * sqrt(max(0.06, 1 - 0.81 * (depth / max(0.001, width)) ** 2));
          if (touch <= contact[index]) continue;
          if (contact[index] === 0) ids[count++] = index;
          contact[index] = touch;
          direction[index] = angle;
          frac[index] = (n - 1 + z) / parts;
        }
      x = u;
      y = v;
    }
    for (let i = 0; i < count; i++) {
      const k = ids[i];
      brush.hit(k % w, floor(k / w), contact[k], direction[k], frac[k]);
      contact[k] = 0;
    }
    hits += count;
    brush.end?.();
  }
  return { hits, bytes: w * h * 16 };
}
function difference(reference, page) {
  const a = reference.data(),
    b = page.data();
  let v = 0,
    ink = 0,
    white = 0,
    detail = 0;
  for (let i = 1; i < a.length; i += 4) {
    v += abs(a[i] - b[i]);
    ink += 255 - b[i];
    if (b[i] > 247) white++;
    if (i > 4 && ((i - 1) / 4) % page.width) detail += abs(b[i] - b[i - 4]);
  }
  const n = a.length / 4;
  return {
    mae: v / (255 * n),
    value: ink / (255 * n),
    white: white / n,
    horizontal: detail / (255 * n),
  };
}

export async function patchSuite(label, plans, palette = 'black') {
  const { dir, records, manifest, finish } = await workspace(label);
  const base = process.env.REVIEW_PROOF;
  const path = JSON.parse(await readFile(base + '/proof.json'));
  assert.deepEqual(path.settings, settings);
  const keys = process.env.WINDOWS.split(',');
  assert.equal(keys.length, records.length);
  for (let i = 0; i < records.length; i++) {
    const s = records[i];
    const file = await readFile(base + '/' + s.id + '-proof.png');
    const frozen = path.studies.find((t) => t.id === s.id);
    assert.equal(digest(file), frozen.proofDigest);
    assert.equal(s.digest, frozen.digest);
    const { pixels, w, h, photo } = await inputFor(s);
    const art = draw(pixels, w, h, settings);
    assert.equal(frozen.count, art.count);
    const key = keys[i];
    const [x, y, a, b] = s.windows[key];
    const frame = cropFrame(art, photo, [x - s.crop[0], y - s.crop[1], a, b], w, h);
    const target = frame.from(await loadImage(file), true);
    const matched = createCanvas(1, 1);
    paint(matched, art, 2400, palette);
    const entry = {
      id: s.id,
      window: key,
      count: art.count,
      marks: frame.curves.length,
      width: frame.w,
      height: frame.h,
      pitch: frame.pitch,
      results: [],
    };
    for (const name of ['Photo', 'Study', 'Universal', ...Object.keys(plans)]) {
      const t = performance.now();
      const result =
        name === 'Study'
          ? { page: target }
          : name === 'Photo'
            ? { page: frame.source }
            : name === 'Universal'
              ? { page: frame.from(matched, true) }
              : plans[name](frame);
      const { page, ...extra } = result;
      const time = performance.now() - t;
      assert.ok(page.width === frame.w && page.height === frame.h);
      const png = page.toBuffer('image/png');
      await writeFile(dir + '/' + s.id + '-' + name + '.png', png);
      entry.results.push(
        compact({
          name,
          time,
          digest: digest(png),
          peak: process.resourceUsage().maxRSS,
          ...difference(target, page),
          ...extra,
        }),
      );
    }
    manifest.studies.push(entry);
    console.log(s.id, key, entry.marks, entry.width, entry.height);
  }
  await finish('patches');
}
