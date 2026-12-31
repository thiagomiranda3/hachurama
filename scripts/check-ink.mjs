import { contents } from './read-archive.mjs';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import assert from 'node:assert/strict';

export async function checkInk(page, ready, digest, save) {
  const original = await digest();
  await page.locator('#layerPanel').evaluate((el) => (el.open = true));
  const shadows = page.locator('#layerList input[value="Shadows"]');
  await shadows.uncheck();
  const subset = await digest();
  const open = async (name = 'exportInk') => {
    await page.click('#' + name);
    await page.waitForSelector('#saveInk:enabled');
  };
  await open();
  await page.selectOption('#inkSize', '1200');
  await page.click('[data-ground=dark]');
  assert.match(await page.textContent('#inkContrast'), /Low contrast/);
  assert.ok(await page.locator('#inkDialog').evaluate((el) => el.scrollWidth <= el.clientWidth));
  await page.click('[data-ground=white]');
  assert.equal(await page.getAttribute('[data-ground=white][aria-pressed]', 'aria-pressed'), 'true');
  const flat = await save('saveInk');
  const w = flat.readUInt32BE(16),
    h = flat.readUInt32BE(20);
  assert.equal(Math.max(w, h), 1200);
  assert.equal(flat[25], 6, 'RGBA');
  await open('exportLayers');
  assert.equal(await page.inputValue('#inkFormat'), 'ora');
  assert.doesNotMatch(await page.textContent('#inkLayers'), /Shadows/);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '.ink.png' });
  const entries = contents(await save('saveInk'));
  assert.equal(entries.get('mimetype').toString(), 'image/openraster');
  assert.ok(flat.equals(entries.get('mergedimage.png')));
  const xml = entries.get('stack.xml').toString();
  assert.doesNotMatch(xml, /Shadows|\.jpg|\.json|\.webp/);
  const sources = [...xml.matchAll(/src="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(sources.length >= 2);
  await open();
  await page.selectOption('#inkFormat', 'zip');
  const zip = contents(await save('saveInk'));
  assert.ok(flat.equals(zip.get('Ink.png')));
  const files = [...zip.keys()].filter((name) => name.startsWith('Layers/')).sort();
  assert.equal(files.length, sources.length);
  const back = createCanvas(w, h).getContext('2d'),
    over = createCanvas(w, h).getContext('2d');
  back.drawImage(await loadImage(flat), 0, 0);
  assert.equal(back.getImageData(0, 0, 1, 1).data[3], 0);
  for (const [k, src] of sources.reverse().entries()) {
    const bytes = entries.get(src);
    assert.ok(bytes.equals(zip.get(files[k])));
    over.drawImage(await loadImage(bytes), 0, 0);
  }
  const a = back.getImageData(0, 0, w, h).data,
    b = over.getImageData(0, 0, w, h).data;
  let error = 0,
    mass = 0;
  for (let k = 3; k < a.length; k += 4) {
    mass += a[k];
    error += Math.abs(a[k] - b[k]);
  }
  assert.ok(error / mass < 0.035, 'Reassembled layer alpha');
  assert.equal(await digest(), subset);
  await shadows.check();
  await ready();
  assert.equal(await digest(), original);
}
