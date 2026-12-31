import assert from 'node:assert/strict';

export async function checkPencils(page, site, ready, digest, save) {
  const url = new URL(site);
  url.searchParams.set('medium', 'pencil');
  await page.goto(url.href);
  const choice = (panel, medium) => '#' + panel + 'Medium [data-medium="' + medium + '"]';
  await page.locator('#exampleAuto').evaluate((el) => el.decode());
  assert.equal(await page.getAttribute(choice('welcome', 'pencil'), 'aria-pressed'), 'true');
  assert.match(await page.getAttribute('#exampleAuto', 'src'), /pencil\.webp$/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '.pencil-mobile.png' });
  await page.click(choice('welcome', 'ink'));
  assert.ok(!new URL(page.url()).searchParams.has('medium'));
  await page.click(choice('welcome', 'pencil'));
  await page.click('#startSeries');
  assert.match(await page.textContent('#seriesLook'), /colored pencil/);
  await page.keyboard.press('Escape');
  await page.click('#try');
  await ready();
  assert.equal(await page.inputValue('#instrument'), 'colored pencil');
  assert.match(await page.textContent('#drawingCaption'), /Colored pencil/);
  assert.match(await page.textContent('#pencilCount'), /^\d+ of 24/);
  assert.equal(await page.locator('#swatches span').count(), 24);
  assert.ok(await page.isHidden('#colors'));
  assert.ok(await page.isHidden('#natural'));
  // Compare coarse cells to allow for browser rasterization and lossy WebP.
  const delta = await page.evaluate(async () => {
    const sample = document.querySelector('#exampleAuto');
    await sample.decode();
    const c = document.createElement('canvas');
    c.width = 48;
    c.height = 32;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    const grid = (el) => {
      ctx.drawImage(el, 0, 0, 48, 32);
      return ctx.getImageData(0, 0, 48, 32).data;
    };
    const a = grid(sample),
      b = grid(document.querySelector('#picture'));
    return a.reduce((n, v, i) => n + Math.abs(v - b[i]), 0) / (48 * 32 * 3);
  });
  assert.ok(delta < 7, 'The preview should show the automatic result. Error ' + delta);
  await page.setViewportSize({ width: 1350, height: 840 });
  await page.evaluate(() => window.scrollTo(0, 0));
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '.pencil.png' });
  await page.selectOption('#quality', 'draft');
  await ready();
  await page.locator('#colorPanel').evaluate((el) => (el.open = true));
  assert.ok(await page.isHidden('#customInk'));
  await page.click('[data-stock="#fff1d4"]');
  const drawing = await digest();
  await page.locator('#layerPanel').evaluate((el) => (el.open = true));
  const glaze = page.locator('#layerList input[value="Glaze"]');
  await glaze.uncheck();
  const layers = await digest();
  assert.notEqual(layers, drawing);
  const recipe = await save('parameters');
  assert.deepEqual(JSON.parse(recipe).hidden, ['Glaze']);
  const svg = await save('svg');
  assert.ok(svg.includes('#fff1d4') && svg.includes('<g id="Base">') && svg.includes('<g id="Color">'));
  assert.ok(!svg.includes('<g id="Glaze">') && !svg.includes('<image'));
  assert.ok(svg.includes('#8a4a28') && svg.includes('#ffa886'));
  await glaze.check();
  assert.equal(await digest(), drawing);
  await page.click(choice('studio', 'ink'));
  await ready();
  assert.equal(await page.inputValue('#instrument'), 'ballpoint');
  assert.ok(await page.isVisible('#colors'));
  await page.selectOption('#instrument', 'gel');
  await ready();
  const gel = await digest();
  await page.click(choice('studio', 'pencil'));
  await ready();
  assert.equal(await digest(), drawing);
  await page.click(choice('studio', 'ink'));
  await ready();
  assert.equal(await digest(), gel);
  await page.setInputFiles('#recipe', {
    name: 'pencil.json',
    mimeType: 'application/json',
    buffer: recipe,
  });
  await page.waitForSelector(choice('studio', 'pencil') + '[aria-pressed=true]');
  await ready();
  assert.equal(await digest(), layers);
  await page.locator('#playback').evaluate((el) => (el.open = true));
  for (const position of ['340', '560', '1000']) await page.fill('#position', position);
  assert.equal(await digest(), layers);
  await page.selectOption('#style', 'stipple');
  await ready();
  assert.ok(await glaze.isHidden());
  assert.match(await page.textContent('#pencilNote'), /individual marks/);
  await page.selectOption('#instrument', 'ballpoint');
  await ready();
  assert.ok(await page.isHidden('#pencilBox'));
  await page.setViewportSize({ width: 375, height: 812 });
  console.log(
    'Colored pencil preview, tools, layers, SVG, settings and replay passed. Preview error',
    delta.toFixed(2),
  );
}
