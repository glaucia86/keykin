import { expect, test, type Page } from '@playwright/test';
import { PNG } from 'pngjs';
import { camera } from './arFrames.mjs';
import { installXR, simulatedSpace } from './arXR.mjs';

const url = 'ar/#kin=ABRMSA';

test.beforeEach(async ({}, info) => {
  test.skip(info.project.name !== 'android-chromium', 'Synthetic XR device and touchscreen in Chromium.');
});

// Measure only Piko's amber paint in the XR layer. The reticle and ground
// shadow cannot satisfy the checks for parallax, jump height or landing.
function shell(image: string) {
  const { data, width, height } = PNG.sync.read(Buffer.from(image.split(',')[1], 'base64'));
  let x = 0,
    y = 0,
    mass = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 180 || data[i] < 140 || data[i + 1] < 65 || data[i + 2] > data[i + 1] * 0.72) continue;
    mass++;
    x += (i / 4) % width;
    y += Math.floor(i / 4 / width);
  }
  expect(mass).toBeGreaterThan(width * height * 0.002);
  return { x: x / mass / width, y: y / mass / height };
}

test('WebXR places a real Kin on a surface and preserves its world position during movement and play', async ({
  page,
}, info) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await installXR(page);
  await page.goto(url);
  const cam = await camera(page);
  const xr = await simulatedSpace(page);
  const stage = page.locator('#stage');
  const phase = (value: string) => expect(stage).toHaveAttribute('data-spatial', value);
  const sample = async () => shell(await xr.evaluate((device) => device.image()));
  await expect(page.locator('#place')).toBeVisible();
  expect(await xr.evaluate((d) => d.metrics.starts)).toBe(0);
  await page.locator('#place').tap();
  await expect.poll(() => xr.evaluate((d) => d.metrics.source)).toBe(1);
  const metrics = await xr.evaluate((d) => d.metrics);
  expect(metrics.overlay).toBe('stage');
  expect(metrics.features).toEqual(expect.arrayContaining(['hit-test', 'dom-overlay']));
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'space');
  await xr.evaluate((d) => d.step());
  await phase('search');
  await expect(page.locator('#drop')).toBeHidden();
  await xr.evaluate((d) => d.step({ hit: 0 }));
  await phase('ready');
  // A tap on the DOM overlay must not trigger a second XR select.
  expect(
    await page
      .locator('#drop')
      .evaluate((el) => el.dispatchEvent(new Event('beforexrselect', { bubbles: true, cancelable: true }))),
  ).toBe(false);
  await page.locator('#drop').tap();
  await xr.evaluate((d) => d.step({ hit: 0, dt: 250, frames: 9 }));
  await phase('placed');
  const start = await sample();
  await xr.evaluate((d) => d.step({ camera: 0.055, hit: 0.17 }));
  const moved = await sample();
  expect(moved.x).toBeLessThan(start.x - 0.08);
  await xr.evaluate((d) => d.step({ hit: -0.12 }));
  expect(Math.abs((await sample()).x - start.x)).toBeLessThan(0.025);
  await page.locator('#jump').tap();
  await xr.evaluate((d) => d.step({ dt: 430 }));
  const apex = await sample();
  expect(apex.y).toBeLessThan(start.y - 0.08);
  await xr.evaluate((d) => d.step({ dt: 550 }));
  const landed = await sample();
  expect(Math.abs(landed.y - start.y)).toBeLessThan(0.055);
  for (const action of ['dance', 'spin']) {
    await page.locator('#' + action).tap();
    await xr.evaluate((d) => d.step({ dt: 320 }));
    await expect(stage).toHaveAttribute('data-action', action);
    await sample();
  }
  await xr.evaluate((d) => d.step({ viewer: false }));
  await phase('lost');
  await xr.evaluate((d) => d.step());
  await phase('placed');
  await page.locator('#move').tap();
  await xr.evaluate((d) => d.step({ hit: 0.085 }));
  await phase('ready');
  await page.locator('#playTouch').tap();
  await xr.evaluate((d) => d.step({ hit: 0.085, dt: 250, frames: 8 }));
  await phase('placed');
  const relocated = await sample();
  expect(relocated.x).toBeGreaterThan(start.x + 0.12);
  await info.attach('Synthetic XR shell centroids', {
    body: JSON.stringify({ start, moved, apex, landed, relocated }),
    contentType: 'application/json',
  });
  await page.locator('#exit').tap();
  await expect(page.locator('#stage')).toBeHidden();
  await expect
    .poll(() => xr.evaluate((d) => [d.metrics.stops, d.metrics.cancelled, d.pending()]))
    .toEqual([1, 1, 0]);
  expect(await cam.evaluate((c) => c.requests)).toEqual([]);
});

