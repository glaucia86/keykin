// Record the real import and interaction, including the page's Web Audio
// output. All files and generated data stay local. No OS share is invoked.
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
const base = new URL(process.env.KEYKIN_URL || 'http://127.0.0.1:4888/');
assert(['localhost', '127.0.0.1'].includes(base.hostname));
const target = process.env.KEYKIN_OUT || 'test-results/birth';
const temp = 'test-results/raw-birth';
await mkdir(target, { recursive: true });
await mkdir(temp, { recursive: true });
const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-unsafe-swiftshader'] });
try {
  const size = { width: 1056, height: 800 };
  const ctx = await browser.newContext({
    viewport: size,
    recordVideo: { dir: temp, size },
    reducedMotion: 'no-preference',
  });
  const page = await ctx.newPage();
  const start = Date.now();
  page.on('pageerror', (e) => console.error(e));
  await page.route('**/*', (r) =>
    new URL(r.request().url()).origin === base.origin ? r.continue() : r.abort(),
  );
  await page.addInitScript(() => {
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (...args) {
      if (args[0] === this.context.destination) {
        window.tap ??= this.context.createMediaStreamDestination();
        connect.call(this, window.tap);
      }
      return connect.apply(this, args);
    };
    Object.defineProperty(navigator, 'share', {
      value: () => {
        throw Error('Unexpected share');
      },
    });
  });
  await page.goto(new URL('studio/', base).href);
  await page.locator('.wrap .soundKey').first().click();
  await page.waitForFunction(() => !!window.tap);
  const offset = (Date.now() - start) / 1000;
  await page.evaluate(() => {
    const rec = new MediaRecorder(window.tap.stream, { mimeType: 'audio/webm;codecs=opus' });
    const chunks = [];
    rec.ondataavailable = (e) => chunks.push(e.data);
    rec.start(200);
    window.finish = () =>
      new Promise((resolve) => {
        rec.onstop = () => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.readAsDataURL(new Blob(chunks, { type: 'audio/webm' }));
        };
        rec.stop();
      });
  });
  const click = (id) => page.locator('#' + id).click();
  await click('make');
  await page.locator('#alternative summary').click();
  await page.locator('#reportInput').fill(
    JSON.stringify({
      dailyUsageBuckets: [
        { startDate: '2026-04-16', tokens: 934 },
        { startDate: '2026-07-11', tokens: 4321 },
        { startDate: '2026-09-15', tokens: 902 },
      ],
    }),
  );
  const begin = (Date.now() - start) / 1000 - 0.5;
  await click('useReport');
  await page.locator('#breakSeal').waitFor({ state: 'visible', timeout: 45000 });
  await page.screenshot({ path: join(target, 'seal.png') });
  await page.waitForTimeout(550);
  await click('breakSeal');
  await page.getByRole('button', { name: 'See passport' }).waitFor({ state: 'visible', timeout: 30000 });
  await page.screenshot({ path: join(target, 'birth.png') });
  await page.waitForTimeout(800);
  await click('breakSeal');
  await page.locator('#labStyle').waitFor({ state: 'visible' });
  await click('labReplay');
  await page.waitForTimeout(4300);
  await page.screenshot({ path: join(target, 'passport-screen.png') });
  const sound = await page.evaluate(() => window.finish());
  await writeFile(join(temp, 'audio.webm'), Buffer.from(sound.split(',')[1], 'base64'));
  await ctx.close();
  const video = await page.video().path();
  console.log({ begin, offset, video });
  execFileSync('ffmpeg', [
    '-y',
    '-v',
    'error',
    '-threads',
    '1',
    '-i',
    video,
    '-itsoffset',
    String(offset),
    '-i',
    join(temp, 'audio.webm'),
    '-ss',
    String(begin),
    '-c:v',
    'libx264',
    '-crf',
    '18',
    '-threads',
    '2',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-movflags',
    '+faststart',
    '-af',
    'aresample=async=1',
    join(target, 'birth-interactive.mp4'),
  ]);
} finally {
  await browser.close();
}
