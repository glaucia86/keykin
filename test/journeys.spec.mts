import { readFile } from 'node:fs/promises';
import { test as base, devices, expect, type Locator, type Page } from '@playwright/test';

// Opt-in proof captures use only public demo data or synthetic fixtures.
async function capture(page: Page, name: string) {
  // Playwright injects an inline style to sync WebKit screenshots. Use the
  // trace's screencast there so the application's CSP stays in force.
  if (!process.env.KEYKIN_EVIDENCE || page.context().browser()?.browserType().name() === 'webkit') return;
  const body = await page.screenshot({ scale: 'css', caret: 'initial' });
  await test.info().attach(name, { body, contentType: 'image/png' });
}

const test = base.extend<{ press: (control: Locator) => Promise<void> }>({
  press: async ({ hasTouch }, use) => {
    await use((control) => (hasTouch ? control.tap() : control.click()));
  },
  page: async ({ page, baseURL }, use) => {
    const issues: string[] = [];
    page.on('pageerror', (error) => issues.push(error.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') issues.push(msg.text());
    });
    page.on('response', (response) => {
      if (response.status() >= 400) issues.push(response.status() + ' ' + new URL(response.url()).pathname);
    });
    // These journeys need no remote services, including GitHub.
    await page.context().route(/^https?:/, async (route) => {
      if (baseURL && route.request().url().startsWith(baseURL)) return route.continue();
      issues.push('Unexpected request to ' + new URL(route.request().url()).origin);
      await route.abort();
    });
    await use(page);
    expect(issues).toEqual([]);
  },
});

