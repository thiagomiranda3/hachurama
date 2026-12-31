import assert from 'node:assert/strict';
import { createCanvas } from '@napi-rs/canvas';

export async function checkGuide(page, ready, digest, save) {
  const chart = createCanvas(450, 350),
    ctx = chart.getContext('2d');
  const shade = ctx.createLinearGradient(0, 0, 0, 350);
  shade.addColorStop(0, '#171d1a');
  shade.addColorStop(1, '#999f9c');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 450, 350);
  ctx.fillStyle = '#f6ece6';
  ctx.fillRect(277, 0, 18, 350);
  await page.setInputFiles('#photo', {
    name: 'boundary.png',
    mimeType: 'image/png',
    buffer: chart.toBuffer('image/png'),
  });
  await page.waitForSelector('#name[title="boundary.png"]');
  await page.selectOption('#quality', 'draft');
  await page.click('[data-scene="1"]');
  await ready();
  await page.locator('#editor').evaluate((el) => (el.open = true));
  await page.check('#editing');
  const original = await digest();
  const picture = page.locator('#picture');
  async function drag(tool) {
    await page.selectOption('#brush', tool);
    await picture.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const box = await picture.boundingBox();
    await page.mouse.move(box.x + box.width * 0.221, box.y + box.height * 0.5);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.758, box.y + box.height * 0.5, { steps: 10 });
    await page.mouse.up();
    await page.waitForSelector('#guideProposal');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  }
  await page.selectOption('#brush', 'guide');
  await page.click('#guideLimits');
  assert.match(await page.textContent('#guideStatus'), /Red marks/);
  await page.keyboard.press('Escape');
  assert.ok(await page.isHidden('#guideOverlay'));
  await page.fill('#radius', '14');
  await drag('protect');
  await page.click('#guideApply');
  await page.click('#guideLocks');
  assert.match(await page.textContent('#guideStatus'), /protected/);
  await page.click('#guideDiscard');
  assert.equal(await digest(), original);
  await page.fill('#radius', '5');
  await drag('guide');
  assert.ok(await page.isDisabled('#guideApply'));
  await page.click('#guideDiscard');
  await page.fill('#radius', '14');
  await drag('release');
  await page.click('#guideApply');
  await page.fill('#radius', '9');
  await drag('guide');
  assert.ok(await page.isEnabled('#guideApply'));
  assert.equal(await digest(), original);
  assert.equal(JSON.parse(await save('parameters')).edits.length, 2);
  await page.click('#guideDiscard');
  assert.equal(await digest(), original);
  await drag('guide');
  await page.locator('#strength').press('ArrowLeft');
  await page.click('#guideToggle');
  assert.equal(await page.textContent('#guideToggle'), 'Highlight strokes');
  const imageDigest = async (c) =>
    Array.from(
      new Uint8Array(
        await crypto.subtle.digest(
          'SHA-256',
          c.getContext('2d').getImageData(0, 0, c.width, c.height).data,
        ),
      ),
    ).join('-');
  const shown = await page.locator('#guideOverlay').evaluate(imageDigest);
  assert.equal(await digest(), original);
  if (process.env.SHOT)
    await page.screenshot({ path: process.env.SHOT + '.guide.png', fullPage: true });
  await page.click('#guideApply');
  const turned = await digest();
  assert.notEqual(turned, original);
  assert.ok(shown === turned, 'The preview should match the committed pixels');
  const file = await save('parameters');
  assert.deepEqual(
    JSON.parse(file).edits.map((m) => m.tool),
    ['protect', 'release', 'guide'],
  );
  assert.doesNotMatch(file.toString(), /boundary\.png|terrain|pixels|weights|data:image/);
  await page.click('#undo');
  assert.equal(await digest(), original);
  await page.setInputFiles('#recipe', {
    name: 'edits.json',
    mimeType: 'application/json',
    buffer: file,
  });
  await page.waitForFunction(() => document.querySelector('#interventions').textContent === '3 edits');
  await ready();
  assert.equal(await digest(), turned);
  await page.click('#clear');
  assert.equal(await digest(), original);
}
