import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { PNG } from 'pngjs';
import { camera, overlay } from './arFrames.mjs';

const jsQR = createRequire(import.meta.url)('jsqr') as typeof import('jsqr').default;
const base = 'https://glaucia86.github.io/keykin/ar/#kin=';
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const mode = (page: Page, value: string) => expect(page.locator('body')).toHaveAttribute('data-mode', value);

async function exportCard(page: Page, code: string) {
  await page.goto('studio/?private=not-for-export#kin=' + code);
  await expect(page.locator('#edition')).toContainText(code.slice(0, 3) + '-' + code.slice(3));
  await page.evaluate(() => document.fonts.ready);
  await page.locator('#save').click();
  await page.locator('#showHolo').click();
  await button(page, 'Show AR card').click();
  return download(page, code);
}

async function download(page: Page, code: string) {
  const pending = page.waitForEvent('download');
  await button(page, 'Save AR PNG').click();
  const file = await pending;
  expect(file.suggestedFilename()).toBe('keykin-ar-' + code + '.png');
  return readFile(await file.path());
}

function decode(png: Buffer) {
  const { width, height, data } = PNG.sync.read(png);
  expect([width, height]).toEqual([1080, 1512]);
  // Verify every pixel of the four white modules and of each sharp 12 px cell.
  for (let y = 0; y < 540; y++) {
    for (let x = 0; x < 540; x++) {
      const offset = 4 * ((478 + y) * width + 270 + x);
      const margin = x < 48 || y < 48 || x >= 492 || y >= 492;
      const first = offset - 4 * ((y % 12) * width + (x % 12));
      const value = margin || data[first] ? 255 : 0;
      if (
        data[offset] !== value ||
        data[offset + 1] !== value ||
        data[offset + 2] !== value ||
        data[offset + 3] !== 255
      )
        throw Error('Distorted QR module or margin at ' + x + ', ' + y);
    }
  }
  const qr = jsQR(new Uint8ClampedArray(data), width, height);
  expect(qr?.version).toBe(5);
  return qr!.data;
}

test('the downloaded AR PNG identifies only the transferable Kin, including custom finishes', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop-chromium', 'Full-resolution PNG verification.');
  const fixtures = [
    ['ABRMSA', 'Piko'],
    ['A4NMFB', 'Numa'],
    ['R8DEQV', 'Mizu'],
  ];
  for (const [code, name] of fixtures) {
    const png = await exportCard(page, code);
    const link = decode(png);
    expect(link).toBe(base + code);
    const launch = page.getByRole('link', { name: 'Play in AR' });
    await expect(launch).toBeVisible();
    expect(await launch.evaluate((a: HTMLAnchorElement) => a.href)).toBe(
      new URL('/keykin/ar/#kin=' + code, page.url()).href,
    );
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: async (value: string) => {
            document.body.dataset.copied = value;
          },
        },
      });
    });
    await button(page, 'Copy AR link').click();
    await expect(page.locator('body')).toHaveAttribute('data-copied', link);
    if (code === 'ABRMSA') {
      await page.locator('#enlargeAr').click();
      await page.locator('#closeArZoom').click();
      await button(page, 'Show classic card').click();
      await expect(page.locator('#holoCard')).toBeVisible();
      await expect(button(page, 'Save PNG')).toBeVisible();
      await page.locator('#export .close').click();
      // A private wardrobe sharing this code must produce the exact same bytes.
      await page.evaluate(() => {
        const app = window as unknown as { kin(): Kin; replaceData(data: StudioData): void };
        app.replaceData({
          kind: 'pocket',
          pocket: { ...app.kin(), name: 'private', badges: 15, archetype: 'Night Owl', tempo: 1.1 },
        });
      });
      await page.locator('#save').click();
      await page.locator('#showHolo').click();
      await button(page, 'Show AR card').click();
      expect((await download(page, code)).equals(png)).toBe(true);
    }
    // Use the decoded route on the local Pages fixture. Do not visit the public origin.
    const url = new URL(link);
    await page.goto(url.pathname + url.hash);
    await mode(page, 'ready');
    await expect(page.locator('#name')).toHaveText(name);
    await expect(page.locator('#code')).toHaveText(code.slice(0, 3) + '-' + code.slice(3));
    const traits = await page.evaluate(() =>
      (window as unknown as { arHash(hash: string): Kin }).arHash(location.hash),
    );
    expect(traits.name).toBe(name);
    if (name === 'Piko') {
      const payloads = [
        link,
        link.replace('github.io', 'example.test'),
        link.replace('/ar/', '/'),
        link + '&kin=ABRMSA',
        link.replace('ABRMSA', 'ABR-MSA'),
        base + 'A4NMFB',
      ];
      expect(
        await page.evaluate(
          ({ payloads, traits }) => {
            const api = window as unknown as { arMatch(text: string, k: Kin): boolean };
            return payloads.map((text) => api.arMatch(text, traits));
          },
          { payloads, traits },
        ),
      ).toEqual([true, false, false, false, false, false]);
    }
    if (code === 'R8DEQV') expect(traits).toMatchObject({ eyeColor: '#ff98bb', texture: 2, antenna: 0 });
    if (process.env.KEYKIN_EVIDENCE) await info.attach(name + ' AR', { body: png, contentType: 'image/png' });
  }
});

