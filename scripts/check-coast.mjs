import assert from 'node:assert/strict';
import { createCanvas } from '@napi-rs/canvas';
import { bands, w, h } from '../tests/waves.mjs';
export async function checkCoast(page, ready, digest, save) {
  const c = createCanvas(w, h);
  const ctx = c.getContext('2d');
  const photo = ctx.createImageData(w, h);
  photo.data.set(bands());
  ctx.putImageData(photo, 0, 0);
  await page.setInputFiles('#photo', {
    name: 'bands.png',
    mimeType: 'image/png',
    buffer: c.toBuffer('image/png'),
  });
  await page.waitForSelector('#name[title="bands.png"]');
  assert.ok(await page.isHidden('#coastPanel'));
  await page.selectOption('#quality', 'draft');
  await page.selectOption('#subject', 'landscape');
  await page.click('#showSea');
  await ready();
  const base = await digest();
  await page.check('#coast');
  await ready();
  assert.match(await page.textContent('#coastInfo'), /Horizon near 4[0-9]%/);
  const applied = await digest();
  assert.notEqual(base, applied);
  const recipe = await save('parameters');
  assert.ok(JSON.parse(recipe).settings.coast);
  await page.uncheck('#coast');
  await ready();
  assert.equal(await digest(), base);
  await page.setInputFiles('#recipe', {
    name: 'sea.json',
    mimeType: 'application/json',
    buffer: recipe,
  });
  await page.waitForSelector('#coast:checked');
  await ready();
  assert.equal(await digest(), applied);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.selectOption('#style', 'technical');
  assert.ok(await page.isHidden('#coastPanel'));
  await page.click('#reset');
  await ready();
}