async function open(page: Page, route = './') {
  await page.goto(route);
  await expect(page.locator('#story .airSwitch')).toBeAttached();
  await expect(page.locator('body')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

test('both entry points identify the same project-scoped standalone app', async ({
  page,
  browserName,
  browser,
  launchOptions,
  baseURL,
  hasTouch,
  isMobile,
  viewport,
  deviceScaleFactor,
  userAgent,
}) => {
  for (const route of ['./', 'studio/']) {
    await open(page, route);
    const manifest = page.locator('link[rel=manifest]');
    await expect(manifest).toHaveJSProperty('href', baseURL + 'manifest.json');
    await expect(page.locator('link[rel=apple-touch-icon]')).toHaveJSProperty(
      'href',
      baseURL + 'icons/apple-touch-icon.png',
    );
  }
  // The normal test fixture is incognito and always rejects PWA installation.
  // Chromium can check real installability in a disposable non-incognito profile.
  if (browserName !== 'chromium') return;
  const profile = await browser.browserType().launchPersistentContext('', {
    channel: 'chromium',
    ...launchOptions,
    baseURL,
    hasTouch,
    isMobile,
    viewport,
    deviceScaleFactor,
    userAgent,
    reducedMotion: 'reduce',
  });
  try {
    const tab = await profile.newPage();
    const cdp = await profile.newCDPSession(tab);
    for (const route of ['./', 'studio/']) {
      await open(tab, route);
      const { errors, manifest } = await cdp.send('Page.getAppManifest');
      expect(errors).toEqual([]);
      expect(manifest).toMatchObject({
        id: baseURL,
        startUrl: baseURL,
        scope: baseURL,
        display: 'kStandalone',
      });
      const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
      expect(installabilityErrors).toEqual([]);
      await test.info().attach('Chromium manifest ' + route, {
        body: JSON.stringify({ manifest, errors, installabilityErrors }, null, 2),
        contentType: 'application/json',
      });
    }
  } finally {
    await profile.close();
  }
});

test('recover from a malformed report, import twice offline and clear the recap', async ({
  page,
  context,
  press,
}) => {
  await open(page);
  await capture(page, 'home');
  await press(page.locator('#lead .airSwitch'));
  await press(page.locator('#create'));
  const input = page.locator('#reportInput');
  await press(page.locator('#alternative summary'));
  await input.fill('{"dailyUsageBuckets":[{"startDate":"invalid","tokens":42}]}');
  await press(page.locator('#useReport'));
  await expect(page.getByRole('alert')).toContainText('valid 2026 daily token report');
  await capture(page, 'invalid-report');
  const requests: string[] = [];
  page.on('request', (request) => {
    if (/^https?:/.test(request.url())) requests.push(new URL(request.url()).pathname);
  });
  await context.setOffline(true);
  for (const tokens of [1200, 3400]) {
    if (!(await input.isVisible())) {
      await press(page.locator('#make'));
      if (!(await input.isVisible())) await press(page.locator('#alternative summary'));
    }
    await input.fill(JSON.stringify({ dailyUsageBuckets: [{ startDate: '2026-01-12', tokens }] }));
    await press(page.locator('#useReport'));
    await expect(page.locator('#setup')).toBeHidden();
    await expect(page.locator('#details')).toContainText(tokens.toLocaleString('en-US') + ' tokens');
    await expect(page.locator('#story .connectivity')).toHaveText('OFFLINE MODE • VERIFIED');
    await expect(input).toHaveValue('');
    await expect(page.locator('#story .connectivity')).toBeVisible();
    if (tokens === 3400) {
      await page.locator('#story .connectivity').scrollIntoViewIfNeeded();
      await capture(page, 'offline-recap');
    }
  }
  // A checked switch alone is insufficient. Attempt the public action on
  // either side of reconnection and check both the reason and the traffic.
  await press(page.locator('#settings'));
  const lookup = async (reason: RegExp) => {
    await page.locator('#user').fill('keykin-demo-2026');
    await press(page.locator('#add'));
    await expect(page.locator('#message')).toHaveText(reason);
    await page.locator('#user').clear();
    await expect(page.locator('#message')).toBeEmpty();
  };
  await lookup(/blocked while offline/i);
  await context.setOffline(false);
  await expect(page.locator('#edit .connectivity')).toBeHidden();
  await lookup(/blocked.*air-gap/i);
  await press(page.locator('#edit .close'));
  await test.info().attach('HTTP requests during imports and blocked lookups', {
    body: JSON.stringify(requests),
    contentType: 'application/json',
  });
  expect(requests).toEqual([]);
  await expect(page.locator('#story .connectivity')).toBeHidden();
  await expect(page.locator('#story .airSwitch')).toBeChecked();
  await press(page.locator('#startAgain'));
  await expect(page.locator('#edition')).toContainText('SAMPLE');
  await expect(page.locator('#sourceDetails')).toBeHidden();
});

test('enter a Kin Code and follow private and legacy links', async ({ page, press, baseURL }) => {
  await open(page);
  await press(page.locator('#directCode'));
  const code = page.getByLabel('Your Kin Code', { exact: true });
  await code.fill('INVALID');
  await press(page.locator('#loadKin'));
  await expect(page.locator('#codeStatus')).toContainText('six characters');
  await code.fill('A4N-MFB');
  await press(page.locator('#loadKin'));
  await expect(page.locator('#first')).toHaveText('Numa');
  const urls: string[] = [];
  page.on('request', (req) => urls.push(req.url()));
  await open(page, 'studio/?keep=1#kin=ABRMSA');
  await expect(page.locator('#first')).toHaveText('Piko');
  await expect(page).toHaveURL(baseURL + 'studio/?keep=1');
  expect(urls.some((url) => url.includes('ABRMSA'))).toBe(false);
  await open(page, './?kin=A4NMFB');
  await expect(page.locator('#first')).toHaveText('Numa');
  await expect(page).toHaveURL('./');
});

test('open private import and return to its trigger', async ({ page, press, hasTouch }) => {
  await open(page);
  const create = page.getByRole('button', { name: 'Create my Keykin', exact: true }).first();
  const setup = page.getByRole('dialog', { name: 'Meet your Keykin.' });
  await press(create);
  await expect(setup).toBeVisible();
  if (hasTouch) {
    await press(setup.getByRole('button', { name: 'Close', exact: true }));
  } else {
    await setup.getByRole('button', { name: 'Close', exact: true }).focus();
    for (const key of ['Shift+Tab', 'Tab']) {
      await page.keyboard.press(key);
      await expect(setup.locator(':focus')).toHaveCount(1);
    }
    await page.keyboard.press('Escape');
  }
  await expect(setup).toBeHidden();
  await expect(create).toBeFocused();
});

test('switch companions, explore the studio, play a film and save a Holo Card', async ({
  page,
  press,
  browserName,
}) => {
  await open(page);
  await press(page.getByRole('button', { name: 'Meet Numa' }));
  await expect(page.locator('#still[hidden], #watchSample:disabled')).toHaveCount(1);
  if (await page.locator('#watchSample').isDisabled()) {
    // Some headless Firefox environments cannot create a WebGL 2 context.
    expect(browserName).toBe('firefox');
    await expect(page.locator('#still')).toBeVisible();
    await expect(page.locator('.introPal p')).toContainText('WebGL 2');
    await press(page.locator('#trySample'));
    await expect(page.locator('#gpuNote')).toBeVisible();
    await expect(page.locator('#save')).toBeDisabled();
    test.info().annotations.push({
      type: 'coverage',
      description: 'WebGL unavailable. Verified static fallback only.',
    });
    return;
  }
  await expect(page.locator('#announcements')).toContainText('Numa');
  await press(page.locator('#trySample'));
  for (const id of ['night', 'explode', 'xray']) {
    const button = page.locator('#' + id);
    await press(button);
    await expect(button).toHaveAttribute('aria-pressed', 'true');
  }
  await expect(page.locator('#exhibit')).toHaveAttribute('data-lighting', '3am');
  await expect(page.locator('#callouts')).toBeVisible();
  await page.locator('#workbench').scrollIntoViewIfNeeded();
  await capture(page, '3am');
  await press(page.locator('#xray'));
  await press(page.locator('#watch'));
  await expect(page.locator('#player')).toBeVisible();
  await press(page.locator('#take'));
  await expect(page.locator('#export')).toBeVisible();
  await press(page.getByRole('button', { name: 'Holo Card' }));
  await expect(page.locator('#holoCard')).toBeVisible();
  await page.locator('#holoCard').scrollIntoViewIfNeeded();
  await capture(page, 'card-preview');
  const pending = page.waitForEvent('download', { timeout: 15000 });
  await press(page.getByRole('button', { name: 'Save PNG' }));
  const file = await pending;
  expect(file.suggestedFilename()).toMatch(/-holo\.png$/);
  expect(await file.failure()).toBeNull();
  const png = await readFile(await file.path());
  expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1512]);
  if (process.env.KEYKIN_EVIDENCE)
    await test.info().attach('card-saved', { body: png, contentType: 'image/png' });
  await press(page.locator('#export .close'));
  await expect(page.locator('#watch')).toBeFocused();
});