test('the viewer rejects ambiguous links, accepts manual codes and runs without camera or importer', async ({
  page,
}) => {
  const requests: string[] = [];
  page.on('request', (request) => requests.push(new URL(request.url()).pathname));
  await page.addInitScript(() => {
    sessionStorage.setItem('keykin.collection.v1', 'fixture');
    if (navigator.mediaDevices)
      navigator.mediaDevices.getUserMedia = async () => {
        document.body.dataset.requested = 'true';
        throw Error('Unexpected camera request');
      };
  });
  for (const hash of ['#kin=ABRMSA&kin=A4NMFB', '#kin=999999', '']) {
    await page.goto('ar/' + hash);
    await mode(page, 'entry');
  }
  const field = page.getByLabel('Kin Code', { exact: true });
  await field.fill('999-999');
  await button(page, 'Open Kin').click();
  await mode(page, 'entry');
  await field.fill('A4N-MFB');
  await button(page, 'Open Kin').click();
  await expect(page.locator('#name')).toHaveText('Numa');
  await expect(page.locator('#code')).toHaveText('A4N-MFB');
  if ((await page.locator('body').getAttribute('data-mode')) !== 'static') {
    await button(page, 'View in 3D').click();
    await mode(page, 'model');
    await expect(page.locator('#model')).toBeVisible();
    await button(page, 'Release Numa').click();
    await expect(page.locator('#stage')).toHaveAttribute('data-released', 'true');
    await button(page, 'Exit').click();
    await mode(page, 'ready');
  } else {
    await expect(page.locator('#problem')).toContainText('WebGL 2');
  }
  await button(page, 'Change Kin').click();
  await mode(page, 'entry');
  expect(await page.evaluate(() => sessionStorage.getItem('keykin.collection.v1'))).toBe('fixture');
  await expect(page.locator('body')).not.toHaveAttribute('data-requested', 'true');
  await expect(page.locator('iframe')).toHaveCount(0);
  expect(
    requests.filter((path) => /\/(app\.js|export\.js|arDetector\.js|isolate\.html|bridge\.js)$/.test(path)),
  ).toEqual([]);
});

test('WebGL 2 failure keeps a readable name and code', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-chromium', 'Force failure even on hardware with WebGL.');
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
      apply(get, canvas, args) {
        return args[0] === 'webgl2' ? null : Reflect.apply(get, canvas, args);
      },
    });
  });
  await page.goto('ar/#kin=ABRMSA');
  if (await button(page, 'View in 3D').isVisible()) await button(page, 'View in 3D').click();
  await mode(page, 'static');
  for (const text of ['Piko', 'ABR-MSA', 'WebGL 2']) await expect(page.locator('body')).toContainText(text);
  await expect(button(page, 'Try again')).toBeVisible();
});

test('camera permissions can be denied, retried and cancelled before or after the stream arrives', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop-chromium', 'Synthetic MediaStream and page lifecycle.');
  await page.goto('ar/#kin=ABRMSA');
  const cam = await camera(page);
  await button(page, 'Start camera').click();
  await mode(page, 'pending');
  await cam.evaluate((c) => c.answer(false));
  await mode(page, 'error');
  await button(page, 'Try again').click();
  await mode(page, 'pending');
  await button(page, 'Exit').click();
  await cam.evaluate((c) => c.answer(true));
  await expect.poll(() => cam.evaluate((c) => c.tracks.map((t) => t.readyState))).toEqual(['ended']);
  await mode(page, 'ready');
  await button(page, 'Start camera').click();
  await mode(page, 'pending');
  await cam.evaluate((c) => c.answer(true));
  await mode(page, 'camera');
  await cam.evaluate((c) => c.hidden(true));
  await expect.poll(() => cam.evaluate((c) => c.tracks.map((t) => t.readyState))).toEqual(['ended', 'ended']);
  await cam.evaluate((c) => c.hidden(false));
  await mode(page, 'ready');
  expect(await cam.evaluate((c) => c.requests)).toEqual(
    Array(3).fill({ video: { facingMode: { ideal: 'environment' } }, audio: false }),
  );
});

