import assert from 'node:assert/strict';

export async function checkInspection(page, ready, digest) {
  const current = await digest();
  await page.fill('#position', '200');
  await page.click('#pinDrawing');
  await page.fill('#position', '1000');
  assert.equal(await digest(), current);
  await page.click('[data-color="sepia"]');
  await page.fill('#penAmount', '0');
  assert.notEqual(await digest(), current);
  await page.click('#inspect');
  await page.waitForSelector('#proofDialog[open]');
  assert.equal(await page.getAttribute('#usePin', 'aria-pressed'), 'true');
  const pixels = () => page.locator('#proofCanvas').evaluate((el) => el.toDataURL());
  const start = await pixels();
  await page.locator('#divider').press('End');
  await page.waitForSelector('#divider[aria-valuenow="100"]');
  assert.ok((await pixels()) !== start);
  await page.click('#usePhoto');
  await page.locator('#divider').press('Home');
  await page.waitForSelector('#divider[aria-valuenow="0"]');
  assert.ok((await pixels()) !== start);
  const stage = await page.locator('#proofStage').boundingBox();
  await page.mouse.click(stage.x + 0.42 * stage.width, stage.y + 0.42 * stage.height);
  await page.waitForFunction(
    () => Math.abs(Number(document.querySelector('#divider').getAttribute('aria-valuenow')) - 42) < 0.5,
  );
  await page.click('#proofMore');
  await page.waitForFunction(() => document.querySelector('#proofScale').textContent === '1.6×');
  const zoomed = await pixels();
  await page.locator('#divider').press('Shift+ArrowRight');
  await page.waitForFunction(
    (previous) => document.querySelector('#proofCanvas').toDataURL() !== previous,
    zoomed,
  );
  await page.setViewportSize({ width: 375, height: 812 });
  await page.click('#proofFit');
  await page.waitForFunction(() => document.querySelector('#proofScale').textContent === '1×');
  assert.ok(
    await page
      .locator('#proofDialog')
      .evaluate((d) => d.scrollWidth <= d.clientWidth && d.scrollHeight <= d.clientHeight),
  );
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.querySelector('#proofCanvas').width === 1);
  await page.setViewportSize({ width: 1350, height: 840 });
  await page.click('#restoreDrawing');
  await ready();
  assert.equal(await digest(), current, 'Restoring a pinned proof should restore the complete drawing');
  assert.equal(await page.inputValue('#penAmount'), '65');
  await page.click('#removeDrawing');
  assert.ok(await page.isHidden('#pinnedProof'));
  await page.click('#pinDrawing');
}
