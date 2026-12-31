import assert from 'node:assert/strict';
import { createCanvas } from '@napi-rs/canvas';

export async function checkBackground(page, ready, digest, save) {
  await page.selectOption('#quality', 'draft');
  await page.selectOption('#subject', 'animal');
  await page.click('#keepFrame');
  await ready();
  const original = await digest();
  await page.fill('#quiet', '100');
  await ready();
  assert.match(await page.textContent('#quietInfo'), /Uncertain/);
  assert.equal(await digest(), original);
  const sample = createCanvas(252, 220);
  const c = sample.getContext('2d');
  c.fillStyle = '#243951';
  c.fillRect(0, 0, 252, 220);
  c.fillStyle = '#eee8c8';
  for (const [x, y, r] of [
    [116, 110, 74],
    [202, 104, 36],
  ]) {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }
  c.fillStyle = '#38272e';
  for (const x of [83, 142]) {
    c.beginPath();
    c.arc(x, 102, 8, 0, Math.PI * 2);
    c.fill();
  }
  await page.setInputFiles('#photo', {
    name: 'circles.png',
    mimeType: 'image/png',
    buffer: sample.toBuffer('image/png'),
  });
  await page.waitForSelector('#name[title="circles.png"]');
  await page.selectOption('#quality', 'draft');
  await page.selectOption('#subject', 'animal');
  await page.click('#keepFrame');
  await ready();
  const full = await digest();
  await page.fill('#quiet', '100');
  await ready();
  assert.match(await page.textContent('#quietInfo'), /Estimated/);
  assert.notEqual(await digest(), full);
  await page.click('#setSubject');
  await page.waitForSelector('#mattePreview:visible');
  assert.equal(
    await page.locator('#focusDialog').evaluate((el) => el.scrollWidth <= el.clientWidth),
    true,
  );
  await page.click('[data-hint="-1"]');
  const a = await page.locator('#focusImg').boundingBox();
  await page.mouse.click(a.x + a.width * 0.8, a.y + a.height * 0.47);
  await page.waitForSelector('#mattePreview:visible');
  assert.equal(await page.locator('#matteHints .suppress:not(.pending)').count(), 1);
  await page.click('[data-hint="1"]');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('#matteHints span:not(.pending)').count(), 2);
  await page.click('#undoHint');
  await page.waitForSelector('#mattePreview:visible');
  const estimate = (await page.textContent('#matteStatus')).match(/\d+%/)[0];
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '.focus.png' });
  await page.click('#apply');
  await ready();
  assert.ok((await page.textContent('#quietInfo')).includes(estimate));
  const quietOnly = await digest();
  await page.check('#fringe');
  await ready();
  assert.match(await page.textContent('#fringeInfo'), /Flyaways/);
  assert.notEqual(await digest(), quietOnly);
  const result = await digest(),
    settings = await save('parameters');
  const parsed = JSON.parse(settings);
  assert.equal(parsed.settings.backgroundHints.length, 1);
  assert.equal(parsed.settings.backgroundHints[0][2], -1);
  assert.equal(parsed.settings.quiet, 1);
  assert.ok(parsed.settings.fringe);
  await page.uncheck('#fringe');
  await ready();
  assert.equal(await digest(), quietOnly);
  await page.fill('#quiet', '0');
  await ready();
  assert.equal(await digest(), full);
  await page.setInputFiles('#recipe', {
    name: 'recipe.json',
    mimeType: 'application/json',
    buffer: settings,
  });
  await page.waitForFunction(() => document.querySelector('#quiet').value === '100');
  await ready();
  assert.ok(await page.isChecked('#fringe'));
  assert.equal(await digest(), result);
  await page.click('#setSubject');
  await page.click('#center');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.querySelector('#mattePreview').width === 1);
  assert.equal(await digest(), result);
  await page.click('#reset');
  await ready();
  assert.equal(await page.inputValue('#quiet'), '0');
}