test('the rendered character follows a moving card through release, loss and rotation', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'android-chromium', 'Synthetic mobile video with real jsQR and Three.js.');
  const piko = await exportCard(page, 'ABRMSA');
  await page.locator('#export .close').click();
  const numa = await exportCard(page, 'A4NMFB');
  // Only this test preserves WebGL pixels between presentations for measurement.
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
      apply(get, canvas, args) {
        if (args[0] === 'webgl2') args[1] = { ...args[1], preserveDrawingBuffer: true };
        return Reflect.apply(get, canvas, args);
      },
    });
  });
  const url = new URL(decode(piko));
  await page.goto(url.pathname + url.hash);
  const cam = await camera(page, [piko, numa]);
  const stage = page.locator('#stage');
  const left = { card: 0, offset: -56, size: 166, yaw: 0, roll: 0.09 };
  const right = { card: 0, offset: 56, size: 184, yaw: 0.12, roll: -0.1 };
  await button(page, 'Start camera').click();
  await mode(page, 'pending');
  await cam.evaluate((c) => c.answer(true));
  await mode(page, 'camera');
  await expect(page.getByText('Point at the same QR code')).toBeVisible();
  await expect(page.locator('#stage video')).toHaveJSProperty('muted', true);
  await expect(page.locator('#stage video')).toHaveJSProperty('playsInline', true);
  await cam.evaluate((c, shot) => c.shot(shot), left);
  await expect(stage).toHaveAttribute('data-tracked', 'true');
  await button(page, 'Release Piko').click();
  await expect(stage).toHaveAttribute('data-released', 'true');
  await expect.poll(async () => (await overlay(page)).x).toBeLessThan(0.46);
  const before = await overlay(page);
  await cam.evaluate((c, shot) => c.shot(shot), right);
  await expect.poll(async () => (await overlay(page)).x).toBeGreaterThan(0.54);
  const after = await overlay(page);
  // A different, valid marker in exactly the same place must break the lock.
  await cam.evaluate((c, shot) => c.shot(shot), { ...right, card: 1 });
  await expect(stage).toHaveAttribute('data-tracked', 'false');
  await expect(page.getByText('Point at the same QR code')).toBeVisible();
  await expect(page).toHaveURL(/ar\/#kin=ABRMSA$/);
  await page.setViewportSize({ width: 800, height: 400 });
  await cam.evaluate((c, shot) => c.shot(shot), { ...left, landscape: true });
  await expect(stage).toHaveAttribute('data-tracked', 'true');
  await expect(stage).toHaveAttribute('data-released', 'true');
  await expect(button(page, 'Release Piko')).toBeHidden();
  await expect.poll(async () => (await overlay(page)).x).toBeLessThan(0.46);
  const restored = await overlay(page);
  for (const sample of [before, after, restored]) expect(sample.coverage).toBeGreaterThan(0.002);
  await info.attach('Projected Piko centroids', {
    body: JSON.stringify({ before, after, restored }),
    contentType: 'application/json',
  });
  await button(page, 'Exit').click();
  await mode(page, 'ready');
  expect(await cam.evaluate((c) => c.tracks.map((t) => t.readyState))).toEqual(['ended']);
});

test('the moving 3D preview knocks twice, emerges, rotates and replays', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-chromium', 'Exercise full motion in the software WebGL browser.');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 390, height: 740 });
  await page.goto('ar/#kin=ABRMSA');
  // Sample the real renderer inputs, without replacing the rig or using a camera.
  const motion = await page.evaluateHandle(() => {
    type Card = { knockAge: number; lift: number; quaternion: number[] };
    const api = window as unknown as { kinView(k: Kin, options: { card?: Card }): HTMLCanvasElement };
    const render = api.kinView;
    const state = { knocks: 0, lift: 0, turned: false, crossed: false };
    let previous = 1;
    api.kinView = (k, options) => {
      const canvas = render(k, options);
      if (options.card) {
        const { knockAge, lift, quaternion } = options.card;
        if (previous < 0 && knockAge >= 0) state.knocks++;
        previous = knockAge;
        state.lift = lift;
        if (lift > 0 && lift < 0.94) state.crossed = true;
        if (quaternion[1] < -0.13) state.turned = true;
      }
      return canvas;
    };
    return state;
  });
  await button(page, 'View in 3D').click();
  await button(page, 'Release Piko').click();
  await expect.poll(() => motion.evaluate((s) => s.lift)).toBeGreaterThan(0.95);
  await page.locator('#scene').press('ArrowLeft');
  await expect.poll(() => motion.evaluate((s) => s.turned)).toBe(true);
  expect(await motion.evaluate((s) => s)).toMatchObject({ knocks: 2, crossed: true });
  await button(page, 'Replay').click();
  await expect.poll(() => motion.evaluate((s) => s.lift)).toBe(0);
  await page.keyboard.press('Escape');
  await mode(page, 'ready');
});
