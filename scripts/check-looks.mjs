import assert from 'node:assert/strict';

export async function recordLook(page, digest, save) {
  const before = await digest();
  await page.click('#looks');
  const look = await save('saveLook');
  assert.ok(look.length < 4096);
  assert.doesNotMatch(
    look.toString(),
    /photo|webp|gesture|edits|hidden|samples|hint|pressure|penAmount|quality|width|height|original/i,
  );
  await page.waitForSelector('#lookPhoto:enabled');
  await page.click('#lookPhoto canvas');
  assert.equal(await page.getAttribute('#lookDetail', 'aria-pressed'), 'true');
  await page.click('#lookGallery button:nth-child(2):enabled');
  assert.ok(await page.isEnabled('#useLook'));
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.querySelector('#lookGallery').childElementCount === 0);
  assert.equal(await digest(), before);
  return look;
}

export async function checkLooks(page, ready, digest, save, look) {
  const file = (buffer) => ({ name: 'local.json', mimeType: 'application/json', buffer });
  const before = await digest();
  const target = JSON.parse(await save('parameters'));
  await page.click('#looks');
  await page.setInputFiles('#lookFiles', [file(look), file(Buffer.from('{}'))]);
  await page.waitForFunction(() =>
    document.querySelector('#lookStatus').textContent.includes('Choose'),
  );
  assert.equal(await page.locator('#lookGallery button').count(), 4);
  const another = JSON.parse(look);
  another.style.style = 'stipple';
  await page.setInputFiles('#lookFiles', [file(look), file(Buffer.from(JSON.stringify(another)))]);
  await page.waitForSelector('#lookGallery button:nth-child(5):enabled');
  assert.equal(await page.locator('#lookGallery button').count(), 6);
  assert.ok(await page.locator('#lookDialog').evaluate((el) => el.scrollWidth <= el.clientWidth));
  const thumbnail = await page.locator('#lookGallery button:first-child span').boundingBox();
  assert.ok(thumbnail.height >= 100, 'Draft previews must remain legible when more looks are added');
  await page.click('#lookGallery button:nth-child(4)');
  assert.equal(await digest(), before);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '.looks.png' });
  await page.click('#useLook');
  await ready();
  assert.notEqual(await digest(), before);
  const applied = JSON.parse(await save('parameters'));
  for (const key of ['edits', 'gesture', 'penAmount', 'hidden', 'box', 'analysis', 'original'])
    assert.deepEqual(applied[key], target[key], key);
  for (const key of ['quality', 'cx', 'cy', 'seed', 'scene', 'autoFrame', 'reach', 'backgroundHints'])
    assert.deepEqual(applied.settings[key], target.settings[key], key);
  for (const [key, value] of Object.entries(JSON.parse(look).style))
    assert.deepEqual(applied.settings[key], value, key);
  await page.click('#looks');
  assert.equal(await page.locator('#lookGallery button').count(), 6);
  assert.equal((await save('saveLook')).toString(), look.toString());
  await page.click('#forgetLooks');
  assert.equal(await page.locator('#lookGallery button').count(), 4);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.querySelector('#lookGallery').childElementCount === 0);
}
