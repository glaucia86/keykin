import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// No real activity. Simulate the clock in the parent, keeping the reader
// sandbox and the browser's own IndexedDB implementation in use.
type IdentityApi = Window & {
  currentEdition(): Edition;
  shelfEditions(): Edition[];
  rememberKin(action: string): number;
  countKin(action: string): number;
  visitKin(): void;
  archetypeFor(signals: ActivitySignals, active: number): string;
};
async function ingest(page: Page, year: number, dates: string[]) {
  await expect(page.locator('#story .airSwitch')).toBeAttached();
  await page.locator('#make').click();
  await page.locator('#importYear').selectOption(String(year));
  const input = page.locator('#reportInput');
  if (!(await input.isVisible())) await page.locator('#alternative summary').click();
  const dailyUsageBuckets = dates.map((date, i) => ({ startDate: year + '-' + date, tokens: 9823457 + i }));
  await input.fill(JSON.stringify({ dailyUsageBuckets }));
  await page.locator('#useReport').click();
  await expect(page.locator('#setup')).toBeHidden();
  await expect(page.locator('#numbers')).not.toBeChecked();
}
const readEdition = (page: Page) => page.evaluate(() => (window as unknown as IdentityApi).currentEdition());
const shelf = (page: Page) => page.locator('.studioTools [data-memory]').click();
async function exportJSON(page: Page, button: string) {
  const downloaded = page.waitForEvent('download');
  await page.locator('#' + button).click();
  return readFile(await (await downloaded).path(), 'utf8');
}

