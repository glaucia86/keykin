// Use Chromium's touch input pipeline so browser panning can cancel a gesture.
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
const b = await chromium.launch({ channel: 'chromium', args: ['--enable-unsafe-swiftshader'] });
try {
  const p = await b.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    reducedMotion: 'no-preference',
  });
  const client = await p.context().newCDPSession(p);
  const start = new Date('2026-01-03T09:00:00Z');
  await p.clock.install({ time: start });
  await p.clock.pauseAt(new Date(+start + 5000));
  await p.goto('http://127.0.0.1:3000/keykin/');
  await p.waitForSelector('#lead .airSwitch', { state: 'attached' });
  const advance = async (ms = 135) => {
    await p.clock.fastForward(ms);
    return p.locator('#stage').getAttribute('data-act');
  };
  await advance();
  await advance();
  const rect = await p.locator('#figure3d').boundingBox();
  const x = Math.round(rect.x + rect.width * 0.5),
    y = Math.round(rect.y + rect.height * 0.5);
  const send = async (type, dy = 0, dx = 0) =>
    client.send('Input.dispatchTouchEvent', {
      type: 'touch' + type,
      touchPoints: type === 'End' || type === 'Cancel' ? [] : [{ x: x + dx, y: y + dy }],
    });
  const out = {};
  for (const [name, fy] of [
    ['pet', 0.3],
    ['tickle', 0.62],
  ]) {
    await p.touchscreen.tap(x, Math.round(rect.y + rect.height * fy));
    out[name] = await advance();
    assert.equal(out[name], name);
  }
  await send('Start');
  await advance(150);
  out.hold = await advance(155);
  await send('Move', -46);
  await send('Move', -74);
  out.move = await advance();
  out.dragScroll = await p.evaluate(() => scrollY);
  await send('End');
  out.drop = await advance();
  assert.equal(out.move, 'lift');
  assert.equal(out.dragScroll, 0);
  assert.equal(out.drop, 'land');
  await send('Start');
  await advance(150);
  assert.equal(await advance(160), 'lift');
  await send('Cancel');
  await advance(130);
  out.cancel = await p.evaluate(() => ({ act: scene.act, drag, carried, fallFrom }));
  assert.deepEqual(out.cancel, { act: '', drag: null, carried: null, fallFrom: null });
  await p.locator('#xray').tap();
  await advance();
  await p.touchscreen.tap(x, y - 53);
  await advance();
  out.top = await p.locator('#scannerReadout').getAttribute('data-region');
  await p.touchscreen.tap(x, y + 82);
  await advance();
  out.bottom = await p.locator('#scannerReadout').getAttribute('data-region');
  assert.ok(out.top && out.bottom && out.top !== out.bottom);
  await p.locator('#xray').tap();
  await advance();
  await p.locator('#lead .airSwitch').evaluate((button) => button.click());
  await advance();
  await send('Start');
  await advance(150);
  await advance(160);
  await send('Move', -65);
  out.trace = await advance();
  assert.equal(out.trace, 'trace');
  await send('End');
  assert.equal(await p.evaluate(() => scrollY), 0);
  await send('Start');
  await send('Move', -36);
  await send('Move', -110);
  await send('End');
  await p.waitForFunction(() => scrollY > 0, null, { polling: 100, timeout: 8000 });
  out.pan = await p.evaluate(() => scrollY);
  out.lifts = await p.evaluate(() => countKin('lift'));
  assert.equal(out.lifts, 2); // one intentional drop, one canceled hold, none during pan
  console.log(JSON.stringify(out, null, 2));
} finally {
  await b.close();
}
