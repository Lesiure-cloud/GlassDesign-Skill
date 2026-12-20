// Standalone Chromium regression runner. All requests resolve to local build artifacts.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const assets = resolve(process.argv[2] || fileURLToPath(new URL('../dist/', import.meta.url)));
const golden = fileURLToPath(new URL('./golden/', import.meta.url));
const out = fileURLToPath(new URL('../target/glass-visual/', import.meta.url));
const update = process.env.GD_UPDATE_GOLDEN === '1';
await mkdir(out, { recursive: true });
if (update) await mkdir(golden, { recursive: true });
const defs = await readFile(join(assets, 'glass-defs.svg'), 'utf8');
const html = `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="glass.css"><link rel="stylesheet" href="settings.css">
<style>
*, *::before, *::after { transition: none !important; animation: none !important }
main { width: 420px; height: 240px; padding: 24px; background:
  repeating-linear-gradient(120deg, #237cab, #ed9254 76px, #237cab 152px) }
.c-glass-panel { width: 337px; height: 120px; border-radius: 26px; padding: 24px }
.c-capsule { width: 157px; margin-top: 20px }
</style>
${defs}<main><div id="panel" class="c-glass-panel"><div id="toggle"></div><div id="bar"></div></div><div id="pill" class="c-capsule"></div></main>`;
const browser = await chromium.launch(process.env.GD_BROWSER
  ? { executablePath: process.env.GD_BROWSER }
  : { channel: process.platform === 'win32' ? 'msedge' : 'chrome' });
const page = await browser.newPage({ viewport: { width: 420, height: 240 }, deviceScaleFactor: 1 });
page.setDefaultTimeout(5000);
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
await page.route('**/*', async route => {
  const path = new URL(route.request().url()).pathname;
  if (path === '/demo') return route.fulfill({ contentType: 'text/html', path: join(assets, 'index.html') });
  if (path === '/') return route.fulfill({ contentType: 'text/html', body: html });
  if (!/^\/(glass_settings\.js|glass_settings_bg\.wasm|settings\.js|settings\.css|glass\.css|glass\/[a-z-]+\.js)$/.test(path)) return route.abort();
  const contentType = path.endsWith('.js') ? 'text/javascript' : path.endsWith('.css') ? 'text/css' : 'application/wasm';
  await route.fulfill({ contentType, path: join(assets, path.slice(1)) });
});

async function changedPixels(a, b) {
  return page.evaluate(async urls => {
    const pixels = await Promise.all(urls.map(async url => {
      const img = new Image();
      img.src = url;
      await img.decode();
      if (img.width !== 420 || img.height !== 240) throw new Error('Unexpected image size');
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      return ctx.getImageData(0, 0, img.width, img.height).data;
    }));
    let count = 0;
    for (let i = 0; i < pixels[0].length; i += 4) {
      for (let c = i; c < i + 3; c++) {
        if (Math.abs(pixels[0][c] - pixels[1][c]) > 12) { count++; break; }
      }
    }
    return count;
  }, [a, b].map(png => 'data:image/png;base64,' + png.toString('base64')));
}

async function snapshot(name) {
  const png = await page.screenshot({ path: join(out, name + '.png') });
  const base = join(golden, name + '.png');
  if (update) await writeFile(base, png);
  const different = await changedPixels(png, await readFile(base));
  assert.ok(different <= 420 * 240 * .01, name + ': ' + different + ' pixels changed');
  return png;
}

