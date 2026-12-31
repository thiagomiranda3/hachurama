import { contents } from './read-archive.mjs';
import assert from 'node:assert/strict';
import { createCanvas } from '@napi-rs/canvas';
import { swatch, w, h } from '../tests/warm-band.mjs';
export async function checkTones(page, ready, digest, save) {
  const canvas = createCanvas(w, h),
    g = canvas.getContext('2d'),
    source = g.createImageData(w, h);
  source.data.set(swatch());
  g.putImageData(source, 0, 0);
  await page.setInputFiles('#photo', {
    name: 'swatch.png',
    mimeType: 'image/png',
    buffer: canvas.toBuffer('image/png'),
  });
  await page.waitForSelector('#name[title="swatch.png"]');
  await page.selectOption('#quality', 'draft');
  await page.click('[data-scene="1"]');
  await ready();
  assert.ok(await page.isHidden('#lightTonesPanel'));
  await page.selectOption('#subject', 'person');
  await ready();
  assert.ok(await page.isVisible('#lightTonesPanel'));
  assert.ok(!(await page.isChecked('#lightTones')));
  const base = await digest();
  await page.check('#lightTones');
  await ready();
  const colored = await digest();
  assert.notEqual(base, colored);
  assert.match(await page.textContent('#lightTonesInfo'), /Compare/);
  const saved = JSON.parse(await save('parameters'));
  assert.equal(saved.settings.lightTones, true);
  const layer = '#layerList input[value="Midtones"]';
  if (!(await page.isVisible(layer))) await page.click('#layerPanel > summary');
  await page.uncheck(layer);
  assert.equal(await digest(), base);
  assert.match(await page.textContent('#lightTonesInfo'), /Show Midtones/);
  assert.deepEqual(JSON.parse(await save('parameters')).hidden, ['Midtones']);
  await page.check(layer);
  assert.equal(await digest(), colored);
  await page.click('#exportLayers');
  await page.waitForSelector('#saveInk:enabled');
  await page.selectOption('#inkSize', '1200');
  await page.waitForSelector('#saveInk:enabled');
  const xml = contents(await save('saveInk'))
    .get('stack.xml')
    .toString();
  assert.match(xml, /name="Midtones"/);
  assert.doesNotMatch(xml, /swatch|\.json/);
  await page.check('#expression');
  await ready();
  assert.ok(await page.isDisabled('#lightTones'));
  assert.ok(await page.isHidden(layer));
  assert.match(await page.textContent('#lightTonesInfo'), /Preserve expression/);
  await page.uncheck('#expression');
  await ready();
  assert.equal(await digest(), colored);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  if (process.env.SHOT)
    await page.screenshot({ path: process.env.SHOT + '.tones.png', fullPage: true });
  const restore = async (value) => {
    await page.setInputFiles('#recipe', {
      name: 'tones.json',
      mimeType: 'application/json',
      buffer: Buffer.from(
        JSON.stringify({ ...saved, settings: { ...saved.settings, lightTones: value } }),
      ),
    });
    await page.waitForFunction((v) => document.querySelector('#lightTones').checked === v, !!value);
    await ready();
  };
  await restore(undefined);
  assert.equal(await digest(), base);
  await restore(true);
  assert.equal(await digest(), colored);
  await page.selectOption('#style', 'sketch');
  await ready();
  assert.ok(await page.isHidden('#lightTonesPanel'));
  assert.ok(await page.isHidden(layer));
  await page.click('#reset');
  await ready();
}
