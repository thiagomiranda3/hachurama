import assert from 'node:assert/strict';
import { createCanvas } from '@napi-rs/canvas';

export async function checkSheet(page, save) {
  const canvas = createCanvas(700, 700),
    ctx = canvas.getContext('2d');
  ctx.fillStyle = '#dad9cf';
  ctx.fillRect(0, 0, 700, 700);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 700, 350);
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = '#253580';
  for (let x = 35; x < 650; x += 26) {
    ctx.beginPath();
    ctx.moveTo(x, 26);
    ctx.lineTo(x + 15, 664);
    ctx.stroke();
  }
  const input = { name: 'capture.png', mimeType: 'image/png', buffer: canvas.toBuffer('image/png') };
  await page.check('#correctScan');
  await page.setInputFiles('#scan', input);
  await page.waitForSelector('#pageDialog[open]');
  await page.selectOption('#pageFold', 'horizontal');
  await page.selectOption('#pageRatio', '1');
  const points = page.locator('#cornerHandles button');
  assert.equal(await page.locator('#cornerHandles button:visible').count(), 6);
  await points.nth(0).press('Shift+ArrowRight');
  assert.ok(await page.isVisible('#pageLens'));
  assert.match(await points.nth(0).getAttribute('title'), /1.4%/);
  await page.fill('#creaseRatio', '48');
  await page.fill('#creaseRatio', '50');
  await page.waitForSelector('#acceptSheet:enabled');
  assert.match(await page.textContent('#pageStatus'), /1400 × 1400/);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.click('#showProof');
  assert.ok(await page.isVisible('#scanProof'));
  assert.ok(!(await page.isVisible('#scanPhoto')));
  assert.ok(await page.locator('#pageDialog').evaluate((d) => d.scrollWidth === d.clientWidth));
  await page.click('#acceptSheet');
  await page.waitForSelector('#removeScan:enabled');
  const recipe = JSON.parse(await save('parameters'));
  assert.equal(recipe.gesture.samples, 1);
  assert.doesNotMatch(JSON.stringify(recipe), /capture\.png|corners|crease|data:image/);
  await page.setInputFiles('#scan', [input, input]);
  await page.waitForSelector('#acceptSheet:enabled');
  await page.click('#acceptSheet');
  await page.waitForFunction(() => document.querySelector('#pageNumber').textContent === 'Page 2 of 2');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#chooseScan:enabled');
  assert.deepEqual(JSON.parse(await save('parameters')).gesture, recipe.gesture);
  assert.equal(await page.locator('#scanProof').evaluate((c) => c.width), 1);
  await page.setViewportSize({ width: 1350, height: 840 });
  await page.uncheck('#correctScan');
  await page.click('#removeScan');
}
