import { createCanvas } from '@napi-rs/canvas';
import assert from 'node:assert/strict';
import { paint, svg } from '../src/engine/render.ts';
import { specimen } from './ink-proof.mjs';

// The browser and the native SVG decoder have different pattern engines.
// Check a small public test card, even when testing the published studio.
export async function verifyInk(page) {
  for (const [nib, palette] of [
    ['graphite', 'black'],
    ['fountain', 'black'],
    ['graphite', { ink: '#ffe7b2', paper: '#263247' }],
    ['fountain', { ink: '#121b64', paper: '#fff1d4' }],
    ['ballpoint', { ink: '#ffffff', paper: '#121b64' }],
  ]) {
    const art = specimen(nib);
    const preview = createCanvas(1, 1);
    paint(preview, art, 260, palette);
    const vector = svg(art, palette, true).replace(
      'width="26" height="26"',
      'width="260" height="260"',
    );
    const score = await page.evaluate(
      async ([png, source]) => {
        const decode = async (url) => {
          const image = new Image();
          image.src = url;
          await image.decode();
          const canvas = document.createElement('canvas');
          canvas.width = canvas.height = 260;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(image, 0, 0);
          return ctx.getImageData(0, 0, 260, 260).data;
        };
        const reference = await decode(png),
          sample = await decode('data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(source));
        let error = 0,
          total = 0,
          amount = 0;
        for (let i = 0; i < reference.length; i += 4) {
          error += Math.abs(reference[i] - sample[i]);
          amount += Math.abs(reference[0] - sample[i]);
          total += Math.abs(reference[0] - reference[i]);
        }
        if (reference[0] !== sample[0]) throw Error('Mismatch on blank paper.');
        return { error: error / total, mass: Math.abs(1 - amount / total) };
      },
      [preview.toDataURL('image/png'), vector],
    );
    console.log(nib, palette, 'browser SVG', score);
    assert.ok(score.error < 0.06 && score.mass < 0.03, nib + ' paper pattern');
  }
}
