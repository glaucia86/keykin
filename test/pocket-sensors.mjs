// Simulated sensor events, real DOM listeners, WebGL rig, and permission UI.
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const out = process.env.KEYKIN_OUT || 'test-results/sensors';
await mkdir(out, { recursive: true });
const b = await chromium.launch({ channel: 'chromium', args: ['--enable-unsafe-swiftshader'] });
try {
  const p = await b.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'no-preference',
    serviceWorkers: 'block',
    timezoneId: 'UTC',
  });
  const issues = [],
    states = [];
  p.on('pageerror', (e) => issues.push(e.message));
  await p.addInitScript(() => {
    window.permissions = [];
    window.vibrations = [];
    window.grant = false;
    const requestPermission = () =>
      new Promise((resolve) => {
        permissions.push(resolve);
        if (grant) resolve('granted');
      });
    for (const api of ['DeviceOrientationEvent', 'DeviceMotionEvent'])
      Object.defineProperty(window, api, { value: { requestPermission } });
    Object.defineProperty(navigator, 'vibrate', {
      value: (a) => {
        vibrations.push(a);
        return true;
      },
    });
  });
  const start = new Date('2026-03-12T08:00:00Z');
  await p.clock.install({ time: start });
  await p.clock.pauseAt(new Date(+start + 5000));
  await p.goto('http://127.0.0.1:3000/keykin/');
  await p.waitForSelector('#lead .airSwitch', { state: 'attached' });
  const step = async (ms = 100) => {
    while (ms > 0) {
      const n = Math.min(ms, 150);
      await p.clock.fastForward(n);
      ms -= n;
    }
  };
  const click = async (sel) => {
    await p
      .locator(sel)
      .first()
      .evaluate((el) => el.click());
    await step();
  };
  const read = () =>
    p.evaluate(() => ({
      act: scene.act,
      variant: scene.variant,
      eye: document.querySelector('#stage').dataset.act,
      inverted,
      balance,
      flips: countKin('invert'),
      shakes: countKin('dizzy'),
      asked: permissions.length,
      haptics: vibrations.length,
      enabled: document.querySelector('#motionOpt').getAttribute('aria-pressed'),
    }));
  const capture = async (name) => {
    const s = await read();
    states.push({ name, ...s });
    console.log(name, s.act, s.flips, s.shakes);
    await p.screenshot({ path: out + '/' + name + '.png' });
    return s;
  };
  const orient = (beta, gamma = 2) =>
    p.evaluate(
      ([beta, gamma]) => window.dispatchEvent(Object.assign(new Event('deviceorientation'), { beta, gamma })),
      [beta, gamma],
    );
  const shake = (x, y, z) =>
    p.evaluate(
      ([x, y, z]) =>
        window.dispatchEvent(
          Object.assign(new Event('devicemotion'), {
            acceleration: { x: null, y: null, z: null },
            accelerationIncludingGravity: { x, y, z },
          }),
        ),
      [x, y, z],
    );
  const stable = async (beta) => {
    await orient(beta);
    await step(80);
    await orient(beta);
    await step(90);
  };
  const open = () => click('#home .mixKey'),
    close = () => click('#playroom .close');
  await step(3200);
  await stable(-88);
  assert.equal((await read()).asked, 0);
  await open();
  await click('#motionOpt');
  await close();
  await open();
  await p.evaluate(() => {
    permissions.forEach((resolve) => resolve('granted'));
    grant = true;
  });
  await step();
  assert.equal((await read()).enabled, 'false');
  await click('#motionOpt');
  assert.equal((await read()).enabled, 'true');
  await close();
  await orient(-90);
  await step(35);
  await orient(-88);
  await step(70);
  await orient(80);
  await stable(175);
  await stable(null);
  await stable(NaN);
  assert.equal((await read()).flips, 0);
  await orient(15, 36);
  await step(100);
  await orient(15, 36);
  await step(90);
  assert.ok((await capture('balance')).balance > 0.5);
  await stable(-90);
  await step(940);
  const first = await capture('hanging');
  assert.ok(first.inverted && first.flips === 1 && first.variant === 0);
  await stable(88);
  await step(410);
  assert.equal((await capture('seated')).act, 'recover');
  await step(1230);
  await capture('adjusting');
  await step(1350);
  assert.equal((await read()).act, '');
  await stable(-90);
  const again = await capture('ready');
  assert.ok(again.variant === 1 && again.flips === 2);
  await step(840);
  await capture('second');
  await open();
  await step(100);
  assert.equal((await read()).inverted, false);
  await close();
  await stable(83);
  await step(250);
  await shake(0, 0, 9.81);
  await step(24);
  await shake(0.1, 0.1, 9.7);
  assert.equal((await read()).shakes, 0);
  await step(34);
  await shake(11, 0, 9.81);
  await step(345);
  assert.equal((await capture('shake')).shakes, 1);
  await shake(10, 0, 9.81);
  await step(1200);
  assert.equal((await read()).shakes, 1);
  assert.equal((await read()).haptics, 0);
  await click('#stillness');
  await stable(-90);
  assert.equal((await read()).flips, 2);
  await click('#stillness');
  const f = p.locator('#figure3d');
  await f.focus();
  await p.keyboard.press('i');
  await step(180);
  await stable(-90);
  await stable(82);
  assert.equal((await read()).inverted, true);
  await p.keyboard.press('i');
  await step(150);
  assert.equal((await read()).inverted, false);
  await open();
  await click('#motionOpt');
  await click('#vibrate');
  await close();
  await stable(-88);
  assert.equal((await read()).flips, 3);
  await f.focus();
  await p.keyboard.press('p');
  await step(120);
  const end = await capture('manual');
  assert.equal(end.haptics, 2);
  assert.equal(end.enabled, 'false');
  assert.deepEqual(issues, []);
  await writeFile(out + '/sensors.json', JSON.stringify({ type: 'synthetic', states, issues }, null, 2));
} finally {
  await b.close();
}
