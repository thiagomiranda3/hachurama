// Recover the established color proofs independently of the automatic
// pigment solver. Keep every directed guide. Only resample the three
// translucent layers, with proportional quotas and opacity compensation.
import assert from 'node:assert/strict';
import { proof } from './pencil-proof.mjs';

export function budgeted(study, target, pixels, settings, draw) {
  const [, , w, h] = study.crop;
  const original = draw(pixels, w, h, { ...settings, instrument: 'ballpoint' });
  assert.deepEqual(original.box, target.box);
  const art = proof(study, original, pixels, settings.seed);
  const L = art.layers;
  const originalColor = L[2].end,
    structure = art.count - originalColor;
  const count = target.count - structure;
  assert.ok(originalColor > 0 && count > 0);
  const p = new Float32Array(target.points.length);
  const layers = [];
  let start = 0,
    end = 0;
  for (const layer of L.slice(0, 3)) {
    const from = start,
      to = layer.end;
    const n = to - from,
      m = Math.round((to * count) / originalColor) - end;
    for (let j = 0; j < m; j++) {
      const id = from + Math.floor(((j + 0.5) * n) / m),
        i = id * 11;
      p.set(art.points.subarray(i, i + 11), end * 11);
      // Repeated passes should not deepen a tone. If the requested count
      // is lower, preserve a layer's approximate optical thickness.
      p[end * 11 + 9] = 1 - (1 - p[end * 11 + 9]) ** (n / m);
      end++;
    }
    layers.push({ name: layer.name, end });
    start = to;
  }
  p.set(art.points.subarray(originalColor * 11), end * 11);
  end += structure;
  assert.equal(end, target.count);
  layers.push({ name: 'Structure', end: end - study.guides.length }, { name: 'Guide', end });
  return { ...art, points: p, layers, count: end, toneMix: undefined, tipPressure: undefined };
}
