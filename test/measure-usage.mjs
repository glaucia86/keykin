// Run against a locally served Pages build. Always use a fresh browser profile and fictional data.
import { chromium } from '@playwright/test';
import { stat } from 'node:fs/promises';
import assert from 'node:assert/strict';

const url = new URL('#usage', process.argv[2] || 'http://127.0.0.1:4173/keykin/');
const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-unsafe-swiftshader'] });
try {
  const p = await browser.newPage({
    viewport: { width: 1280, height: 900 },
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
    timezoneId: 'UTC',
  });
  await p.clock.setFixedTime(new Date('2027-01-02T12:00:00Z'));
  await p.addInitScript(() => {
    window.paint = { lcp: 0, shift: 0 };
    new PerformanceObserver((list) => {
      window.paint.lcp = list.getEntries().at(-1).startTime;
    }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (!entry.hadRecentInput) window.paint.shift += entry.value;
      }
    }).observe({ type: 'layout-shift', buffered: true });
  });
  await p.goto(url.href);
  await p.locator('#usageDesk[open]').waitFor();
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(1000);
  const paint = await p.evaluate(() => window.paint);
  const dailyUsageBuckets = Array.from({ length: 365 }, (_, i) => ({
    startDate: new Date(Date.UTC(2026, 0, i + 1)).toISOString().slice(0, 10),
    tokens: i % 9 ? 1000000 + ((i * 37793) % 4000000) : 0,
  }));
  await p.click('#usageImport');
  await p.click('#alternative summary');
  await p.fill('#reportInput', JSON.stringify({ dailyUsageBuckets }));
  await p.click('#useReport');
  await p.locator('#usageAR').waitFor();
  await p.click('#usageSettings');
  const file = p.waitForEvent('download');
  await p.click('#usageExport');
  const bytes = (await stat(await (await file).path())).size;
  await p.click('#usageSave');
  await p.waitForFunction(() => document.getElementById('usageFeedback').textContent.includes('saved'));
  await p.click('#usagePrivacy .close');
  const result = await p.evaluate(async () => {
    const buttons = document.querySelectorAll('#usagePeriods button');
    const p95 = async (operation) => {
      const times = [];
      for (let i = 0; i < 32; i++) {
        await new Promise(requestAnimationFrame);
        const t = performance.now();
        await operation(i);
        times.push(performance.now() - t);
      }
      return times.sort((a, b) => a - b)[Math.ceil(0.95 * times.length) - 1];
    };
    const periodMs = await p95((i) => {
      buttons[i % 4].click();
      document.getElementById('usageNumbers').getBoundingClientRect();
    });
    const restoreMs = await p95(async () => {
      const [year] = await UsageStore.load();
      if (year.days.length !== 365) throw Error('Incomplete history');
    });
    return { periodMs, restoreMs };
  });
  const start = performance.now();
  await p.reload();
  await p.locator('#usageAR').waitFor();
  const reloadMs = performance.now() - start;
  console.log({ ...paint, ...result, reloadMs, bytes });
  assert(paint.lcp > 0);
  assert(bytes <= 20000);
} finally {
  await browser.close();
}
