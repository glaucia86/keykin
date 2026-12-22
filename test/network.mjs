// Intercept the public lookup before it reaches the network. No account required.
import { chromium, expect } from '@playwright/test';
import assert from 'node:assert/strict';
const origin = 'http://127.0.0.1:3000';
const browser = await chromium.launch({ channel: 'chromium' });
const blocked = [],
  attempted = [];
try {
  const page = await browser.newPage({ reducedMotion: 'reduce', serviceWorkers: 'block' });
  await page.route(/^https?:/, async (route) => {
    const u = new URL(route.request().url());
    if (u.origin === origin) return route.continue();
    blocked.push(u.hostname);
    await route.abort();
  });
  await page.addInitScript(() => {
    if (window.top !== window) return;
    const original = window.fetch.bind(window);
    window.testRequests = [];
    window.fetch = (url, init) => {
      if (!String(url).startsWith('https://api.github.com/')) return original(url, init);
      const record = {
        aborted: false,
        omitsCookies: init.credentials === 'omit',
        omitsReferrer: init.referrerPolicy === 'no-referrer',
        containsCounts: /19191919/.test(String(url)),
      };
      window.testRequests.push(record);
      return new Promise((_, reject) =>
        init.signal.addEventListener(
          'abort',
          () => {
            record.aborted = true;
            reject(init.signal.reason);
          },
          { once: true },
        ),
      );
    };
  });
  await page.goto(origin + '/keykin/studio/');
  await page.locator('#make').click();
  if (!(await page.locator('#reportInput').isVisible())) await page.locator('#alternative summary').click();
  await page
    .locator('#reportInput')
    .fill('{"dailyUsageBuckets":[{"startDate":"2026-01-02","tokens":19191919}]}');
  await page.locator('#useReport').click();
  await page.locator('#setup').waitFor({ state: 'hidden' });
  await page.locator('#settings').click();
  assert.deepEqual(await page.evaluate(() => window.testRequests), []);
  await page.locator('#user').fill('kin-fixture');
  await page.locator('#add').click();
  await page.waitForFunction(() => window.testRequests.length === 1);
  const latch = page.locator('#edit .airSwitch');
  const immediate = await latch.evaluate((button) => {
    button.click();
    return window.testRequests[0].aborted;
  });
  assert.equal(immediate, true);
  await expect(page.locator('#add')).toBeEnabled({ timeout: 15000 });
  await page.locator('#add').click();
  await expect(page.locator('#message')).toContainText('GitHub is blocked');
  await page.context().setOffline(true);
  await page.context().setOffline(false);
  await expect(latch).toBeChecked();
  await latch.click();
  attempted.push(...(await page.evaluate(() => window.testRequests)));
  assert.deepEqual(attempted, [
    { aborted: true, omitsCookies: true, omitsReferrer: true, containsCounts: false },
  ]);
  assert.deepEqual(blocked, []);
  console.log(
    JSON.stringify(
      {
        importPublicCalls: 0,
        mockedFetches: attempted,
        blockedNetworkRequests: blocked,
        abortedInsideClick: immediate,
        automaticRetries: 0,
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}