try {
  await page.goto('http://localhost/');
  await page.evaluate(async () => {
    const { init, mountSetting } = await import('/settings.js');
    const { attachRefraction } = await import('/glass/responsive.js');
    await init();
    const events = [];
    const toggle = mountSetting(document.querySelector('#toggle'), 'switch', { label: 'Enabled', checked: true }, text => events.push(text));
    const bar = mountSetting(document.querySelector('#bar'), 'slider', { label: 'Amount', value: 65 }, text => events.push(text));
    const surfaces = [...document.querySelectorAll('.c-glass-panel, .c-capsule')];
    window.fixture = { surfaces, toggle, bar, events, mountSetting, attachRefraction };
  });
  await page.evaluate(() => {
    const { mountSetting, toggle, bar } = fixture;
    const expectError = fn => {
      try { fn(); } catch (e) { if (e instanceof TypeError) return; throw e; }
      throw new Error('Invalid operation accepted');
    };
    expectError(() => toggle.update({ checked: false, disabled: 1 }));
    expectError(() => bar.update({ label: 'Changed' }));
    expectError(() => mountSetting(document.querySelector('#bar'), 'slider', { label: 'Duplicate' }, () => {}));
  });
  const plain = await page.screenshot();
  await page.evaluate(() => { fixture.detach = fixture.surfaces.map(el => fixture.attachRefraction(el)); });
  const ready = width => page.waitForFunction(w => {
    const [panel, pill] = fixture.surfaces;
    const images = fixture.surfaces.map(el => document.getElementById(el.dataset.gdResponsive)?.querySelector('feImage'));
    return images[0]?.getAttribute('width') === String(w) && images[1]?.getAttribute('width') === '157'
      && getComputedStyle(panel).backdropFilter.includes('#gd-responsive-')
      && getComputedStyle(pill, '::before').backdropFilter.includes('#gd-responsive-');
  }, width, { timeout: 4000 });
  await ready(337);
  const light = await snapshot('light');
  const changed = await changedPixels(plain, light);
  assert.ok(changed > 100, 'Refraction did not change sampled pixels: ' + changed);
  await page.evaluate(() => {
    document.documentElement.dataset.theme = 'dark';
    fixture.surfaces[0].style.width = '371px';
    fixture.toggle.update({checked: false});
    fixture.bar.update({value: 30});
  });
  await ready(371);
  const dark = await snapshot('dark');
  assert.ok(await changedPixels(light, dark) > 1000, 'Theme/size fixture remained unchanged');
  await page.evaluate(() => { document.documentElement.dataset.gdEffects = 'solid'; });
  await page.waitForFunction(() => !document.querySelector('[id^="gd-responsive-"] feImage'));
  await snapshot('solid');
  await page.evaluate(() => { delete document.documentElement.dataset.gdEffects; });
  await ready(371);
  const slider = page.getByRole('slider');
  const toggle = page.getByRole('switch');
  await toggle.click();
  await slider.press('ArrowRight');
  assert.deepEqual(await page.evaluate(() => fixture.events.splice(0)), ['true', '31']);
  assert.equal(await slider.getAttribute('aria-valuenow'), '31');
  await page.evaluate(() => {
    fixture.bar.update({ value: 155, min: 20, max: 200, step: 5 });
    for (const patch of [{value: 100, max: 20}, {step: 0}, {value: NaN}, {value: '100'}]) {
      try { fixture.bar.update(patch); } catch (e) { if (e instanceof TypeError) continue; throw e; }
      throw new Error('invalid patch accepted');
    }
  });
  await page.waitForSelector('[aria-valuenow="155"]');
  assert.ok(await slider.evaluate(el => el === document.activeElement));
  const rail = await page.locator('.c-slider__track').boundingBox();
  const drag = async () => {
    await page.mouse.move(rail.x + rail.width * .25, rail.y + rail.height / 2);
    await page.mouse.down();
    await page.waitForSelector('[aria-valuenow="65"]');
  };
  await drag();
  await page.evaluate(() => fixture.bar.update({disabled: true}));
  await page.waitForSelector('[aria-valuenow="155"][aria-disabled="true"]');
  await page.mouse.up();
  await page.evaluate(() => fixture.bar.update({disabled: false}));
  await page.waitForSelector('[role="slider"][tabindex="0"]');
  assert.deepEqual(await page.evaluate(() => fixture.events), []);
  await drag();
  await page.mouse.up();
  assert.deepEqual(await page.evaluate(() => fixture.events.splice(0)), ['65']);
  await page.evaluate(() => {
    fixture.toggle.update({disabled: true});
    document.querySelector('.c-switch').click();
  });
  assert.ok(await toggle.isDisabled());
  assert.deepEqual(await page.evaluate(() => fixture.events), []);
  await page.evaluate(() => { fixture.surfaces[0].dataset.gdSolid = ''; });
  await page.waitForFunction(() => !fixture.surfaces[0].style.getPropertyValue('--gd-refraction'));
  await page.evaluate(() => { delete fixture.surfaces[0].dataset.gdSolid; });
  await ready(371);
  const timings = await page.evaluate(async () => {
    const { detach, toggle, bar } = fixture;
    detach.forEach(stop => stop());
    if (document.querySelector('[id^="gd-responsive-"], [data-gd-responsive]')) throw new Error('Leaked dynamic filter');
    const { glassDisplacementField, glassMapSize } = await import('/glass/glass-optics.js');
    const { glassSurfaceDefaults } = await import('/glass/glass-schema.js');
    const { resolveGlassShape } = await import('/glass/glass-shape.js');
    const shape = resolveGlassShape({ w: 371, h: 120, radius: 26 });
    const config = glassSurfaceDefaults('panel');
    const size = glassMapSize(shape, 256);
    function sample(work) {
      const times = [];
      for (let i = 0; i < 55; i++) {
        const start = performance.now();
        work();
        if (i >= 5) times.push(performance.now() - start);
      }
      times.sort((a,b) => a-b);
      return { medianMs: times[24], p95Ms: times[47] };
    }
    const map = sample(() => glassDisplacementField(shape, config, ...size));
    bar.update({min: 0, max: 100, step: 1});
    const updates = sample(() => {
      for (let n = 0; n < 1000; n++) bar.update({ value: n % 100 });
    });
    [bar, toggle].forEach(handle => handle.dispose());
    return { map, updates1000: updates, size };
  });
  assert.equal(await page.locator('.c-switch, .c-slider').count(), 0);
  await page.evaluate(() => {
    const host = document.querySelector('#toggle');
    const re = fixture.mountSetting(host, 'switch', { label: 'Reused' }, () => { throw new Error('late emit'); });
    host.querySelector('button').click();
    re.dispose();
    re.dispose();
  });
  await page.setViewportSize({ width: 390, height: 600 });
  await page.goto('http://localhost/demo');
  await page.waitForFunction(() => getComputedStyle(document.querySelector('section')).backdropFilter.includes('#gd-responsive-'));
  await page.screenshot({path: join(out, 'demo-on.png')});
  await toggle.click();
  await page.waitForFunction(() => !getComputedStyle(document.querySelector('section')).backdropFilter.includes('#gd-responsive-'));
  const blurBefore = await page.locator('section').evaluate(el => getComputedStyle(el).backdropFilter);
  await slider.press('ArrowRight');
  await page.waitForFunction(before => getComputedStyle(document.querySelector('section')).backdropFilter !== before, blurBefore);
  await page.reload();
  await page.waitForSelector('[role="slider"][aria-valuenow="105"]');
  assert.equal(await toggle.getAttribute('aria-checked'), 'false');
  assert.equal(await page.locator('#level').textContent(), '105%');
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  await page.screenshot({path: join(out, 'demo.png')});
  assert.deepEqual(errors, []);
  const report = { browser: browser.version(), platform: process.platform, changed, ...timings };
  await writeFile(join(out, 'benchmark.json'), JSON.stringify(report, null, 2));
  console.log(report);
} finally {
  await browser.close();
}
