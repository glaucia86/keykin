// Heavyweight, opt-in evidence runner. Run after build:pages with the local
// site served at KEYKIN_URL. Exercises the actual editor and download buttons.
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
const base = new URL(process.env.KEYKIN_URL || 'http://127.0.0.1:4888/');
assert(['localhost', '127.0.0.1'].includes(base.hostname));
const target = process.env.KEYKIN_OUT || 'test-results/films';
await mkdir(target, { recursive: true });
const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 1350, height: 970 }, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', (e) => {
    console.error(e);
    errors.push(e.message);
  });
  await page.route('**/*', (r) =>
    new URL(r.request().url()).origin === base.origin ? r.continue() : r.abort(),
  );
  await page.goto(base.href);
  await page.locator('#castKeys button').nth(5).click();
  await page.locator('#demoDesk').click();
  const click = (id) => page.locator('#' + id).click();
  await page.locator('#story [data-lab=Signature]').click();
  const lab = page.locator('#cinemaLab');
  assert.match(await page.locator('#labTag').textContent(), /LUBI/i);
  assert(await page.locator('#labMovie').isDisabled());
  const setStyle = (choice) => page.locator('#labStyle').selectOption(choice);
  const setFrame = (frame) => page.locator('#labFormat').selectOption(frame);
  console.log(
    'Chromium',
    browser.version(),
    await page.evaluate(() => navigator.hardwareConcurrency),
    'logical processors',
  );
  // SwiftShader has no GPU. Reuse identical, already rendered Three.js
  // exposures between aspect ratios. No frames, text or other layers are
  // substituted. Disable with KEYKIN_REUSE=0 for a completely cold run.
  if (process.env.KEYKIN_REUSE !== '0')
    await page.evaluate(() => {
      const cache = new Map(),
        original = window.kinView;
      window.kinView = (k, options) => {
        if (!document.getElementById('cinemaLab')?.open || options?.anatomy) return original(k, options);
        const key = JSON.stringify([k, options]);
        if (!cache.has(key)) {
          const actor = original(k, options);
          const canvas = document.createElement('canvas');
          canvas.width = actor.width;
          canvas.height = actor.height;
          canvas.getContext('2d', { willReadFrequently: true }).drawImage(actor, 0, 0);
          cache.set(key, canvas);
          if (cache.size > 300) cache.delete(cache.keys().next().value);
        }
        return cache.get(key);
      };
    });
  const screenshot = async (name, time) => {
    const image = await page.evaluate((t) => {
      const seek = document.getElementById('labSeek');
      seek.value = String(t);
      seek.dispatchEvent(new Event('input'));
      return document.getElementById('labScreen').toDataURL('image/png');
    }, time);
    await writeFile(join(target, name + '.png'), Buffer.from(image.split(',')[1], 'base64'));
  };
  const capture = async (button, file) => {
    console.time(file);
    const start = performance.now();
    await click(button);
    await page.locator('#labDownload').waitFor({ timeout: 600000 });
    const pending = page.waitForEvent('download');
    await click('labDownload');
    await (await pending).saveAs(join(target, file));
    console.timeEnd(file);
    await writeFile(
      join(target, 'timings.log'),
      file + ' ' + Math.round(performance.now() - start) + ' ms\n',
      { flag: 'a' },
    );
  };
  const stillNeeded = (file) => process.env.KEYKIN_RESUME !== '1' || !existsSync(join(target, file));
  for (const style of ['Signature', 'Funny', 'Unboxing', 'Cinematic', 'Evolution']) {
    if (process.env.KEYKIN_STYLES && !process.env.KEYKIN_STYLES.split(',').includes(style)) continue;
    if (style === 'Evolution') {
      await lab.locator('.close').click();
      for (const count of [1, 13]) {
        await click('make');
        if (!(await page.locator('#reportInput').isVisible()))
          await page.locator('#alternative summary').click();
        const report = Array.from({ length: count }, (_, i) => ({
          startDate: '2026-01-' + String(i + 1).padStart(2, '0'),
          tokens: (i + 1) * 127,
        }));
        await page.locator('#reportInput').fill(JSON.stringify({ dailyUsageBuckets: report }));
        await click('useReport');
        await page.locator('#setup').waitFor({ state: 'hidden' });
      }
      await page.locator('#story [data-lab=Signature]').click();
    }
    await setStyle(style);
    await page.locator('#labAudio').check();
    if (style === 'Evolution')
      assert.match(await page.locator('#labDescription').textContent(), /each edition/);
    for (const frame of style === 'Evolution' ? ['portrait'] : ['portrait', 'square', 'landscape']) {
      const name = style + '-' + frame;
      if (!stillNeeded(name + '.mp4')) continue;
      await setFrame(frame);
      await screenshot(name + '-preview', style === 'Signature' ? 14.5 : style === 'Evolution' ? 6 : 7.5);
      await lab.screenshot({ path: join(target, name + '-ui.png') });
      console.log(name, await page.locator('#labSupport').textContent());
      await capture('labMovie', name + '.mp4');
    }
  }
  if (!process.env.KEYKIN_STYLES || process.env.KEYKIN_STYLES.includes('Passport')) {
    await setFrame('portrait');
    for (const style of ['Box', 'Passport']) {
      await setStyle(style);
      if (stillNeeded(style + '.png')) await capture('labPng', style + '.png');
      if (style === 'Passport' && stillNeeded(style + '.gif')) await capture('labGif', style + '.gif');
    }
  }

  if (process.env.KEYKIN_STYLES === 'Lite') {
    await mkdir(join(target, 'lite'), { recursive: true });
    await setStyle('Box');
    await setFrame('square');
    assert(!(await page.locator('#labAudio').isChecked()));
    await capture('labMovie', 'lite/silent.mp4');
    await page.evaluate(() => Object.defineProperty(window, 'VideoEncoder', { value: undefined }));
    await setStyle('Passport');
    await page.waitForFunction(() =>
      document.getElementById('labSupport').textContent.includes('MP4 unavailable'),
    );
    assert.match(await page.locator('#labSupport').textContent(), /MP4 unavailable/);
    assert(await page.locator('#labMovie').isDisabled());
    assert(await page.locator('#labGif').isEnabled());
    assert(await page.locator('#labPng').isEnabled());
    await lab.screenshot({ path: join(target, 'lite/codec-fallback.png') });
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
