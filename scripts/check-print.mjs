import { inflateSync } from 'node:zlib';
import assert from 'node:assert/strict';

function content(file) {
  const info = file.toString('latin1');
  const parts = info.split('4 0 obj\n')[1];
  const start = parts.indexOf('stream\n') + 7;
  const size = Number(parts.match(/\/Length (\d+)/)[1]);
  const bytes = Buffer.from(parts.slice(start, start + size), 'latin1');
  return (parts.includes('/FlateDecode') ? inflateSync(bytes) : bytes).toString('ascii');
}
export async function checkPrint(page, ready, digest, save) {
  const sheet = page.locator('#printDialog');
  const original = await digest();
  await page.click('#pdf');
  assert.ok(await sheet.isVisible());
  assert.equal(await page.inputValue('#printFit'), 'contain');
  assert.match(await page.textContent('#printMeasures'), /210|297/);
  await page.fill('#printMargin', '110');
  assert.ok(await page.isDisabled('#savePDF'));
  await page.fill('#printMargin', '12.7');
  await page.selectOption('#printOrientation', 'portrait');
  await page.selectOption('#printSize', 'Letter');
  await page.selectOption('#printFit', 'cover');
  assert.ok(await page.isVisible('#trimControl'));
  const preview = () => page.locator('#pageCanvas').evaluate((c) => c.toDataURL());
  const centered = await preview();
  await page.fill('#printPosition', '77');
  assert.notEqual(await preview(), centered);
  assert.match(await page.textContent('#printHint'), /Clipped strokes remain/);
  assert.equal(
    await page.textContent('#printMeasures'),
    '215.9 × 279.4 mm sheet · 190.5 × 254 mm artwork',
  );
  assert.ok(await sheet.evaluate((el) => el.scrollWidth <= el.clientWidth));
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '.print.png' });
  await page.click('#printCancel');
  assert.equal(original, await digest());
  const panel = page.locator('#layerPanel');
  await panel.evaluate((el) => (el.open = true));
  const shadows = page.locator('#layerList input[value="Shadows"]');
  await shadows.uncheck();
  await ready();
  const recipe = JSON.parse(await save('parameters'));
  assert.ok(recipe.hidden.includes('Shadows'));
  await page.locator('#playback').evaluate((el) => (el.open = true));
  await page.fill('#position', '143');
  const partial = await digest();
  await page.click('#pdf');
  assert.equal(await page.inputValue('#printFit'), 'contain');
  await page.selectOption('#printFit', 'cover');
  const pdf = await save('savePDF');
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
  const head = pdf.subarray(0, 800).toString();
  assert.match(head, /\/MediaBox \[0 0 612 792\] \/ArtBox \[36 36 576 756\]/);
  const stream = content(pdf);
  assert.equal(stream.match(/ c f\n/g).length, recipe.strokes);
  assert.equal(await page.inputValue('#position'), '143');
  assert.equal(partial, await digest());
  assert.ok(await sheet.isHidden());
  await page.fill('#position', '1000');
  await shadows.check();
  await ready();
  assert.equal(original, await digest());
}
