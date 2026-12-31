import assert from 'node:assert/strict';
import { createCanvas } from '@napi-rs/canvas';
import { wall, w, h } from '../tests/patterns.mjs';

export async function checkPatterns(page, ready, digest, save) {
  const c = createCanvas(w, h),
    g = c.getContext('2d');
  const pixels = g.createImageData(w, h);
  pixels.data.set(wall());
  g.putImageData(pixels, 0, 0);
  await page.setInputFiles('#photo', {
    name: 'wheel.png',
    mimeType: 'image/png',
    buffer: c.toBuffer('image/png'),
  });
  await page.waitForSelector('#name[title="wheel.png"]');
  await page.selectOption('#quality', 'draft');
  assert.ok(await page.isHidden('#patternPanel'));
  await page.selectOption('#subject', 'vehicle');
  await page.click('#showWall');
  await ready();
  assert.equal(await page.inputValue('#pattern'), '0');
  const original = await digest();
  await page.fill('#pattern', '85');
  await ready();
  assert.equal(await page.textContent('#patternValue'), '85%');
  assert.match(await page.textContent('#patternInfo'), /strokes lightened.*Spokes/);
  const drawing = await digest();
  assert.notEqual(drawing, original);
  const layer = '#layerList input[value="Spokes"]';
  if (!(await page.isVisible(layer))) await page.click('#layerPanel > summary');
  await page.uncheck(layer);
  assert.match(await page.textContent('#patternInfo'), /Spokes are hidden/);
  const faded = await digest();
  assert.notEqual(faded, drawing);
  assert.notEqual(faded, original);
  const recipe = await save('parameters');
  assert.deepEqual(JSON.parse(recipe).hidden, ['Spokes']);
  assert.equal(JSON.parse(recipe).settings.pattern, 0.85);
  await page.check(layer);
  assert.equal(await digest(), drawing);
  await page.fill('#pattern', '0');
  await ready();
  assert.equal(await digest(), original);
  assert.ok(await page.isHidden(layer));
  await page.setInputFiles('#recipe', {
    name: 'walls.json',
    mimeType: 'application/json',
    buffer: recipe,
  });
  await page.waitForFunction(() => document.querySelector('#pattern').value === '85');
  await ready();
  assert.equal(await digest(), faded);
  await page.selectOption('#subject', 'architecture');
  await ready();
  assert.ok(await page.isVisible('#pattern'));
  assert.ok(await page.isHidden(layer));
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.selectOption('#subject', 'person');
  await ready();
  assert.ok(await page.isHidden('#patternPanel'));
  await page.click('#reset');
  await ready();
}
