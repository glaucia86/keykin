// Reuse a single tab so subsequent visits exercise real session restoration.
// Only local clock and keyboard/pointer timing are simulated.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const url = new URL(process.env.KEYKIN_URL || 'http://127.0.0.1:4313/');
assert.ok(['127.0.0.1', 'localhost'].includes(url.hostname));
const out = process.env.KEYKIN_OUT || 'test-results/encounters';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-unsafe-swiftshader'] });
const timeline = [],
  errors = [];
const start = new Date('2026-03-12T00:30:00Z');
try {
  const page = await browser.newPage({
    viewport: { width: 1320, height: 920 },
    timezoneId: 'UTC',
    reducedMotion: 'no-preference',
    locale: 'en-US',
  });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/*', (route) => {
    const address = new URL(route.request().url());
    if (address.origin === url.origin || !address.protocol.startsWith('http')) return route.continue();
    errors.push('unexpected external request');
    return route.abort();
  });
  await page.clock.install({ time: start });
  await page.clock.pauseAt(new Date(+start + 5000));
  const click = (selector) => page.locator(selector).evaluate((b) => b.click());
  const step = async (count) => {
    for (let i = 0; i < count; i++) await page.clock.fastForward(187);
  };
  async function open(hour) {
    if (hour === 0) await page.goto(url.href);
    else {
      await page.clock.setSystemTime(new Date(Date.UTC(2026, 2, 12, hour, 30)));
      await page.reload();
    }
    await page.evaluate(() => document.fonts.ready);
    await page.waitForSelector('#lead .airSwitch', { state: 'attached' });
    await step(2);
    assert.equal(await page.evaluate(() => new Date().getHours()), hour);
  }
  async function capture(file, expected, prank = false) {
    const state = await page.evaluate(() => {
      const tag = document.querySelector('#stage');
      const roaming = document.querySelector('#wandering');
      const button = document.querySelector('#create');
      const r = button.getBoundingClientRect();
      const center = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return {
        localHour: new Date().getHours(),
        visits: window.countKin('encounter'),
        actor: window.currentEdition().kin.name,
        action: tag.dataset.act,
        light: tag.querySelector('.station').dataset.phase,
        outside: !roaming.hidden,
        createStillClickable: button.contains(center),
        status: document.querySelector('#toyNote').hidden
          ? ''
          : document.querySelector('#toyNote').textContent,
      };
    });
    console.log(file, state.action, state.actor, state.status);
    assert.equal(state.action, expected);
    if (prank) assert.equal(state.outside, true);
    assert.equal(state.createStillClickable, true);
    timeline.push({ file, ...state });
    await page.screenshot({
      path: out + '/' + file + '.png',
      scale: 'css',
      caret: 'initial',
      timeout: 90000,
    });
  }
  await open(0);
  await step(1);
  await capture('00-first-peek', 'hello');
  await step(2);
  await capture('00-first-hide', 'hello');
  await step(9);
  await capture('00-first-wave', 'hello');
  for (const [hour, action] of [
    [1, 'sleep'],
    [6, 'wake'],
    [9, 'coffee'],
    [12, 'eat'],
    [15, 'type'],
    [19, 'relax'],
    [23, 'sleepy'],
  ]) {
    await open(hour);
    await step(5);
    await capture(String(hour).padStart(2, '0') + '-' + action, action);
    if (hour === 9) {
      await step(10);
      await capture('09-back-to-work', 'type');
    }
  }
  const crew = [
    ['Piko', 'steal', 13],
    ['Numa', 'hide', 10],
    ['Mizu', 'sort', 14],
    ['Texi', 'rage', 11],
    ['Zuro', 'terminal', 18],
    ['Lubi', 'slip', 12],
  ];
  for (const [name, act, steps] of crew) {
    await click('#castKeys button[aria-label="Meet ' + name + '"]');
    await step(9);
    await click('#home .mixKey');
    await click('#playroom [data-act="visit"]');
    await step(steps);
    await capture('explore-' + name, act, true);
  }
  assert.deepEqual(
    timeline.slice(0, 11).map((s) => s.visits),
    [1, 1, 1, 2, 3, 4, 4, 5, 6, 7, 8],
  );
  assert.deepEqual(
    timeline.slice(3, 11).map((s) => s.light),
    ['dawn', 'morning', 'morning', 'morning', 'day', 'day', 'gold', 'evening'],
  );
  assert.ok(timeline.slice(11).every((s) => s.file === 'explore-' + s.actor));
  assert.deepEqual(errors, []);
} finally {
  await writeFile(out + '/observations.json', JSON.stringify({ timeline, errors }, null, 2));
  await browser.close();
}
