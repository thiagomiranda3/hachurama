import assert from 'node:assert/strict';
import { createCanvas } from '@napi-rs/canvas';
import { pot } from '../lab/round-targets.mjs';

export async function checkForm(page, ready, digest, save) {
  const { w, h, data } = pot(),
    canvas = createCanvas(w, h),
    g = canvas.getContext('2d');
  const pixels = g.createImageData(w, h);
  pixels.data.set(data);
  g.putImageData(pixels, 0, 0);
  await page.setInputFiles('#photo', {
    name: 'ceramic.png',
    mimeType: 'image/png',
    buffer: canvas.toBuffer('image/png'),
  });
  await page.waitForSelector('#name[title="ceramic.png"]');
  await ready();
  await page.selectOption('#quality', 'draft');
  await page.selectOption('#subject', 'universal');
  await page.click('#scenes [data-scene="1"]');
  await ready();
  assert.equal(await page.inputValue('#form'), 'off');
  const base = await digest();
  await page.selectOption('#form', 'vessels');
  await ready();
  assert.match(await page.textContent('#formInfo'), /moved to the vessel/);
  const vessel = await digest();
  assert.notEqual(vessel, base);
  const recipe = await save('parameters');
  assert.equal(JSON.parse(recipe).settings.form, 'vessels');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  if (process.env.SHOT)
    await page.screenshot({ path: process.env.SHOT + '.form-mobile.png', fullPage: true });
  await page.locator('#playback').evaluate((el) => (el.open = true));
  for (const at of ['410', '739', '1000']) await page.fill('#position', at);
  assert.equal(await digest(), vessel);
  await page.selectOption('#form', 'hands');
  await ready();
  assert.match(await page.textContent('#formInfo'), /Softer pressure/);
  assert.notEqual(await digest(), base);
  await page.setViewportSize({ width: 1350, height: 840 });
  await page.selectOption('#form', 'off');
  await ready();
  assert.equal(await digest(), base);
  await page.setInputFiles('#recipe', {
    name: 'shape.json',
    mimeType: 'application/json',
    buffer: recipe,
  });
  await page.waitForFunction(() => document.querySelector('#form').value === 'vessels');
  await ready();
  assert.equal(await digest(), vessel);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '.form.png', fullPage: true });
  await page.selectOption('#instrument', 'graphite');
  await ready();
  assert.ok(await page.isHidden('#formPanel'));
  await page.check('#natural');
  await ready();
  const soft = await digest();
  await page.selectOption('#pencilSurface', 'open');
  await ready();
  assert.notEqual(await digest(), soft);
  await page.selectOption('#pencilSurface', 'off');
  await ready();
  assert.equal(await digest(), soft);
  await page.uncheck('#natural');
  await ready();
  assert.ok(await page.isHidden('#pencilSurfacePanel'));
  await page.setViewportSize({ width: 375, height: 812 });
  await page.click('#reset');
  await ready();
}
