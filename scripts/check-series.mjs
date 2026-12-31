import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { contents } from './read-archive.mjs';

export async function checkSeries(page, ready, digest, save) {
  const source = {
    name: 'same-name.png',
    mimeType: 'image/png',
    buffer: await readFile('public/chelsea.png'),
  };
  const broken = { ...source, buffer: Buffer.from('not a PNG') };
  await page.setInputFiles('#photo', source);
  await page.waitForSelector('#name[title="same-name.png"]');
  await ready();
  await page.selectOption('#quality', 'draft');
  await ready();
  const before = await digest();
  await page.click('#studioSeries');
  await page.setInputFiles('#seriesFiles', Array(13).fill(broken));
  await page.waitForFunction(() =>
    document.querySelector('#seriesStatus').textContent.includes('No files were added'),
  );
  assert.equal(await page.locator('#seriesList li').count(), 0);
  await page.setInputFiles('#seriesFiles', [broken, source, broken, source]);
  await page.click('#seriesList button');
  assert.equal(await page.locator('#seriesList li').count(), 3);
  await page.selectOption('#seriesSize', '1200');
  await page.click('#seriesRun');
  await page.click('#seriesStop');
  await page.waitForSelector('#seriesRun:visible');
  assert.equal(await page.textContent('#seriesRun'), 'Resume');
  assert.ok(await page.isDisabled('#seriesQuality'));
  await page.click('#seriesRun');
  await page.waitForSelector('#seriesSave:visible');
  assert.equal(await page.locator('#seriesList [data-state=done]').count(), 2);
  assert.equal(await page.locator('#seriesList [data-state=failed]').count(), 1);
  assert.equal(await page.locator('#seriesProgress').evaluate((e) => e.value), 3);
  assert.ok(await page.locator('#seriesDialog').evaluate((el) => el.scrollWidth <= el.clientWidth));
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '.series.png' });
  await page.mouse.click(1, 1);
  assert.ok(await page.isVisible('#seriesDialog'));
  const zip = contents(await save('seriesSave'));
  assert.deepEqual([...zip.keys()], ['01.png', '03.png']);
  assert.equal(zip.get('01.png').readUInt32BE(16), 1200);
  assert.ok(zip.get('01.png').equals(zip.get('03.png')));
  await page.check('#seriesRecipe');
  const config = contents(await save('seriesSave'))
    .get('Settings.json')
    .toString();
  assert.doesNotMatch(config, /same-name|File|name|\.png|gesture|penAmount/);
  assert.equal(JSON.parse(config).settings.quality, 'draft');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.querySelector('#seriesList').childElementCount === 0);
  assert.equal(await digest(), before);
  // A multi-file selection must enter the series without replacing the studio.
  await page.setInputFiles('#photo', [source, broken]);
  await page.waitForSelector('#seriesDialog[open]');
  assert.equal(await page.locator('#seriesList li').count(), 2);
  await page.click('#seriesRun');
  await page.click('#seriesDialog .close');
  await page.waitForFunction(() => document.querySelector('#seriesList').childElementCount === 0);
  await page.click('#studioSeries');
  assert.equal(await page.locator('#seriesList li').count(), 0);
  assert.ok(await page.isDisabled('#seriesRun'));
  await page.keyboard.press('Escape');
  assert.equal(await digest(), before);
}
