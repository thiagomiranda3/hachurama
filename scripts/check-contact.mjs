import { createCanvas } from '@napi-rs/canvas';
import assert from 'node:assert/strict';

function lineSheet(pixelsPerMm) {
  const w = 40 * pixelsPerMm,
    h = 12 * pixelsPerMm;
  const c = createCanvas(w, h),
    ctx = c.getContext('2d');
  ctx.fillStyle = '#f8f8f8';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#173365';
  for (const y of [2, 5, 9]) ctx.fillRect(30, y * pixelsPerMm, w - 60, pixelsPerMm * 0.6);
  return { name: 'straight-lines.png', mimeType: 'image/png', buffer: c.toBuffer('image/png') };
}

export async function checkContact(page, ready, digest, save) {
  await page.click('#reset');
  await page.selectOption('#quality', 'draft');
  await ready();
  await page.locator('#samplePen').evaluate((el) => (el.open = true));
  await page.uncheck('#correctScan');
  const original = await digest();
  const scan = lineSheet(20);
  await page.selectOption('#scanScale', 'dpi');
  await page.fill('#scanDensity', '508');
  await page.setInputFiles('#scan', scan);
  await page.waitForSelector('#contactPanel');
  await ready();
  const pen = JSON.parse(await save('savePen'));
  assert.equal(pen.version, 2);
  assert.equal(pen.gesture.samples, 1);
  assert.ok(Math.abs(pen.gesture.contact.widthMm[1] - 0.6) < 0.01);
  assert.doesNotMatch(JSON.stringify(pen), /dpi|widthOf|scale|straight-lines|pixel|file/i);
  const steady = await digest();
  assert.notEqual(steady, original);
  await page.fill('#stiffness', '0');
  assert.notEqual(await digest(), steady);
  await page.fill('#deposit', '45');
  const mixed = await digest(),
    stored = await save('savePen');
  const {
    gesture: { contact },
  } = JSON.parse(stored);
  assert.equal(contact.stiffness, 0);
  assert.equal(contact.deposit, 45);
  await page.fill('#penAmount', '0');
  assert.equal(await digest(), original);
  await page.setInputFiles('#penFile', {
    name: 'contact.json',
    mimeType: 'application/json',
    buffer: stored,
  });
  await page.waitForFunction(() => document.querySelector('#penAmount').value === '100');
  assert.equal(await digest(), mixed);
  await page.check('#correctScan');
  assert.equal(await page.inputValue('#scanScale'), 'mm');
  await page.fill('#scanDensity', '40');
  await page.setInputFiles('#scan', scan);
  await page.waitForSelector('#acceptSheet:enabled');
  await page.click('#acceptSheet');
  await page.waitForSelector('#chooseScan:enabled');
  const corrected = JSON.parse(await save('savePen'));
  assert.equal(corrected.gesture.contact.deposit, 100);
  assert.ok(Math.abs(corrected.gesture.contact.widthMm[1] - 0.6) < 0.02);
  await page.uncheck('#correctScan');
  await page.fill('#scanDensity', '40');
  await page.setInputFiles('#scan', [scan, lineSheet(10)]);
  await page.waitForFunction(() =>
    document.querySelector('#penInfo').textContent.startsWith('2 scans'),
  );
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.equal(await page.locator('#penTable tbody tr').count(), 2);
  const pair = await save('savePen');
  assert.ok(Math.abs(JSON.parse(pair).gesture.contact.widthMm[1] - 0.6) < 0.01);
  if (process.env.SHOT) {
    await page.locator('#penTools').evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await page.screenshot({ path: process.env.SHOT + '.contact.png' });
  }
  await page.fill('#scanDensity', '400');
  await page.setInputFiles('#scan', scan);
  await page.waitForFunction(() =>
    document.querySelector('#alert').textContent.includes('Insufficient resolution'),
  );
  assert.ok((await save('savePen')).equals(pair));
  await page.click('#removeScan');
  assert.equal(await digest(), original);
}
