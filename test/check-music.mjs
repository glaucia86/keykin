// Rebuild the two fictional editions from render-lab.mjs and compare their
// original signal to the decoded MP4, before and after the edition changes.
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
const dir = process.env.KEYKIN_OUT || 'test-results/films';
const browser = await chromium.launch({ channel: 'chromium' });
try {
  const p = await browser.newPage({ reducedMotion: 'reduce', serviceWorkers: 'block' });
  await p.goto('http://127.0.0.1:3000/keykin/');
  await p.locator('#castKeys button').nth(5).click();
  await p.locator('#demoDesk').click();
  for (const n of [1, 13]) {
    await p.locator('#make').click();
    if (!(await p.locator('#reportInput').isVisible())) await p.locator('#alternative summary').click();
    const dailyUsageBuckets = Array.from({ length: n }, (_, i) => ({
      startDate: '2026-01-' + String(i + 1).padStart(2, '0'),
      tokens: (i + 1) * 127,
    }));
    await p.locator('#reportInput').fill(JSON.stringify({ dailyUsageBuckets }));
    await p.locator('#useReport').click();
    await p.locator('#setup').waitFor({ state: 'hidden' });
  }
  const { track, bpm } = await p.evaluate(() => {
    const history = shelfEditions();
    const ref = labTrack({ style: 'Evolution', history, edition: currentEdition() });
    const bytes = new Uint8Array(ref.buffer);
    let str = '';
    for (let i = 0; i < bytes.length; i += 8192) str += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return { track: btoa(str), bpm: history.map((e) => e.bpm) };
  });
  const floats = (b) => new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4);
  const src = floats(Buffer.from(track, 'base64'));
  const dst = floats(
    execFileSync(
      'ffmpeg',
      ['-v', 'error', '-i', dir + '/Evolution-portrait.mp4', '-ac', '1', '-ar', '48000', '-f', 'f32le', '-'],
      { maxBuffer: 4e6 },
    ),
  );
  assert.equal(src.length, 480000);
  const slices = [0.25, 3, 5.1, 5.6, 7, 9.6].map((at) => {
    let best = -1,
      delay = 0;
    const first = Math.round(at * 48000);
    for (let lag = -2400; lag <= 2400; lag++) {
      let a = 0,
        b = 0,
        ab = 0;
      for (let i = first; i < first + 9600; i += 7) {
        const x = src[i],
          y = dst[i + lag];
        a += x * x;
        b += y * y;
        ab += x * y;
      }
      const correlation = ab / Math.sqrt(a * b);
      if (correlation > best) {
        best = correlation;
        delay = lag;
      }
    }
    return { at, delayMs: delay / 48, correlation: +best.toFixed(5) };
  });
  console.log({ bpm, slices });
  await writeFile(dir + '/waveform.json', JSON.stringify({ bpm, slices }, null, 2));
  assert.ok(slices.every((r) => Math.abs(r.delayMs) < 25 && r.correlation > 0.9));
} finally {
  await browser.close();
}
