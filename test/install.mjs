// Install and remove only the local review build in a disposable Chromium profile.
import { chromium } from '@playwright/test';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const manifestId = 'http://127.0.0.1:3000/keykin/';
const home = await mkdtemp(join(tmpdir(), 'kin-pwa-'));
const context = await chromium.launchPersistentContext('', {
  channel: 'chromium',
  headless: true,
  viewport: null,
  reducedMotion: 'reduce',
  env: {
    ...process.env,
    HOME: home,
    XDG_CONFIG_HOME: join(home, 'config'),
    XDG_DATA_HOME: join(home, 'data'),
    XDG_CACHE_HOME: join(home, 'cache'),
  },
});
let installed = false,
  cdp;
const info = { manifestId };
try {
  const p = await context.newPage();
  await p.goto(manifestId);
  await p.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  cdp = await context.newCDPSession(p);
  const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
  assert.deepEqual(installabilityErrors, []);
  info.installabilityErrors = installabilityErrors;
  await cdp.send('PWA.install', { manifestId, installUrlOrBundleUrl: manifestId });
  installed = true;
  info.installed = true;
  await cdp.send('PWA.changeAppUserSettings', { manifestId, displayMode: 'standalone' });
  info.state = await cdp.send('PWA.getOsAppState', { manifestId });
  await context.setOffline(true);
  const launched = context.waitForEvent('page');
  const { targetId } = await cdp.send('PWA.launch', { manifestId });
  assert.ok(targetId);
  const app = await launched;
  await app.locator('#create').waitFor();
  info.window = await app.evaluate(() => ({
    offline: !navigator.onLine,
    standalone: matchMedia('(display-mode: standalone)').matches,
    title: document.title,
    origin: location.href,
  }));
  assert.ok(info.window.offline && info.window.standalone && info.window.origin === manifestId);
  await app.screenshot({ path: process.env.KEYKIN_SCREENSHOT || 'test-results/pwa.png' });
} finally {
  try {
    if (installed) {
      await cdp.send('PWA.uninstall', { manifestId });
      info.uninstalled = true;
    }
  } finally {
    await context.close();
    console.log(JSON.stringify(info, null, 2));
  }
}