test('reimport, 2027 shelf, opt-in persistence and separate private/public files', async ({
  page,
  context,
  browser,
  baseURL,
}, info) => {
  test.setTimeout(180000);
  await page.clock.setFixedTime(new Date('2026-12-23T12:00:00Z'));
  await page.goto('studio/');
  await expect(page.locator('#story .airSwitch')).toBeAttached();
  await ingest(page, 2026, ['11-04', '11-09']);
  const first = await readEdition(page);
  expect(first.kin.antenna).toBe(0);
  expect(first.kin.eyeColor).toBe('#f2f6ff');
  expect(first.archetype).toBe('The Explorer');
  await ingest(page, 2026, ['11-04', '11-09']);
  expect(await readEdition(page)).toEqual(first);
  expect(await page.evaluate(() => localStorage.getItem('keykin.collection.v1'))).toBeNull();
  await shelf(page);
  await page.locator('#rememberHere').check();
  await expect(page.locator('#memoryNotice')).toContainText('Saved on this device');
  await page.clock.setFixedTime(new Date('2027-01-07T12:00:00Z'));
  await page.reload();
  await expect.poll(async () => (await readEdition(page)).serial).toBe(first.serial);
  await ingest(page, 2027, ['01-02', '01-03']);
  const next = await readEdition(page);
  expect(next).toMatchObject({
    serial: first.serial,
    born: first.born,
    edition: 2,
    year: 2027,
    archetype: 'Weekend Warrior',
  });
  expect(next.kin.name).toBe(first.kin.name);
  expect(next.bpm).not.toBe(first.bpm);
  expect(next.melody).not.toEqual(first.melody);
  await shelf(page);
  await expect(page.locator('#leftEdition')).toHaveValue('1');
  await expect(page.locator('#rightEdition')).toHaveValue('2');
  expect(await page.locator('#collection').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  if (process.env.KEYKIN_EVIDENCE && info.project.name.includes('chromium')) {
    await info.attach('Two private editions', {
      body: await page.screenshot({ scale: 'css', caret: 'initial' }),
      contentType: 'image/png',
    });
  }
  await page.locator('#transfer summary').click();
  const backup = await exportJSON(page, 'saveMemories');
  expect(backup).not.toMatch(/dailyUsageBuckets|9823457|response_id|\.codex|startDate/);
  expect(JSON.parse(backup).editions).toHaveLength(2);
  const publicData = await exportJSON(page, 'saveAppearance');
  expect(JSON.parse(publicData)).toEqual({
    kind: 'keykin.public',
    version: 1,
    code: expect.stringMatching(/^[A-Z2-9]{3}-[A-Z2-9]{3}$/),
  });
  if (process.env.KEYKIN_EVIDENCE) {
    await info.attach('Synthetic private backup', { body: backup, contentType: 'application/json' });
    await info.attach('Synthetic public Kin', { body: publicData, contentType: 'application/json' });
  }
  const malformed = JSON.parse(backup);
  malformed.editions[1].melody[3] = 999;
  const file = (text: string) => ({
    name: 'fixture.json',
    mimeType: 'application/json',
    buffer: Buffer.from(text),
  });
  await page.locator('#memoryFile').setInputFiles(file(JSON.stringify(malformed)));
  await expect(page.locator('#memoryNotice')).toContainText('Invalid');
  expect(await readEdition(page)).toEqual(next);
  await page.locator('#memoryFile').setInputFiles(file(backup));
  await page.locator('#cancelMemory').click();
  expect(await readEdition(page)).toEqual(next);
  // Test a second tab with no inherited sessionStorage, and a clean browser
  // context which cannot inherit either IndexedDB or sessionStorage.
  const second = await context.newPage();
  await second.clock.setFixedTime(new Date('2027-01-07T12:00:00Z'));
  await second.goto('studio/');
  await expect(second.locator('#story .airSwitch')).toBeAttached();
  await expect.poll(async () => (await readEdition(second)).edition).toBe(2);
  await expect(second.locator('#coverage')).toContainText('EDITION 2');
  // Firefox without WebGL hides duo portraits. No GitHub lookup is submitted.
  if (await second.locator('#duoOpen').isVisible()) {
    await second.locator('#duoOpen').click();
    await expect(second.locator('#duoDescription')).toContainText('2027');
  }
  await second.close();
  const separate = await browser.newContext({ baseURL, reducedMotion: 'reduce' });
  try {
    const copy = await separate.newPage();
    await copy.clock.setFixedTime(new Date('2027-01-07T12:00:00Z'));
    await copy.goto('studio/');
    await expect(copy.locator('#story .airSwitch')).toBeAttached();
    await shelf(copy);
    await copy.locator('#transfer summary').click();
    await copy.locator('#appearanceFile').setInputFiles(file(publicData));
    await expect(copy.locator('#first')).toHaveText(first.kin.name);
    const visitor = await readEdition(copy);
    expect(visitor.serial).not.toBe(first.serial);
    expect(visitor.born).toBe('Unknown');
    expect(visitor.kin).toMatchObject({
      name: next.kin.name,
      eyeColor: next.kin.eyeColor,
      antenna: next.kin.antenna,
      texture: next.kin.texture,
    });
    await shelf(copy);
    await copy.locator('#transfer summary').click();
    await copy.locator('#memoryFile').setInputFiles(file(backup));
    await copy.locator('#applyMemory').click();
    await expect(copy.locator('#memoryNotice')).toContainText('Backup restored');
    expect(await readEdition(copy)).toEqual(next);
    await copy.goto('studio/?from=fixture#kin=ABRMSA');
    await expect(copy.locator('#first')).toHaveText('Piko');
    await expect
      .poll(() => copy.evaluate(() => (window as unknown as IdentityApi).shelfEditions().length))
      .toBe(2);
  } finally {
    await separate.close();
  }
  await page.locator('#eraseMemories').click();
  await page.locator('#applyMemory').click();
  await expect(page.locator('#memoryNotice')).toContainText('Memories erased');
  await expect(page.locator('#leftSpecs')).toBeEmpty();
  await expect(page.locator('#collection')).not.toContainText(first.serial);
  await page.reload();
  await expect(page.locator('#edition')).toContainText('SAMPLE');
  expect(await page.evaluate(() => localStorage.getItem('keykin.collection.v1'))).toBeNull();
});

test('four independent keepsakes, week reunion and seven activity profiles', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-01-05T12:00:00Z'));
  await page.goto('studio/');
  await ingest(page, 2026, ['01-04']);
  await page.evaluate(() => {
    const api = window as unknown as IdentityApi;
    window.addEventListener('kin:memory', (e) => {
      document.body.dataset.gifts =
        (document.body.dataset.gifts ?? '') + ' ' + (e as CustomEvent<string>).detail;
    });
    for (let i = 0; i < 101; i++) api.rememberKin('night');
  });
  expect((await readEdition(page)).kin.badges).toBe(0);
  for (const [date, mask] of [
    ['2026-01-12', 1],
    ['2026-02-04', 3],
    ['2027-01-05', 11],
  ] as const) {
    await page.clock.setFixedTime(new Date(date + 'T12:00:00Z'));
    await page.evaluate(() => (window as unknown as IdentityApi).visitKin());
    expect((await readEdition(page)).kin.badges).toBe(mask);
  }
  await page.evaluate(() => {
    for (let i = 0; i < 100; i++) (window as unknown as IdentityApi).rememberKin('pet');
  });
  expect((await readEdition(page)).kin.badges).toBe(15);
  await expect.poll(() => page.evaluate(() => document.body.dataset.gifts)).toContain('century');
  expect(await page.evaluate(() => document.body.dataset.gifts)).toMatch(
    /reunion.*week.*month.*birthday.*century/,
  );
  const types = await page.evaluate(() => {
    const profiles: Partial<ActivitySignals>[] = [
      { period: 4 },
      { period: 1 },
      { span: 3 },
      { cluster: true },
      { weekends: 65 },
      { cadence: 80 },
      {},
    ];
    return profiles.map((extra) =>
      (window as unknown as IdentityApi).archetypeFor(
        { period: 0, span: 0, weekends: 0, cadence: 0, cluster: false, motif: [], ...extra },
        8,
      ),
    );
  });
  if (process.env.KEYKIN_EVIDENCE) {
    await test.info().attach('Milestone events and profiles', {
      body: JSON.stringify(
        {
          profiles: types,
          events: await page.evaluate(() => document.body.dataset.gifts),
          badgeMask: (await readEdition(page)).kin.badges,
        },
        null,
        2,
      ),
      contentType: 'application/json',
    });
    if (test.info().project.name.includes('chromium')) {
      await shelf(page);
      await expect(page.locator('#keepsakes .earned')).toHaveCount(4);
      await test.info().attach('Four keepsakes', {
        body: await page.screenshot({ scale: 'css', caret: 'initial' }),
        contentType: 'image/png',
      });
    }
  }
  expect(types).toEqual([
    'Night Owl',
    'Early Builder',
    'Deep Diver',
    'Burst Coder',
    'Weekend Warrior',
    'The Consistent',
    'The Explorer',
  ]);
});
