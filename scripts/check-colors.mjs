import assert from 'node:assert/strict';
import { loadImage, createCanvas } from '@napi-rs/canvas';

export async function checkColors(page, ready, digest, save) {
  const original = await digest();
  const settings = await save('parameters');
  const vector = await save('svg');
  const pathData = (data) =>
    data
      .toString()
      .split('<defs>')[0]
      .match(/ d="[^"]*"/g);
  await page.locator('#colorPanel').evaluate((el) => (el.open = true));
  await page.click('[data-stock="#fff1d4"]');
  assert.notEqual(await digest(), original);
  await page.click('#swapInk');
  async function paper(value) {
    await page.fill('#paperHex', value);
    await page.press('#paperHex', 'Enter');
  }
  await paper('#fff1d4');
  assert.match(await page.textContent('#paletteHint'), /Low contrast/);
  await paper('zzzzzz');
  assert.equal(await page.getAttribute('#paperHex', 'aria-invalid'), 'true');
  await paper('243553');
  assert.equal(await page.inputValue('#paperColor'), '#243553');
  assert.equal(await page.inputValue('#customInk'), '#fff1d4');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const final = await digest();
  const background = [36, 53, 83, 255];
  assert.deepEqual(
    await page
      .locator('#picture')
      .evaluate((c) => Array.from(c.getContext('2d').getImageData(0, 0, 1, 1).data)),
    background,
  );
  const image = await loadImage(await save('png')),
    ctx = createCanvas(1, 1).getContext('2d');
  ctx.drawImage(image, 0, 0);
  assert.deepEqual([...ctx.getImageData(0, 0, 1, 1).data], background);
  const tinted = await save('svg');
  assert.ok(tinted.includes('fill="#243553"'));
  assert.deepEqual(pathData(tinted), pathData(vector));
  await page.locator('#playback').evaluate((el) => (el.open = true));
  for (const value of ['350', '690', '1000']) await page.fill('#position', value);
  assert.equal(await digest(), final);
  const custom = await save('parameters');
  const pair = { ink: '#fff1d4', paper: '#243553' };
  assert.deepEqual(JSON.parse(custom).settings.color, pair);
  await page.click('#looks');
  assert.deepEqual(JSON.parse(await save('saveLook')).color, pair);
  await page.keyboard.press('Escape');
  for (const [buffer, paperColor, expected] of [
    [settings, '#ffffff', original],
    [custom, '#243553', final],
  ]) {
    await page.setInputFiles('#recipe', { name: 'color.json', mimeType: 'application/json', buffer });
    await page.waitForFunction(
      (value) => document.querySelector('#paperColor').value === value,
      paperColor,
    );
    await ready();
    assert.equal(await digest(), expected);
  }
}
