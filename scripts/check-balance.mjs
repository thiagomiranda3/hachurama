import assert from 'node:assert/strict';

// The test arrives with a sampled pen, hidden Shadows, manual adjustments
// and tip simulation. Check the combined state through playback and replay.
export async function checkBalance(page, ready, digest, save) {
  const original = await digest();
  const get = async () => JSON.parse(await save('parameters'));
  const normal = await get();
  assert.deepEqual(normal.balance, { line: 100, hatch: 100, shade: 100 });
  await page.click('#balanceLines');
  const only = await digest();
  assert.notEqual(only, original);
  assert.equal(await page.inputValue('#ink-shade'), '0');
  await page.click('#balanceLight');
  await page.fill('#ink-line', '132');
  const light = await digest();
  assert.notEqual(light, only);
  const data = await get();
  assert.equal(data.strokes, normal.strokes);
  assert.deepEqual(data.balance, { line: 132, hatch: 56, shade: 62 });
  assert.deepEqual(data.edits, normal.edits);
  assert.deepEqual(data.hidden, normal.hidden);
  await page.fill('#position', '270');
  await page.fill('#position', '1000');
  assert.equal(await digest(), light);
  await page.click('#pinDrawing');
  await page.click('#balanceReset');
  assert.equal(await digest(), original);
  await page.click('#restoreDrawing');
  await ready();
  assert.equal(await digest(), light);
  await page.click('#removeDrawing');
  async function importState(value, expected) {
    await page.setInputFiles('#recipe', {
      name: 'balance.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(value)),
    });
    await page.waitForFunction((v) => document.querySelector('#ink-line').value === v, expected);
    await ready();
  }
  delete normal.balance;
  await importState(normal, '100');
  assert.equal(await digest(), original);
  await importState(data, '132');
  assert.equal(await digest(), light);
  await page.click('#balanceReset');
  assert.equal(await digest(), original);
}
