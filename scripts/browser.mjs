import { checkMovement } from './check-movement.mjs';
import { checkForm } from './check-form.mjs';
import { checkEmphasis } from './check-emphasis.mjs';
import { checkPencils } from './check-pencils.mjs';
import { checkPatterns } from './check-patterns.mjs';
import { checkTones } from './check-tones.mjs';
import { checkSeries } from './check-series.mjs';
import { checkInk } from './check-ink.mjs';
import { checkPrint } from './check-print.mjs';
import { checkContact } from './check-contact.mjs';
import { checkColors } from './check-colors.mjs';
import { recordLook, checkLooks } from './check-looks.mjs';
import { checkGuide } from './check-guide.mjs';
import { checkEdges } from './check-edges.mjs';
import { checkBalance } from './check-balance.mjs';
import { checkCoast } from './check-coast.mjs';
import { checkBackground } from './check-background.mjs';
import { checkInspection } from './check-inspection.mjs';
import { checkSheet } from './check-sheet.mjs';
import { verifyInk } from '../lab/browser-ink.mjs';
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
  const { version } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(await page.textContent('#release'), 'v' + version);
  assert.ok(await page.isVisible('#release'));
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await verifyInk(page);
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
  await page.click('#playback summary');
  const digest = () =>
    page.evaluate(async () => {
      const canvas = document.querySelector('#picture');
      const bytes = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))).join('-');
    });
  const final = await digest();
  assert.equal(await page.textContent('#subjectCaption'), 'Universal tips');
  await page.click('#subjectCaption');
  assert.ok(await page.isVisible('#subjectNote'));
  assert.equal(await digest(), final);
  await page.click('#subjectCaption');
  await page.check('#tip');
  await page.fill('#position', '250');
  assert.ok(await page.isVisible('#nib'));
  await page.fill('#position', '1000');
  assert.equal((await digest()) === final, true);
  await checkMovement(page, digest, final, save);
  await page.selectOption('#quality', 'experimental');
  await page.waitForSelector('#busy.withDraft');
  await page.click('#cancel');
  await ready();
  assert.equal(await page.inputValue('#quality'), 'normal');
  assert.equal(await page.isVisible('#coatPanel'), false);
  await page.selectOption('#subject', 'person');
  await page.check('#expression');
  await page.check('#coat');
  await ready();
  assert.match(await page.textContent('#expressionInfo'), /No reliable match/);
  assert.equal(JSON.parse(await save('parameters')).settings.expression, true);
  assert.equal(await digest(), final, 'An uncertain portrait must retain the Universal result');
  await page.selectOption('#style', 'fine hatching');
  await ready();
  const hatched = await digest();
  assert.notEqual(hatched, final);
  const fineRecipe = await save('parameters');
  assert.equal(JSON.parse(fineRecipe).settings.style, 'fine hatching');
  await page.selectOption('#style', 'realistic');
  await ready();
  assert.equal(await digest(), final);
  await page.setInputFiles('#recipe', {
    name: 'fine.json',
    mimeType: 'application/json',
    buffer: fineRecipe,
  });
  await page.waitForFunction(() => document.querySelector('#style').value === 'fine hatching');
  await ready();
  assert.equal(await digest(), hatched);
  await page.selectOption('#style', 'realistic');
  assert.equal(await page.isVisible('#surfacePanel'), false);
  await page.check('#adaptive');
  await page.selectOption('#subject', 'animal');
  assert.match(await page.textContent('#subjectNote'), /muzzle/);
  assert.equal(await page.isVisible('#expressionPanel'), false);
  await page.selectOption('#quality', 'draft');
  await ready();
  assert.match(await page.textContent('#stats'), /animal/);
  assert.match(await page.textContent('#surfaceInfo'), /confidence/);
  assert.match(await page.textContent('#coatInfo'), /added strokes/);
  const pressureOnly = await digest();
  await page.selectOption('#crossing', '45');
  await ready();
  const crossed = await digest();
  assert.notEqual(crossed, pressureOnly);
  assert.match(await page.textContent('#crossingInfo'), /turned toward 45°/);
  const crossingRecipe = await save('parameters');
  const legacy = JSON.parse(crossingRecipe);
  assert.equal(legacy.settings.crossing, 45);
  delete legacy.settings.crossing;
  await page.setInputFiles('#recipe', {
    name: 'old.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(legacy)),
  });
  await page.waitForFunction(() => document.querySelector('#crossing').value === '0');
  await ready();
  assert.equal(await digest(), pressureOnly);
  await page.setInputFiles('#recipe', {
    name: 'angle.json',
    mimeType: 'application/json',
    buffer: crossingRecipe,
  });
  await page.waitForFunction(() => document.querySelector('#crossing').value === '45');
  await ready();
  assert.equal(await digest(), crossed);
  await page.selectOption('#crossing', '0');
  await ready();
  assert.equal(await digest(), pressureOnly);
  await page.check('#surfaceLines');
  await ready();
  assert.match(await page.textContent('#materialInfo'), /Strongest responses/);
  const furry = await digest();
  assert.notEqual(furry, pressureOnly);
  await page.uncheck('#coat');
  await ready();
  const plain = await digest();
  assert.notEqual(plain, furry);
  await page.check('#coat');
  await ready();
  assert.equal(await digest(), furry);
  await page.click('#layerPanel summary');
  for (const name of ['Strands', 'Flyaways'])
    await page.uncheck('#layerList input[value="' + name + '"]');
  assert.equal(await digest(), plain);
  for (const name of ['Strands', 'Flyaways'])
    await page.check('#layerList input[value="' + name + '"]');
  assert.equal(await digest(), furry);
  await page.click('#layerPanel summary');
  await page.click('#editor summary');
  await page.check('#editing');
  const untouched = await digest();
  for (const tool of ['brow', 'beard']) await page.selectOption('#brush', tool);
  await page.selectOption('#brush', 'contour');
  const picture = page.locator('#picture');
  await picture.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const box = await picture.boundingBox();
  assert.ok(box.y + box.height * 0.5 > 0 && box.y + box.height * 0.5 < page.viewportSize().height);
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.55, box.y + box.height * 0.5, { steps: 12 });
  await page.mouse.up();
  assert.equal(JSON.parse(await save('parameters')).edits.length, 1);
  assert.ok(await page.isVisible('#curve'));
  const patched = await digest();
  assert.notEqual(patched, untouched);
  await page.fill('#position', '0');
  await page.fill('#position', '1000');
  assert.equal(await digest(), patched, 'Regional contour differs from full replay');
  await page.click('#undo');
  assert.equal(await page.textContent('#interventions'), '0 edits');
  assert.equal(await digest(), untouched, 'Undo must remove the entire contour');
  await page.selectOption('#brush', 'lighten');
  await picture.click();
  const lightened = await digest();
  assert.notEqual(lightened, untouched);
  const brushRecipe = await save('parameters');
  await page.click('#undo');
  assert.equal(await digest(), untouched);
  await page.setInputFiles('#recipe', {
    name: 'brush.json',
    mimeType: 'application/json',
    buffer: brushRecipe,
  });
  await page.waitForFunction(() => document.querySelector('#interventions').textContent === '1 edits');
  await ready();
  assert.equal(await digest(), lightened, 'Brush replay must reproduce all pixels');
  await page.click('#undo');
  await page.click('#layerPanel summary');
  await page.uncheck('#layerList input[value="Shadows"]');
  await page.check('#exact');
  const layered = (await save('svg')).toString();
  assert.doesNotMatch(layered, /id="Shadows"/);
  assert.match(layered, /id="Structure"/);
  assert.match(layered, /scale\(1\)/);
  await page.selectOption('#instrument', 'graphite');
  await page.check('#natural');
  await ready();
  const pencil = await digest();
  await page.fill('#position', '240');
  await page.fill('#position', '1000');
  assert.equal(await digest(), pencil);
  assert.match((await save('svg')).toString().slice(0, 3200), /fill-rule="evenodd"/);
  await page.click('#samplePen summary');
  await checkSheet(page, save);
  await page.setInputFiles('#scan', ['public/ink.webp', 'public/ink.webp']);
  await page.waitForSelector('#removeScan:enabled');
  await page.click('#measurements summary');
  assert.equal(await page.locator('#penTable tbody tr').count(), 8);
  const fullPen = await digest();
  assert.notEqual(fullPen, pencil);
  await page.fill('#penAmount', '0');
  assert.equal(await digest(), pencil, 'Zero influence restores the previous drawing');
  await page.fill('#penAmount', '65');
  const mixedPen = await digest();
  assert.notEqual(mixedPen, fullPen);
  assert.notEqual(mixedPen, pencil);
  const penFile = await save('savePen');
  assert.deepEqual(Object.keys(JSON.parse(penFile)).sort(), ['amount', 'format', 'gesture', 'version']);
  assert.equal(JSON.parse(penFile).amount, 65);
  assert.doesNotMatch(penFile.toString(), /ink.webp|corners|crease|data:image|photo|edits|points/);
  await page.click('#removeScan');
  assert.equal(await digest(), pencil);
  await page.setInputFiles('#penFile', {
    name: 'test.json',
    mimeType: 'application/json',
    buffer: penFile,
  });
  await page.waitForSelector('#removeScan:enabled');
  assert.equal(await digest(), mixedPen);
  assert.equal(await page.inputValue('#penAmount'), '65');
  await page.fill('#penAmount', '100');
  assert.equal(await digest(), fullPen);
  await page.fill('#penAmount', '65');
  const custom = await save('parameters');
  assert.equal(JSON.parse(custom).penAmount, 65);
  assert.equal(JSON.parse(custom).gesture.samples, 2);
  assert.equal(JSON.parse(custom).gesture.stats.width.length, 3);
  assert.ok(!custom.includes('ink.webp'));
  assert.deepEqual(JSON.parse(custom).hidden, ['Shadows']);
  assert.ok(JSON.parse(custom).gesture.pressure > 0);
  assert.equal(JSON.parse(custom).settings.adaptive, true);
  assert.equal(JSON.parse(custom).settings.coat, true);
  assert.equal(JSON.parse(custom).settings.surfaceLines, true);
  const sequence = JSON.parse(await save('sequence'));
  assert.equal(sequence.strokes.length, JSON.parse(custom).strokes);
  assert.equal(sequence.order, 'calculation');
  assert.equal(sequence.nib, 'graphite');
  assert.equal(sequence.mark, 'nib');
  assert.equal(JSON.parse(custom).settings.natural, true);
  await page.uncheck('#natural');
  await ready();
  await page.click('#removeScan');
  await page.uncheck('#surfaceLines');
  await ready();
  await page.setInputFiles('#recipe', {
    name: 'custom.json',
    mimeType: 'application/json',
    buffer: custom,
  });
  await page.waitForSelector('#removeScan:enabled');
  await ready();
  assert.equal(await page.inputValue('#penAmount'), '65');
  assert.equal(await digest(), mixedPen, 'Recipe must restore the exact same pen influence');
  assert.ok(await page.isChecked('#surfaceLines'));
  assert.ok(await page.isChecked('#natural'));
  const storedLook = await recordLook(page, digest, save);
  await checkBalance(page, ready, digest, save);
  await checkEdges(page, ready, digest, save);
  await checkInspection(page, ready, digest);
  if (process.env.MEDIA) {
    await page.check('#rhythm');
    assert.equal((await save('gif')).subarray(0, 3).toString(), 'GIF');
    if (await page.isVisible('#webm')) assert.equal((await save('webm')).readUInt32BE(0), 0x1a45dfa3);
    await page.uncheck('#rhythm');
  }
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '.work.png', fullPage: true });
  await page.setViewportSize({ width: 375, height: 812 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.check('#keepPen');
  await page.setInputFiles('#photo', 'public/chelsea.png');
  await page.waitForFunction(() => document.querySelector('#quality').value === 'normal');
  await ready();
  assert.equal(await page.inputValue('#penAmount'), '65');
  assert.ok(await page.isChecked('#keepPen'));
  assert.ok(await page.isHidden('#pinnedProof'));
  assert.deepEqual(JSON.parse(await save('parameters')).gesture, JSON.parse(penFile).gesture);
  await page.selectOption('#subject', 'person');
  await page.check('#expression');
  await ready();
  await page.selectOption('#crossing', '90');
  await ready();
  assert.match(await page.textContent('#crossingInfo'), /paused/);
  assert.match(await page.textContent('#penProtection'), /paused/);
  assert.ok(await page.isDisabled('#ink-line'));
  assert.match(await page.textContent('#balanceInfo'), /paused/);
  assert.equal(await digest(), final, 'A strong pen must not alter an uncertain protected face');
  await page.click('#reset');
  await ready();
  assert.ok(await page.isHidden('#penTools'));
  assert.ok(!(await page.isChecked('#keepPen')));
  await checkBackground(page, ready, digest, save);
  await checkCoast(page, ready, digest, save);
  await checkGuide(page, ready, digest, save);
  await checkLooks(page, ready, digest, save, storedLook);
  await checkColors(page, ready, digest, save);
  await checkContact(page, ready, digest, save);
  await checkPrint(page, ready, digest, save);
  await checkInk(page, ready, digest, save);
  await checkSeries(page, ready, digest, save);
  await checkTones(page, ready, digest, save);
  await checkPatterns(page, ready, digest, save);
  await checkEmphasis(page, ready, digest, save);
  await checkForm(page, ready, digest, save);
  await checkPencils(page, site, ready, digest, save);
  await page.click('#viewModes [data-show="both"]');
  for (const selector of ['#workPanel', '#example']) {
    await page.waitForSelector(selector);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), selector);
    if (selector === '#workPanel') await page.click('#home');
  }
  assert.deepEqual(errors, []);
  console.log('Local processing, export, replay and mobile layout passed.');
} finally {
  try {
    await browser.close();
  } finally {
    await server?.close();
  }
}
