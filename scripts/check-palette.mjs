import assert from 'node:assert/strict';

export async function checkPalette(page, ready, digest, save, baseline) {
  const before = JSON.parse(await save('parameters'));
  assert.equal(before.settings.pencilSet, 'original');
  delete before.settings.pencilSet;
  delete before.settings.colorIntensity;
  await page.selectOption('#pencilSet', 'extended');
  await ready();
  const extended = await digest();
  assert.notEqual(extended, baseline);
  const checkLabels = async (n) => {
    const bars = page.locator('#swatches span'),
      labels = page.locator('#pencilNames li');
    assert.equal(await bars.count(), n);
    assert.ok((await labels.count()) > 0);
    assert.equal(
      await page.textContent('#pencilCount'),
      (await labels.count()) + ' of ' + n + ' pencils in use',
    );
    assert.deepEqual(
      await labels.allTextContents(),
      (await page.getAttribute('#swatches', 'aria-label')).split(', '),
    );
    assert.ok(!(await labels.allTextContents()).includes('Paper'));
  };
  await page.click('#pencilCount');
  await checkLabels(48);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '.box.png', fullPage: true });
  await page.setViewportSize({ width: 360, height: 795 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  if (process.env.SHOT)
    await page.screenshot({ path: process.env.SHOT + '.box-mobile.png', fullPage: true });
  await page.setViewportSize({ width: 1350, height: 840 });
  await page.locator('#colorIntensity').press('Home');
  await ready();
  const muted = await digest();
  assert.notEqual(muted, extended);
  assert.equal(await page.textContent('#colorIntensityValue'), '0%');
  const p = JSON.parse(await save('parameters'));
  assert.equal(p.settings.pencilSet, 'extended');
  assert.equal(p.settings.colorIntensity, 0);
  assert.equal(p.settings.ink, before.settings.ink);
  assert.equal(p.strokes, before.strokes);
  await page.locator('#playback').evaluate((el) => (el.open = true));
  await page.fill('#position', '483');
  await page.fill('#position', '1000');
  assert.equal(await digest(), muted);
  await page.locator('#playback').evaluate((el) => (el.open = false));
  await page.click('#pinDrawing');
  await page.locator('#colorIntensity').press('End');
  await ready();
  assert.notEqual(await digest(), muted);
  assert.equal(await page.textContent('#colorIntensityValue'), '150%');
  await page.click('#studioSeries');
  assert.match(await page.textContent('#seriesLook'), /48 pencils/);
  await page.keyboard.press('Escape');
  await page.selectOption('#pencilSet', 'compact');
  await ready();
  await checkLabels(12);
  await page.click('#restoreDrawing');
  await ready();
  assert.equal(await digest(), muted);
  assert.equal(await page.inputValue('#colorIntensity'), '0');
  assert.equal(await page.inputValue('#pencilSet'), 'extended');
  await page.click('#removeDrawing');
  await page.locator('#usedPencils').evaluate((el) => (el.open = false));
  await page.setInputFiles('#recipe', {
    name: 'older.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(before)),
  });
  await page.waitForFunction(() => document.querySelector('#pencilSet').value === 'original');
  await ready();
  assert.equal(await page.inputValue('#colorIntensity'), '100');
  assert.equal(await digest(), baseline);
}
