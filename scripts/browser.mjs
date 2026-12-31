import { preview } from 'vite';
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const server = process.env.SITE ? null : await preview({ preview: { host: '127.0.0.1', port: 4173 } });
const site = process.env.SITE || server.resolvedUrls.local[0];
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ||
    (process.platform === 'darwin'
      ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
      : '/usr/bin/google-chrome'),
});
try {
  const page = await browser.newPage({ viewport: { width: 1350, height: 840 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') {
      console.error(m.text());
      errors.push(m.text());
    }
  });
  page.on('request', (r) => {
    if (
      r.method() !== 'GET' ||
      (/^https?:/.test(r.url()) && new URL(r.url()).origin !== new URL(site).origin)
    )
      errors.push(r.url());
  });
  await page.goto(site);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await page.click('#try');
  const ready = async () => {
    await page.waitForSelector('#png:enabled');
    assert.match(await page.textContent('#stats'), /strokes/);
  };
  await ready();
  console.log(site, await page.textContent('#stats'));
  const save = async (id) => {
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#' + id)]);
    return readFile(await download.path());
  };
  const recipe = await save('parameters');
  const vector = (await save('svg')).toString();
  assert.equal(vector.match(/<path /g).length, JSON.parse(recipe).strokes);
  assert.equal((await save('png')).readUInt32BE(16), 4800);
  await page.click('[data-color="black"]');
  await page.setInputFiles('#recipe', {
    name: 'settings.json',
    mimeType: 'application/json',
    buffer: recipe,
  });
  await page.waitForSelector('[data-color="blue"][aria-pressed=true]');
  await ready();
  assert.equal((await save('svg')).toString() === vector, true);
  await page.setInputFiles('#photo', 'public/chelsea.png');
  await page.waitForSelector('#name[title="chelsea.png"]');
  await ready();
  await page.setViewportSize({ width: 375, height: 812 });
  await page.click('#viewModes [data-show="both"]');
  for (const selector of ['#workPanel', '#example']) {
    await page.waitForSelector(selector);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), selector);
    if (selector === '#workPanel') await page.click('#home');
  }
  assert.deepEqual(errors, []);
  console.log('Local processing, export, replay and mobile layout passed.');
} finally {
  await browser.close();
  server?.httpServer.close();
}
