import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const day = '2026-01-';
const input = (rows: number[]) =>
  JSON.stringify({
    dailyUsageBuckets: rows.map((tokens, i) => ({ startDate: day + String(i + 1).padStart(2, '0'), tokens })),
  });
async function start(page: Page) {
  await page.clock.setFixedTime(new Date('2026-02-12T12:00:00Z'));
  await page.goto('./#usage');
  await expect(page.locator('#usageBadge')).toHaveText('Sample data');
}
async function report(page: Page, text: string) {
  await page.locator('#usageImport').click();
  if (!(await page.locator('#reportInput').isVisible())) await page.locator('#alternative summary').click();
  await page.locator('#reportInput').fill(text);
  await page.locator('#useReport').click();
}

test('usage is private, usable offline and distinct from the Studio selection', async ({
  page,
  context,
}, info) => {
  test.skip(
    !['desktop-chromium', 'iphone-webkit', 'android-chromium', 'desktop-firefox'].includes(info.project.name),
    'Representative touch and desktop profiles',
  );
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await start(page);
  await expect(page.locator('#usageBars button')).toHaveCount(31);
  await page.locator('#usagePeriods button[data-period=year]').click();
  await expect(page.locator('#usageBars button')).toHaveCount(12);
  const network: string[] = [];
  await context.setOffline(true);
  page.on('request', (r) => {
    if (r.url().startsWith('http')) network.push(r.url());
  });
  await report(page, input([0, 11, 22, 33, 44, 55, 66, 77]));
  await expect(page.locator('#usageBadge')).toHaveText('Daily report');
  await expect(page.locator('#usageMoveCount')).toHaveText('3 / 5');
  await expect(page.locator('#usageNumbers')).toContainText('308');
  await expect(page.locator('#usageMap button').nth(0)).toHaveAccessibleName(/0 tokens/);
  await expect(page.locator('#usageMap button').nth(8)).toHaveAccessibleName(/No record/);
  await page.locator('#usageCustom').click();
  await page.locator('#usageFrom').fill('2026-01-03');
  await page.locator('#usageTo').fill('2026-01-04');
  await page.locator('#usageDates button').click();
  await expect(page.locator('#usageNumbers')).toContainText('55');
  await expect(page.locator('#usageDelta')).toContainText('400%');
  await page.locator('#usageTable summary').click();
  await expect(page.locator('#usageRows tr')).toHaveCount(2);
  await page.locator('#usageCustom').click();
  await page.locator('#usageNext').click();
  await expect(page.locator('#usageNone')).toBeVisible();
  await page.locator('#usagePrev').click();
  await expect(page.locator('#usageMoves button:enabled')).toHaveCount(3);
  await report(page, input([0]));
  await page.locator('#usageNo').click();
  await expect(page.locator('#usageNumbers')).toContainText('308');
  await report(page, input([0]));
  await page.locator('#usageYes').click();
  await expect(page.locator('#usageNumbers b').first()).toHaveText('0');
  await expect(page.locator('#usageMoveCount')).toHaveText('3 / 5');
  await expect(page.locator('#usageDesk')).toBeVisible();
  expect(await page.locator('#usageDesk').evaluate((d) => d.scrollWidth <= d.clientWidth)).toBeTruthy();
  expect(await page.evaluate(() => localStorage.getItem('keykin.usage.v1'))).toBeNull();
  // Page navigation can request the packaged favicon. Audit the entire data flow before leaving.
  expect(network).toEqual([]);
  await page.locator('#usageHome').click();
  expect(await page.locator('#edition').textContent()).toContain('SAMPLE');
  expect(errors).toEqual([]);
});

test('a local year transfers to a phone without source files or a change in time zone', async ({
  browser,
  baseURL,
}, info) => {
  test.skip(info.project.name !== 'desktop-chromium', 'Directory picker with a synthetic file');
  const desktop = await browser.newPage({
    baseURL,
    timezoneId: 'America/Sao_Paulo',
    reducedMotion: 'reduce',
  });
  const mobile = await browser.newPage({
    baseURL,
    timezoneId: 'Pacific/Auckland',
    viewport: { width: 360, height: 780 },
    hasTouch: true,
    isMobile: true,
    reducedMotion: 'reduce',
  });
  try {
    await desktop.addInitScript(() => {
      let total = 9823457;
      Object.defineProperty(window, 'showDirectoryPicker', {
        value: async () => ({
          name: 'sessions',
          kind: 'directory',
          requestPermission: async () => 'granted',
          async *values() {
            const name = 'rollout-2026-01-31T22-00-00-00000000-0000-0000-0000-000000000000.jsonl';
            const body = JSON.stringify({
              timestamp: '2026-01-31T22:00:00-03:00',
              type: 'token_usage_record',
              payload: { response_id: 'secret-id', usage: { total_tokens: total++ } },
            });
            yield { name, kind: 'file', getFile: async () => new File([body], name) };
          },
        }),
      });
    });
    await start(desktop);
    await desktop.locator('#usageImport').click();
    await desktop.locator('#chooseFolder').click();
    await expect(desktop.locator('#usageNumbers')).toContainText('9,823,457');
    await desktop.locator('#usageRefresh').click();
    await expect(desktop.locator('#usageNumbers')).toContainText('9,823,458');
    await desktop.locator('#usageSettings').click();
    const request = desktop.waitForEvent('download');
    await desktop.locator('#usageExport').click();
    const file = await request;
    const bytes = await readFile(await file.path());
    const text = bytes.toString();
    expect(JSON.parse(text)).toMatchObject({
      year: 2026,
      timeZone: 'America/Sao_Paulo',
      dailyUsageBuckets: [{ startDate: '2026-01-31', tokens: 9823458 }],
    });
    expect(text).not.toMatch(/secret|response_id|rollout|\.jsonl|mix|github|serial|\.codex/);
    expect(bytes.length).toBeLessThan(20000);
    await start(mobile);
    await mobile.locator('#usageImport').tap();
    await mobile
      .locator('#usageFile')
      .setInputFiles({ name: file.suggestedFilename(), mimeType: 'application/json', buffer: bytes });
    await expect(mobile.locator('#usageDate')).toHaveText('January 2026');
    await expect(mobile.locator('#usageStatus')).toContainText('America/Sao_Paulo');
    await expect(mobile.locator('#usageNumbers')).toContainText('9,823,458');
    await mobile.locator('#usageImport').tap();
    await mobile
      .locator('#usageFile')
      .setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
    await expect(mobile.locator('#importError')).toContainText('No data was replaced');
    await mobile.locator('#setup .close').click();
    await expect(mobile.locator('#usageNumbers')).toContainText('9,823,458');
    await desktop.locator('#usagePrivacy .close').click();
    await desktop.locator('#usageRecap').click();
    await expect(desktop.locator('#months button').nth(1)).toBeEnabled();
    await expect(desktop.locator('#months button').first()).toBeDisabled();
    await expect(desktop.locator('#numbers')).not.toBeChecked();
  } finally {
    await desktop.close();
    await mobile.close();
  }
});

