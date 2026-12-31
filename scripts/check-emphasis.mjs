import assert from 'node:assert/strict';

// Use the generated pattern test card. Details and masks must work on an
// unseen input even if there is no facial pattern to protect.
export async function checkEmphasis(page, ready, digest, save) {
  await page.selectOption('#quality', 'draft');
  await page.selectOption('#subject', 'person');
  await page.click('#showEmphasis');
  await ready();
  assert.equal(await page.inputValue('#emphasis'), '0');
  const base = await digest();
  await page.evaluate(() => {
    const control = document.querySelector('#emphasis');
    control.value = '34';
    control.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector('#cancel').click();
  });
  await ready();
  assert.equal(await digest(), base);
  assert.equal(await page.inputValue('#emphasis'), '0');
  await page.fill('#emphasis', '56');
  await page.fill('#emphasis', '81');
  await ready();
  assert.equal(await page.textContent('#emphasisValue'), '81%');
  const changed = await digest();
  assert.notEqual(changed, base);
  await page.click('#aimEmphasis');
  assert.ok(await page.isHidden('#matteTools'));
  await page.focus('#focusArea');
  await page.keyboard.press('ArrowRight');
  await page.fill('#reach', '68');
  await page.click('#apply');
  await ready();
  assert.notEqual(await digest(), changed);
  const focused = await digest();
  const recipe = await save('parameters');
  const { settings } = JSON.parse(recipe);
  assert.equal(settings.scene, true);
  assert.equal(settings.emphasis, 0.81);
  assert.equal(settings.cx, 0.515);
  assert.equal(settings.reach, 0.68);
  await page.click('#aimEmphasis');
  await page.click('#center');
  await page.click('#apply');
  await ready();
  assert.equal(await digest(), changed);
  await page.check('#expression');
  await ready();
  assert.match(await page.textContent('#emphasisInfo'), /skipped/);
  await page.uncheck('#expression');
  await ready();
  assert.equal(await digest(), changed);
  await page.fill('#emphasis', '0');
  await ready();
  assert.equal(await digest(), base);
  await page.selectOption('#instrument', 'colored pencil');
  await ready();
  const color = await digest();
  await page.fill('#emphasis', '75');
  await ready();
  const marked = await digest();
  assert.notEqual(marked, color);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  if (process.env.SHOT)
    await page.screenshot({ path: process.env.SHOT + '.emphasis-mobile.png', fullPage: true });
  await page.setViewportSize({ width: 1350, height: 840 });
  if (process.env.SHOT)
    await page.screenshot({ path: process.env.SHOT + '.emphasis.png', fullPage: true });
  await page.locator('#playback').evaluate((el) => (el.open = true));
  for (const t of ['212', '651', '1000']) await page.fill('#position', t);
  assert.equal(await digest(), marked);
  await page.selectOption('#instrument', 'graphite');
  await ready();
  assert.ok(await page.isHidden('#emphasisPanel'));
  await page.setInputFiles('#recipe', {
    name: 'portrait.json',
    mimeType: 'application/json',
    buffer: recipe,
  });
  await page.waitForFunction(() => document.querySelector('#emphasis').value === '81');
  await ready();
  assert.equal(await page.inputValue('#instrument'), 'ballpoint');
  assert.equal(await digest(), focused);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.click('#reset');
  await ready();
}