test('late grants, native end and refusal never start the regular camera automatically', async ({ page }) => {
  await installXR(page);
  await page.goto(url);
  const cam = await camera(page);
  const xr = await simulatedSpace(page);
  const place = page.locator('#place');
  await xr.evaluate((d) => (d.respond = 'delay'));
  await place.tap();
  await page.locator('#exit').tap();
  await xr.evaluate((d) => d.grant());
  await expect.poll(() => xr.evaluate((d) => d.metrics.stops)).toEqual(1);
  expect(await xr.evaluate((d) => d.metrics.source)).toBe(0);
  await xr.evaluate((d) => (d.respond = 'accept'));
  await place.tap();
  await expect.poll(() => xr.evaluate((d) => d.metrics.source)).toBe(1);
  await xr.evaluate((d) => d.finish());
  await expect(place).toBeVisible();
  expect(await xr.evaluate((d) => [d.metrics.cancelled, d.pending()])).toEqual([1, 0]);
  await xr.evaluate((d) => (d.respond = 'deny'));
  await place.tap();
  await expect(page.locator('#cameraPlay')).toBeVisible();
  await expect(place).toBeVisible();
  await expect(page.locator('#inspect')).toBeVisible();
  await xr.evaluate((d) => (d.respond = 'no-overlay'));
  await place.tap();
  await expect.poll(() => xr.evaluate((d) => [d.metrics.stops, d.metrics.source])).toEqual([2, 1]);
  await expect(page.locator('#cameraPlay')).toBeVisible();
  expect(await cam.evaluate((c) => c.requests)).toEqual([]);
});

async function observePlay(page: Page) {
  return page.evaluateHandle(() => {
    type Play = { scale: number; yaw: number; entry: number; jump: number; x: number; y: number };
    const api = window as unknown as { kinView(k: Kin, options: { play?: Play }): HTMLCanvasElement };
    const render = api.kinView;
    const state = { last: undefined as Play | undefined };
    api.kinView = (kin, options) => {
      const canvas = render(kin, options);
      if (options.play) state.last = options.play;
      return canvas;
    };
    return state;
  });
}

test('unsupported XR keeps QR and 3D alongside screen mode, with tap, swipe and pinch', async ({ page }) => {
  await installXR(page, false);
  await page.goto(url);
  await expect(page.locator('#place')).toBeHidden();
  await expect(page.locator('#start')).toBeVisible();
  await expect(page.locator('#inspect')).toBeVisible();
  const play = await observePlay(page);
  const cam = await camera(page);
  await page.locator('#cameraPlay').tap();
  await cam.evaluate((c) => c.answer(true));
  await expect(page.locator('#screenNote')).toBeVisible();
  await expect(page.locator('#model')).toBeVisible();
  await expect(page.locator('#move')).toBeHidden();
  const touch = page.locator('#playTouch');
  await touch.tap();
  await expect(page.locator('#stage')).toHaveAttribute('data-action', 'boop');
  // Chromium generates real pointer capture and cancellation for these fingers.
  const client = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', xs: number[]) =>
    client.send('Input.dispatchTouchEvent', { type, touchPoints: xs.map((x, id) => ({ x, y: 310, id })) });
  await send('touchStart', [115]);
  await send('touchMove', [215]);
  await send('touchEnd', []);
  await expect.poll(() => play.evaluate((p) => p.last?.yaw)).toBeGreaterThan(0.5);
  await send('touchStart', [155, 205]);
  await send('touchMove', [70, 290]);
  await send('touchEnd', []);
  await expect.poll(() => play.evaluate((p) => p.last?.scale)).toBe(2);
  await client.detach();
  expect(await play.evaluate((p) => p.last)).toMatchObject({ entry: 2, jump: -1 });
  expect(page.workers()).toHaveLength(0);
  await cam.evaluate((c) => c.hidden(true));
  await expect(page.locator('#stage')).toBeHidden();
  expect(await cam.evaluate((c) => c.tracks.map((t) => t.readyState))).toEqual(['ended']);
});

test('hand control is opt-in, moves the Kin and falls back to touch if the recognizer fails', async ({
  page,
}) => {
  // Emulate the worker's *results*. Never upload camera input or require a hand.
  await page.route('**/static/arHandWorker.js', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `
      self.onmessage = ({data}) => {
        if (!(data.frame instanceof ImageData)) throw Error('Missing camera frame');
        self.frameCount = (self.frameCount || 0) + 1;
      };
      self.postMessage({type:'ready'});
    `,
    }),
  );
  await page.goto(url);
  const cam = await camera(page);
  const play = await observePlay(page);
  await page.locator('#gestures').tap();
  expect(page.workers()).toHaveLength(0);
  const started = page.waitForEvent('worker');
  await cam.evaluate((c) => c.answer(true));
  const hand = await started;
  const frames = () => hand.evaluate(() => (self as unknown as { frameCount: number }).frameCount);
  await expect.poll(frames).toBe(1);
  await page.locator('#how').tap();
  await expect(page.locator('#guide')).toBeVisible();
  await page.locator('#closeGuide').tap();
  expect(await frames()).toBe(1);
  await hand.evaluate(() => self.postMessage({ type: 'action', action: 'dance' }));
  await expect(page.locator('#stage')).toHaveAttribute('data-action', 'dance');
  await expect.poll(frames).toBe(2);
  await hand.evaluate(() => self.postMessage({ type: 'pinch', x: 0.9, y: 0.27 }));
  await expect.poll(() => play.evaluate((p) => p.last?.x)).toBeGreaterThan(0.6);
  await expect.poll(frames).toBe(3);
  await hand.evaluate(() => self.postMessage({ type: 'failed' }));
  await expect(page.locator('#guidance')).toContainText('touch');
  await page.locator('#spin').tap();
  await expect(page.locator('#stage')).toHaveAttribute('data-action', 'spin');
  await page.locator('#exit').tap();
  expect(await cam.evaluate((c) => c.tracks.map((t) => t.readyState))).toEqual(['ended']);
});