test('saved usage survives a cold offline visit, stays out of guest links and can be erased across tabs', async ({
  page,
  context,
}, info) => {
  test.skip(info.project.name !== 'desktop-chromium', 'PWA and storage event lifecycle');
  await start(page);
  await report(page, input([9823457, 222, 321]));
  await expect(page.locator('#usageBadge')).toHaveText('Daily report');
  await page.locator('#usageSettings').click();
  await page.locator('#usageSave').click();
  await expect(page.locator('#usageFeedback')).toContainText('saved');
  expect(
    await page.evaluate(() => JSON.stringify(sessionStorage) + JSON.stringify(localStorage)),
  ).not.toContain('9823457');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.locator('#usagePrivacy .close').click();
  await page.locator('#usageHome').click();
  await expect(page.locator('#usageDesk')).toBeHidden();
  const second = await context.newPage();
  await second.addInitScript(() => {
    indexedDB.open = new Proxy(indexedDB.open, {
      apply(target, receiver, args) {
        if (args[0] === 'keykin.usage.v1') performance.mark('usage-database-open');
        return Reflect.apply(target, receiver, args);
      },
    });
  });
  await second.goto('./#kin=ABRMSA');
  await expect(second.locator('#first')).toHaveText('Piko');
  await expect(second.locator('#usageDesk')).toBeHidden();
  await expect(second.locator('#usageNumbers')).toBeEmpty();
  expect(await second.evaluate(() => performance.getEntriesByName('usage-database-open').length)).toBe(0);
  await second.locator('[data-open-usage]:visible').first().click();
  await expect(second.locator('#usageNumbers')).toContainText('9,824,000');
  await context.setOffline(true);
  await second.goto('./');
  await expect(second.locator('#usageNumbers')).toContainText('9,824,000');
  await second.locator('#usageSettings').click();
  await second.locator('#usageErase').click();
  await second.locator('#usageYes').click();
  for (const tab of [page, second]) {
    await expect(tab.locator('#usageBadge')).toHaveText('Sample data');
    await expect(tab.locator('#usageNumbers')).not.toContainText('9,824,000');
  }
  expect(await page.evaluate(() => localStorage.getItem('keykin.usage.v1'))).toBeNull();
  await second.reload();
  await expect(second.locator('#usageDesk')).toBeHidden();
});

test('a missing WebGL context leaves real totals and private transfer available', async ({ page }, info) => {
  test.skip(info.project.name !== 'android-chromium', 'Simulated missing WebGL');
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
      apply(target, self, args) {
        return args[0] === 'webgl2' ? null : Reflect.apply(target, self, args);
      },
    });
  });
  await start(page);
  await report(page, input([22, 34]));
  await expect(page.locator('#usageNumbers')).toContainText('56');
  await expect(page.locator('#usageDance')).toBeDisabled();
  await page.locator('#usageSettings').tap();
  await expect(page.locator('#usageExport')).toBeEnabled();
});

test('an unsaved tab never adopts another tab’s stored totals or consent', async ({
  page,
  context,
}, info) => {
  test.skip(info.project.name !== 'desktop-chromium', 'Two independent local histories');
  await start(page);
  await report(page, input([350]));
  await expect(page.locator('#usageNumbers')).toContainText('350');
  const second = await context.newPage();
  await start(second);
  await report(second, input([1100]));
  await expect(second.locator('#usageNumbers')).toContainText('1,100');
  await second.locator('#usageSettings').click();
  await second.locator('#usageSave').click();
  await expect(second.locator('#usageFeedback')).toContainText('saved');
  await expect(page.locator('#usageNotice')).toContainText('private to this tab');
  await expect(page.locator('#usageNumbers')).toContainText('350');
  await page.locator('#usageSettings').click();
  await expect(page.locator('#usageSave')).not.toBeChecked();
  await page.locator('#usageErase').click();
  await page.locator('#usageYes').click();
  await expect(page.locator('#usageBadge')).toHaveText('Sample data');
  await second.reload();
  await expect(second.locator('#usageNumbers')).toContainText('1,100');
  await second.close();
});
