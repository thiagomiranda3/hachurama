import { createCanvas, loadImage } from '@napi-rs/canvas';
import { gradeCard } from './grade-sample.mjs';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { strict as assert } from 'node:assert';
import { average, compact } from './registration.mjs';

export async function readings() {
  const data = await readFile(gradeCard.file);
  assert.equal(createHash('sha256').update(data).digest('hex'), gradeCard.digest);
  const photo = await loadImage(data);
  const g = createCanvas(photo.width, photo.height).getContext('2d');
  g.fillStyle = 'white';
  g.fillRect(0, 0, photo.width, photo.height);
  g.drawImage(photo, 0, 0);
  const names = '9B 8B 7B 6B 5B 4B 3B 2B B HB F H 2H 3H 4H 5H 6H 7H 8H 9H'.split(' ');
  return names
    .map((name, j) => {
      const x = 64 + 113 * Math.floor(j / 10),
        y = 34 + (j % 10) * 35;
      const strips = [];
      for (let k = 0; k < 6; k++) {
        const { data: r } = g.getImageData(x + 5 * k, y, 5, 20),
          scores = [];
        for (let i = 0; i < r.length; i += 4)
          scores.push(1 - (0.2126 * r[i] + 0.7152 * r[i + 1] + 0.0722 * r[i + 2]) / 255);
        const mean = average(scores),
          sd = Math.sqrt(average(scores.map((v) => (v - mean) ** 2)));
        strips.push({ mean, sd, white: average(scores.map((v) => +(v < 0.06))) });
      }
      return { name, strips };
    })
    .reverse();
}

// Adjacent grades can overlap. Fit a non-decreasing trend, retaining
// every raw reading for comparison and the lighter strips for validation.
export function monotone(values) {
  const groups = [];
  for (const v of values) {
    groups.push([v]);
    while (groups.length > 1 && average(groups.at(-2)) > average(groups.at(-1))) {
      const tail = groups.pop();
      groups.at(-1).push(...tail);
    }
  }
  return groups.flatMap((group) => group.map(() => average(group)));
}
export async function scale() {
  const samples = await readings();
  const high = monotone(samples.map((s) => average(s.strips.slice(0, 2).map((s) => s.mean))));
  return compact({ names: samples.map((s) => s.name), high, samples });
}
