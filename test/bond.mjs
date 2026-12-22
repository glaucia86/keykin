// Deterministic visual sampling is separate from motion-bench's real-time measurements.
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
const out = process.env.KEYKIN_OUT || 'test-results/bond';
const tmp = out + '/samples';
await mkdir(tmp, { recursive: true });
const movie = !!process.env.KEYKIN_MOVIE;
const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-unsafe-swiftshader'] });
const url = 'http://127.0.0.1:' + Number(process.argv[2] || 3000) + '/keykin/';
const issues = [],
  samples = [];
try {
  for (const small of [false, true]) {
    const p = await browser.newPage({
      viewport: small ? { width: 390, height: 844 } : { width: 1240, height: 864 },
      isMobile: small,
      hasTouch: small,
      timezoneId: 'UTC',
      reducedMotion: small ? 'reduce' : 'no-preference',
      serviceWorkers: 'block',
    });
    p.on('pageerror', (e) => issues.push(e.message));
    p.on('request', (r) => {
      if (r.url().startsWith('http') && !r.url().startsWith(url)) issues.push(r.url());
    });
    const start = new Date('2026-03-12T20:30:00Z');
    await p.clock.install({ time: start });
    await p.clock.pauseAt(new Date(+start + 5000));
    const open = async () => {
      await p.goto(url);
      await p.evaluate(() => document.fonts.ready);
      await p.waitForSelector('#lead .airSwitch', { state: 'attached' });
      await p.clock.fastForward(40);
    };
    await open();
    const f = p.locator('#figure3d');
    const tap = async (x, y) => {
      const r = await f.boundingBox();
      await (small
        ? p.touchscreen.tap(r.x + r.width * x, r.y + r.height * y)
        : p.mouse.click(r.x + r.width * x, r.y + r.height * y));
    };
    const read = () =>
      p.evaluate(() => ({
        act: document.querySelector('#stage').dataset.act,
        name: kin().name,
        variant: scene.variant,
        pet: countKin('pet'),
        command,
        side: petSide,
        still: document.querySelector('#toyNote').hidden
          ? ''
          : document.querySelector('#toyNote').textContent,
        sound: document.querySelector('#home .soundKey').getAttribute('aria-pressed'),
        gaze: pointerX,
      }));
    const capture = async (label) => {
      const state = await read();
      samples.push({ label, ...state });
      console.log(label, state.act, state.pet, state.still);
      assert.notEqual(state.sound, 'true');
      await p.screenshot({ path: out + '/' + label + '.png' });
      return state;
    };
    if (small) {
      await tap(0.4, 0.32);
      await p.clock.fastForward(110);
      const still = await capture('reduced');
      assert.equal(still.pet, 1);
      assert.ok(!still.act && still.still.includes('rub'));
      await p.clock.fastForward(2010);
      assert.equal((await read()).still, '');
      await f.focus();
      await p.keyboard.press('t');
      await p.clock.fastForward(110);
      assert.match((await capture('reduced-keyboard')).still, /Tickles/);
    } else {
      const fps = 24;
      const shot = async (i) => {
        await p.clock.fastForward(Math.round(((i + 1) * 1000) / fps) - Math.round((i * 1000) / fps));
        if (movie)
          await p.screenshot({
            path: tmp + '/' + String(i).padStart(3, '0') + '.jpg',
            quality: 94,
            caret: 'initial',
            type: 'jpeg',
          });
      };
      for (let i = 0; i < 300; i++) {
        if (i === 80 || i === 160) await tap(0.37, 0.31);
        if (i === 120) await tap(0.66, 0.3);
        if (i === 216) {
          await p.clock.setSystemTime(new Date(+start + 8 * 86400000));
          await open();
        }
        await shot(i);
        if (i === 56) assert.equal((await capture('wave')).act, 'hello');
        if (i === 89) {
          const s = await capture('lean');
          assert.equal(s.act, 'pet');
          assert.ok(s.side < 0.5);
        }
        if (i === 140) {
          const s = await capture('wink');
          assert.equal(s.variant, 1);
          assert.ok(s.side > 0.5);
        }
        if (i === 189) {
          const s = await capture('high-five');
          assert.equal(s.pet, 3);
          assert.equal(s.variant, 2);
        }
        if (i === 214) {
          const s = await read();
          assert.equal(s.side, 0.5);
          assert.ok(!s.act);
        }
        if (i === 252 || i === 269) {
          const s = await capture(i === 252 ? 'run' : 'hug');
          assert.equal(s.act, 'reunion');
          assert.equal(s.command, 0);
          assert.equal(s.pet, 3);
        }
      }
      assert.ok(!(await read()).act);
      await p.mouse.move(1210, 60);
      for (let i = 0; i < 6; i++) await p.clock.fastForward(100);
      assert.ok((await read()).gaze > 0.5);
      for (let i = 0; i < 16; i++) await p.clock.fastForward(100);
      assert.ok(Math.abs((await read()).gaze) < 0.01);
    }
    await p.close();
  }
  assert.deepEqual(issues, []);
  await writeFile(out + '/samples.json', JSON.stringify({ samples, issues }, null, 2));
  if (movie)
    execFileSync('ffmpeg', [
      '-loglevel',
      'error',
      '-y',
      '-framerate',
      '24',
      '-i',
      tmp + '/%03d.jpg',
      '-c:v',
      'libx264',
      '-threads',
      '3',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      '-crf',
      '17',
      out + '/bond.mp4',
    ]);
} finally {
  await browser.close();
}
