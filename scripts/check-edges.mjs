import assert from 'node:assert/strict';

export async function checkEdges(page, ready, digest, save) {
  const base = await digest();
  await page.check('#contours');
  await ready();
  const accent = await digest();
  assert.notEqual(base, accent);
  assert.match(await page.textContent('#contourInfo'), /traced strokes/);
  const edge = '#layerList input[value="Edges"]';
  await page.click('#inspectEdges');
  await page.waitForSelector('#zoom[open]');
  assert.equal(await page.getAttribute('#large', 'alt'), 'Traced edges in isolation');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#zoom[open]', { state: 'hidden' });
  assert.equal(await digest(), accent);
  const file = await save('parameters');
  assert.ok(JSON.parse(file).settings.contours);
  await page.uncheck(edge);
  assert.equal(await digest(), base);
  assert.equal(await page.isVisible('#inspectEdges'), false);
  await page.check(edge);
  assert.equal(await digest(), accent);
  await page.uncheck('#contours');
  await ready();
  assert.equal(await digest(), base);
  assert.equal(await page.isVisible(edge), false);
  await page.setInputFiles('#recipe', {
    name: 'edges.json',
    mimeType: 'application/json',
    buffer: file,
  });
  await page.waitForSelector('#contours:checked');
  await ready();
  assert.equal(await digest(), accent);
  await page.uncheck('#contours');
  await ready();
  assert.equal(await digest(), base);
}
