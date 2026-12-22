// Warm only the static app in two independent profiles. All subsequent steps
// use the actual UI with networking disabled, including the first import.
import { chromium, expect } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const base = 'http://127.0.0.1:3000/keykin/';
const out = process.env.KEYKIN_OUT ?? 'test-results/transfer';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-unsafe-swiftshader'] });
const report = {
  coldImport: true,
  browser: browser.version(),
  synthetic: true,
  profiles: {},
  steps: [],
  issues: [],
};
const early = new Date('2026-12-23T12:00:00Z');
const late = new Date('2027-01-07T12:00:00Z');
async function prepare(name, mobile) {
  const context = await browser.newContext({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 960 },
    isMobile: mobile,
    hasTouch: mobile,
    reducedMotion: 'reduce',
    timezoneId: 'UTC',
  });
  const stats = (report.profiles[name] = {
    mobileEmulation: mobile,
    offlineNavigations: 0,
    workerResponses: 0,
  });
  context.on('page', (p) => p.on('pageerror', (err) => report.issues.push(err.message)));
  context.on('request', (r) => {
    if (/^https?:/.test(r.url()) && !r.url().startsWith(base))
      report.issues.push('Unexpected origin ' + new URL(r.url()).origin);
  });
  const warm = await context.newPage();
  await warm.clock.setFixedTime(mobile ? late : early);
  await warm.goto(base + 'studio/');
  await warm.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await warm.waitForFunction(() => !!navigator.serviceWorker.controller);
  await warm.close();
  await context.setOffline(true);
  context.on('requestfailed', (r) => {
    const pathname = new URL(r.url()).pathname;
    report.issues.push(pathname + ' ' + r.failure()?.errorText);
  });

  context.on('response', (r) => {
    if (!r.url().startsWith(base)) return;
    if (r.fromServiceWorker()) stats.workerResponses++;
    else report.issues.push('Uncached response ' + r.url());
  });
  return async (time) => {
    const p = await context.newPage();
    await p.clock.setFixedTime(time);
    const res = await p.goto(base + 'studio/');
    assert.ok(res?.fromServiceWorker());
    stats.offlineNavigations++;
    await expect(p.locator('#story .airSwitch')).toBeAttached();
    assert.equal(await p.evaluate(() => navigator.onLine), false);
    const reader = await p.locator('#readerFrame').elementHandle();
    assert.equal(await reader.getAttribute('sandbox'), 'allow-scripts');
    const frame = await reader.contentFrame();
    const isolation = await frame.evaluate(() => ({
      opaque: self.origin === 'null',
      noConnections: document
        .querySelector('meta[http-equiv="Content-Security-Policy"]')
        ?.content.split(';')
        .some((rule) => rule.trim() === "connect-src 'none'"),
    }));
    assert.deepEqual(isolation, { opaque: true, noConnections: true });
    stats.reader = isolation;
    return p;
  };
}
async function checkpoint(p, step) {
  const state = await p.evaluate(() => ({
    online: navigator.onLine,
    controlled: !!navigator.serviceWorker.controller,
    persistence: localStorage.getItem('keykin.collection.v1'),
    current: latestEdition()?.edition ?? 0,
    editions: (latestEdition() ? shelfEditions() : []).map((e) => ({
      serial: e.serial,
      edition: e.edition,
      year: e.year,
      tempo: e.bpm,
      archetype: e.archetype,
    })),
  }));
  assert.ok(state.controlled && !state.online);
  report.steps.push({ step, ...state });
  console.log(step, state.editions.length, 'edition(s)');
  return state;
}
async function ingest(p, year, days) {
  await p.locator('#make').click();
  await p.locator('#importYear').selectOption(String(year));
  if (!(await p.locator('#reportInput').isVisible())) await p.locator('#alternative summary').click();
  const dailyUsageBuckets = days.map((day, i) => ({ startDate: year + '-' + day, tokens: 9823457 + i }));
  await p.locator('#reportInput').fill(JSON.stringify({ dailyUsageBuckets }));
  await p.locator('#useReport').click();
  await expect(p.locator('#setup')).toBeHidden({ timeout: 15000 });
  await expect(p.locator('#numbers')).not.toBeChecked();
}
async function download(p, id) {
  const [file] = await Promise.all([p.waitForEvent('download'), p.locator('#' + id).click()]);
  assert.equal(await file.failure(), null);
  return file;
}
const shelf = (p) => p.locator('.studioTools [data-memory]').click();
const snapshot = (p) => p.evaluate(() => shelfEditions());
try {
  const desktop = await prepare('source', false);
  const mobile = await prepare('recipient', true);
  const source = await desktop(early);
  assert.equal(await source.evaluate(() => navigator.onLine), false);
  await ingest(source, 2026, ['11-04', '11-09']);
  const one = await checkpoint(source, 'source-2026');
  assert.equal(one.persistence, null);
  await source.clock.setFixedTime(late);
  const refreshed = await source.reload();
  assert.ok(refreshed.fromServiceWorker());
  report.profiles.source.offlineNavigations++;
  await expect(source.locator('#story .airSwitch')).toBeAttached();
  await ingest(source, 2027, ['01-02', '01-03']);
  const two = await checkpoint(source, 'source-2027');
  assert.deepEqual(
    two.editions.map((e) => e.year),
    [2026, 2027],
  );
  assert.equal(two.editions[1].serial, one.editions[0].serial);
  assert.notEqual(two.editions[1].tempo, two.editions[0].tempo);
  const editions = await snapshot(source);
  await shelf(source);
  await source.locator('#transfer summary').click();
  const backup = await readFile(await (await download(source, 'saveMemories')).path(), 'utf8');
  assert.doesNotMatch(backup, /dailyUsageBuckets|9823457|response_id|\.codex|startDate/);
  assert.equal(JSON.parse(backup).editions.length, 2);
  report.privateBackupBytes = Buffer.byteLength(backup);
  await source.close();
  const copy = await mobile(late);
  const initial = await checkpoint(copy, 'recipient-clean');
  assert.equal(initial.persistence, null);
  assert.deepEqual(initial.editions, []);
  await shelf(copy);
  await copy.locator('#transfer summary').click();
  await copy.locator('#memoryFile').setInputFiles({
    name: 'keykin-private-backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(backup),
  });
  await copy.locator('#applyMemory').click();
  await expect(copy.locator('#memoryNotice')).toContainText('Backup restored');
  assert.deepEqual(await snapshot(copy), editions);
  assert.equal((await checkpoint(copy, 'recipient-restored')).persistence, null);
  await copy.locator('#rememberHere').check();
  await expect(copy.locator('#memoryNotice')).toContainText('Saved on this device');
  await copy.close();
  const fresh = await mobile(late);
  await expect(fresh.locator('#coverage')).toContainText('EDITION 2');
  assert.deepEqual(await snapshot(fresh), editions);
  assert.equal((await checkpoint(fresh, 'recipient-new-tab')).persistence, 'enabled');
  await shelf(fresh);
  await expect(fresh.locator('#leftEdition')).toHaveValue('1');
  await expect(fresh.locator('#rightEdition')).toHaveValue('2');
  await fresh.screenshot({ path: join(out, 'collection.png'), scale: 'css' });
  await fresh.locator('#collection .close').click();
  await fresh.locator('.studioTools [data-lab=Passport]').click();
  await fresh.screenshot({ path: join(out, 'preview.png'), scale: 'css' });
  await fresh.locator('#labPng').click();
  await expect(fresh.locator('#labDownload')).toBeVisible({ timeout: 30000 });
  const passport = await download(fresh, 'labDownload');
  assert.equal(passport.suggestedFilename(), 'keykin-passport.png');
  const path = join(out, 'passport.png');
  await passport.saveAs(path);
  const png = await readFile(path);
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  const chunks = [];
  for (let i = 8; i < png.length; i += png.readUInt32BE(i) + 12)
    chunks.push(png.toString('ascii', i + 4, i + 8));
  assert.equal(chunks.at(-1), 'IEND');
  assert.ok(!chunks.some((type) => ['tEXt', 'zTXt', 'iTXt', 'eXIf'].includes(type)));
  const decoded = await fresh.evaluate(async (data) => {
    const bytes = Uint8Array.from(atob(data), (s) => s.charCodeAt(0));
    const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const { width, height } = image;
    const ctx = new OffscreenCanvas(width, height).getContext('2d');
    ctx.drawImage(image, 0, 0);
    image.close();
    const pixels = ctx.getImageData(0, 0, width, height).data;
    let opaque = 0,
      clear = 0;
    for (let i = 3; i < pixels.length; i += 4) {
      if (pixels[i] === 255) opaque++;
      else if (!pixels[i]) clear++;
    }
    return { width, height, opaque, clear };
  }, png.toString('base64'));
  assert.deepEqual([decoded.width, decoded.height], [720, 1280]);
  assert.ok(decoded.opaque > 100000 && decoded.clear > 100000);
  report.passport = { bytes: png.length, ...decoded, chunks: [...new Set(chunks)] };
  await fresh.screenshot({ path: join(out, 'export.png'), scale: 'css' });
  await checkpoint(fresh, 'passport-exported');
  assert.deepEqual(report.issues, []);
  await writeFile(join(out, 'transfer.json'), JSON.stringify(report, null, 2) + '\n');
  console.log('Offline transfer passed', report.profiles, report.passport);
} finally {
  await browser.close();
}
