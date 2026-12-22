// Verify a full worker upgrade without publishing a second build.
import { chromium } from '@playwright/test';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

let upgrade = false;
const server = createServer(async (req, res) => {
  if (req.url === '/observer')
    return res.writeHead(200, { 'content-type': 'text/html' }).end('<title>Cache observer</title>');
  const path = new URL(req.url, 'http://localhost').pathname;
  if (!/^\/keykin\/[\w.\/-]*$/.test(path) || path.includes('..')) return res.writeHead(404).end();
  const asset = path.slice(8) + (path.endsWith('/') ? 'index.html' : '');
  try {
    let bytes = await readFile(new URL('../site/' + asset, import.meta.url));
    const type = {
      js: 'text/javascript',
      html: 'text/html',
      png: 'image/png',
      css: 'text/css',
      json: 'application/json',
      woff2: 'font/woff2',
      webp: 'image/webp',
      jpg: 'image/jpeg',
    };
    if (asset === 'sw.js' && upgrade)
      bytes = bytes
        .toString()
        .replace(/const version = prefix \+ '[a-f0-9]+';/, "const version = prefix + 'next';");
    res
      .writeHead(200, {
        'content-type': type[asset.split('.').pop()] || 'application/octet-stream',
        'cache-control': 'no-store',
      })
      .end(bytes);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + server.address().port + '/keykin/';
let browser;
try {
  browser = await chromium.launch({ channel: 'chromium' });
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const first = await context.newPage();
  await first.goto(origin + 'studio/');
  await first.evaluate(async () => {
    await navigator.serviceWorker.ready;
    await caches.open('unrelated');
  });
  await first.waitForFunction(() => !!navigator.serviceWorker.controller);
  const key = await first.evaluate(async () =>
    (await caches.keys()).find((k) => k.startsWith('keykin-static:')),
  );
  assert.ok(key);
  await first.locator('#make').click();
  if (!(await first.locator('#reportInput').isVisible())) await first.locator('#alternative summary').click();
  await first.locator('#reportInput').fill('{"dailyUsageBuckets":[{"startDate":"2026-01-01","tokens":100}]}');
  await first.locator('#useReport').click();
  await first.locator('#setup').waitFor({ state: 'hidden' });
  const serial = await first.evaluate(() => currentEdition().serial);
  await first.locator('.studioTools [data-memory]').click();
  await first.locator('#rememberHere').check();
  await first
    .getByText(/Saved on this device/)
    .first()
    .waitFor();
  upgrade = true;
  await first.evaluate(async () => {
    await (await navigator.serviceWorker.ready).update();
  });
  await first.waitForFunction(
    async () => (await navigator.serviceWorker.ready).waiting?.state === 'installed',
  );
  assert.ok(await first.evaluate((k) => caches.has(k), key));
  const next = await context.newPage();
  // Observe outside the worker scope. Opening another studio immediately
  // can keep the older worker in use until the last client is released.
  await next.goto(origin + '../observer');
  await first.close();
  await next.evaluate(async (key) => {
    const deadline = performance.now() + 30000;
    while (await caches.has(key)) {
      if (performance.now() > deadline) throw Error('old cache still active');
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }, key);
  await next.goto(origin + 'studio/');
  await context.setOffline(true);
  await next.reload();
  await next.waitForFunction(
    (s) => typeof currentEdition === 'function' && currentEdition().serial === s,
    serial,
  );
  const result = await next.evaluate(async () => {
    const ids = await caches.keys();
    const cache = await caches.open(ids.find((k) => k.endsWith(':next')));
    const keys = (await cache.keys()).map((r) => r.url);
    return {
      ids,
      files: keys.length,
      scope: keys.every((u) => u.startsWith(location.origin + '/keykin/') && !/[?#]/.test(u)),
      offline: !navigator.onLine,
      editions: shelfEditions().length,
    };
  });
  assert.ok(
    result.ids.includes('unrelated') &&
      !result.ids.includes(key) &&
      result.scope &&
      result.files > 20 &&
      result.offline &&
      result.editions === 1,
  );
  console.log(JSON.stringify({ previous: key, preservedSerial: true, ...result }, null, 2));
} finally {
  await browser?.close();
  server.close();
}
