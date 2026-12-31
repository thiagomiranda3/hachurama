import { strict as assert } from 'node:assert';
export async function checkMovement(page, digest, final, save) {
  await page.check('#rhythm');
  assert.equal(await digest(), final);
  await page.selectOption('#speed', 'slow');
  await page.fill('#position', '179');
  await page.click('#forwardMark');
  assert.ok(await page.isVisible('#motionTrail'));
  const entry = () =>
    page.evaluate(() => [
      document.querySelector('#pressure').textContent,
      document.querySelector('#duration').textContent,
      document.querySelector('#motionTrail path').getAttribute('d'),
      document.querySelector('#nib').getAttribute('style'),
    ]);
  const first = await entry();
  assert.ok(first[1].includes(' / '));
  assert.match(first[2], /^M[-.0-9]+ /);
  await page.click('#forwardMark');
  assert.notDeepEqual(await entry(), first);
  await page.click('#rewindMark');
  assert.deepEqual(await entry(), first);
  if (process.env.SHOT) {
    await page.screenshot({ path: process.env.SHOT + '.motion.png', fullPage: true });
    const size = page.viewportSize();
    await page.setViewportSize({ width: 375, height: 740 });
    await page.click('#forwardMark');
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
    await page.screenshot({ path: process.env.SHOT + '.motion-phone.png', fullPage: true });
    await page.setViewportSize(size);
  }
  await page.click('#play');
  const old = await page.textContent('#duration');
  await page.waitForFunction((s) => document.querySelector('#duration').textContent !== s, old);
  await page.click('#play');
  assert.equal(await page.textContent('#play'), 'Play');
  await page.fill('#position', '1000');
  assert.equal(await digest(), final);
  assert.ok(await page.isHidden('#motionTrail'));
  if (process.env.MEDIA) {
    const data = JSON.parse(await save('sequence'));
    assert.equal(data.durationModel, 'hand-v1');
    assert.equal(data.columns.at(-1), 'liftSeconds');
    assert.ok(data.strokes.every((s) => s[1] > s.at(-1) && s.at(-1) >= 0));
    assert.equal(data.strokes.length, data.layers.at(-1).end);
  }
  await page.uncheck('#rhythm');
  assert.equal(await page.inputValue('#speed'), 'real');
  await page.selectOption('#speed', '1');
  assert.ok(await page.isHidden('#handTiming'));
  assert.equal(await digest(), final);
  console.log('Hand timing, lifted tip, previous and next stroke, seek and final image passed.');
}