test('Key Rush fits a landscape screen through the final beat', async ({
  page,
  press,
  hasTouch,
  browserName,
}) => {
  const landscape = devices[browserName === 'webkit' ? 'iPhone 16 landscape' : 'Pixel 9 landscape'];
  await page.setViewportSize(hasTouch ? landscape.viewport : { width: 1280, height: 720 });
  await open(page, './#rush');
  const game = page.locator('#rush');
  await expect(page.locator('#rush[open],#watchSample:disabled')).toHaveCount(1);
  if (!(await game.isVisible())) {
    expect(page.context().browser()?.browserType().name()).toBe('firefox');
    await expect(page.locator('#watchSample')).toBeDisabled();
    await expect(page.locator('#playRush')).toBeHidden();
    test.info().annotations.push({
      type: 'coverage',
      description: 'WebGL unavailable. Verified static fallback only.',
    });
    return;
  }
  const fits = async () => expect(await game.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await fits();
  await capture(page, 'rush-start');
  const tapper = page.locator('#tapper');
  await press(tapper);
  await expect(game.locator('#steps > *')).toHaveCount(12);
  await press(tapper);
  await expect(game.locator('#steps > .good, #steps > .miss')).toHaveCount(12, { timeout: 35000 });
  await expect(page.locator('#rewardRow')).toBeVisible();
  await fits();
  await capture(page, 'rush-end');
  await press(game.getByRole('button', { name: 'Close game' }));
  await expect(game).toBeHidden();
});
