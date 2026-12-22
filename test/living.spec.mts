import { test, expect, type Page } from '@playwright/test';
import assert from 'node:assert/strict';

type Playing = Window & {
  countKin: (key: string) => number;
  signaturePCM: (edition: Edition, length: number) => Float32Array;
  currentEdition: () => Edition;
  welcomeKin: () => void;
  exploreKin: () => void;
};

test('the offline shell keeps the sandbox, studio, collection and export controls', async ({
  page,
  context,
  browserName,
  baseURL,
}) => {
  test.skip(
    browserName !== 'chromium',
    'Chromium exercises the installed worker, including a cold route offline.',
  );
  const external: string[] = [];
  page.on('request', (r) => {
    if (/^https?:/.test(r.url()) && !r.url().startsWith(baseURL!)) external.push(r.url());
  });
  await page.goto('./');
  const cached = await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    const ids = await caches.keys();
    const name = ids.find((id) => id.startsWith('keykin-static:'))!;
    const shell = await caches.open(name);
    return (await shell.keys()).map((r) => r.url);
  });
  expect(cached.some((url) => url.endsWith('static/isolate.html'))).toBe(true);
  expect(cached.every((url) => url.startsWith(baseURL!) && !url.includes('?'))).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await page.locator('#lead .airSwitch').click();
  await page.goto('studio/');
  await page.locator('.studioTools [data-memory]').click();
  await expect(page.locator('#collection')).toBeVisible();
  await page.locator('#collection .close').click();
  await page.locator('.studioTools [data-lab=Passport]').click();
  await page.locator('#labPng').click();
  await expect(page.locator('#labDownload')).toBeVisible();
  expect(external).toEqual([]);
});

test('an encounter is interruptible, a triple tap echoes in place, release cancels retries', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop-chromium', 'Deterministic PC animation clock.');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.clock.install({ time: new Date('2026-01-12T10:00:00Z') });
  await page.clock.pauseAt(new Date('2026-01-12T10:00:05Z'));
  await page.goto('./');
  await page.waitForSelector('#lead .airSwitch', { state: 'attached' });
  const advance = async (ms: number) => {
    await page.clock.fastForward(ms);
  };
  const press = async (selector: string) =>
    page.locator(selector).evaluate((b: HTMLButtonElement) => b.click());
  await advance(160);
  await advance(160);
  expect(await page.locator('#stage').getAttribute('data-act')).toBe('hello');
  await press('#pressD');
  await advance(150);
  expect(await page.locator('#wandering').isHidden()).toBeTruthy();
  const latch = '#lead .airSwitch';
  const tap = async (x: number, y: number) => {
    const f = await page.locator('#figure3d').boundingBox();
    assert(f);
    await page.mouse.click(f.x + x * f.width, f.y + y * f.height);
    await page.mouse.move(18, 45);
  };
  for (let i = 0; i < 3; i++) {
    await press(latch);
    await expect(page.locator(latch)).toBeChecked();
    await advance(180);
    if (i < 2) await press(latch);
  }
  expect(await page.evaluate(() => (window as unknown as Playing).countKin('glass'))).toBe(3);
  await page.evaluate(() => {
    const f = document.getElementById('figure3d')!;
    const echoes: number[][] = [];
    f.addEventListener('kin:echo', (e) => {
      const d = (e as CustomEvent).detail;
      echoes.push([performance.now(), d.x, d.y]);
      f.dataset.echoes = JSON.stringify(echoes);
    });
  });
  await tap(0.42, 0.38);
  await advance(147);
  await tap(0.58, 0.43);
  await advance(369);
  await tap(0.46, 0.57);
  for (const dt of [282, 2, 145, 370, 10]) await advance(dt);
  const echoes = async () =>
    JSON.parse((await page.locator('#figure3d').getAttribute('data-echoes')) ?? '[]') as number[][];
  const r = await echoes();
  expect(r).toHaveLength(3);
  expect(Math.abs(r[1][0] - r[0][0] - 147)).toBeLessThan(6);
  expect(Math.abs(r[2][0] - r[1][0] - 369)).toBeLessThan(6);
  expect(r.map(([, x, y]) => [Math.round(100 * x), Math.round(100 * y)])).toEqual([
    [42, 38],
    [58, 43],
    [46, 57],
  ]);
  await tap(0.4, 0.53);
  await press(latch);
  await advance(1000);
  expect(await echoes()).toHaveLength(3);
  await expect(page.locator(latch)).not.toBeChecked();
  await press('.mixKey');
  await press('#focusMode');
  await press('#playroom .close');
  await page.evaluate(() => (window as unknown as Playing).exploreKin());
  await advance(160);
  expect(await page.locator('#wandering').isHidden()).toBeTruthy();
});

async function sensors(page: Page, permission: string) {
  await page.addInitScript((permission) => {
    const requests = () => {
      document.body.dataset.asked = 'yes';
      return Promise.resolve(permission);
    };
    Object.defineProperties(window, {
      DeviceOrientationEvent: {
        value: permission === 'absent' ? undefined : { requestPermission: requests },
      },
      DeviceMotionEvent: { value: permission === 'absent' ? undefined : { requestPermission: requests } },
    });
  }, permission);
  await page.goto('./');
  await expect(page.locator('body')).not.toHaveAttribute('data-asked', 'yes');
  await page.locator('.mixKey').click();
  await page.locator('#motionOpt').click();
}
for (const state of ['absent', 'denied', 'granted']) {
  test('sensor opt-in and gesture fallback · ' + state, async ({ page }, info) => {
    test.skip(info.project.name !== 'android-chromium', 'Android-sized touch simulation.');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    // Drive the two samples from the page clock. Two round trips to a
    // busy renderer can otherwise turn 90 ms into an expired (>450 ms) pair.
    if (state === 'granted') {
      await page.clock.install({ time: new Date('2026-01-12T10:00:00Z') });
      await page.clock.pauseAt(new Date('2026-01-12T10:00:05Z'));
    }
    await sensors(page, state);
    if (state === 'granted') {
      await expect(page.locator('#motionOpt')).toHaveAttribute('aria-pressed', 'true');
      await page.locator('#playroom .close').click();
      await page.clock.fastForward(120);
      const rotate = (beta: number) =>
        page.evaluate(
          (beta) => window.dispatchEvent(Object.assign(new Event('deviceorientation'), { beta, gamma: 15 })),
          beta,
        );
      await rotate(164); // Laying a phone face-down is not an inversion.
      expect(await page.evaluate(() => (window as unknown as Playing).countKin('invert'))).toBe(0);
      await rotate(-90);
      await page.clock.fastForward(500);
      await rotate(-90);
      expect(await page.evaluate(() => (window as unknown as Playing).countKin('invert'))).toBe(0);
      await rotate(85);
      for (let i = 1; i <= 2; i++) {
        await rotate(-90);
        await page.clock.fastForward(90);
        await rotate(-90);
        await page.clock.fastForward(100);
        await expect(page.locator('#stage')).toHaveAttribute('data-act', 'invert');
        expect(await page.evaluate(() => (window as unknown as Playing).countKin('invert'))).toBe(i);
        await rotate(85);
        await page.clock.fastForward(90);
        await rotate(85);
        await page.clock.fastForward(100);
        await expect(page.locator('#stage')).toHaveAttribute('data-act', 'recover');
      }
      await page.evaluate(() =>
        window.dispatchEvent(
          Object.assign(new Event('devicemotion'), { acceleration: { x: 11, y: 3, z: 1 } }),
        ),
      );
      await page.clock.fastForward(100);
      await expect(page.locator('#stage')).toHaveAttribute('data-act', 'dizzy');
    } else {
      await expect(page.locator('#sensorStatus')).toContainText(
        state === 'absent' ? 'No motion sensors' : 'Access denied',
      );
      await page.locator('[data-act=pet]').tap();
      await expect(page.locator('#stage')).toHaveAttribute('data-act', 'pet');
    }
  });
}
test('the signature changes with habits and keeps its exact samples for the same input', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop-chromium', 'Offline signature comparison.');
  await page.goto('./');
  const result = await page.evaluate(() => {
    const api = window as unknown as Playing;
    const profile = api.currentEdition();
    const audio = api.signaturePCM(profile, 3);
    const cmp = (e: Edition) => {
      const next = api.signaturePCM(e, 3);
      return next.reduce((sum, n, i) => sum + Math.abs(n - audio[i]), 0);
    };
    return [
      cmp(profile),
      cmp({ ...profile, bpm: 82 }),
      cmp({ ...profile, archetype: 'Deep Diver' }),
      cmp({ ...profile, melody: [5, 1, 0, 2, 3, 4, 5, 6] }),
    ];
  });
  expect(result[0]).toBe(0);
  expect(result.slice(1).every((n) => n > 100)).toBe(true);
});

if (process.env.KEYKIN_MEDIA === '1') {
  test('media check · real silent hologram MP4 round trip through WebCodecs and a video decoder', async ({
    page,
  }, info) => {
    test.skip(info.project.name !== 'desktop-chromium', 'Local H.264 and WebCodecs path.');
    test.setTimeout(240_000);
    await page.goto('studio/');
    await page.locator('#story [data-lab=Passport]').click();
    await page.locator('#labFormat').selectOption('square');
    await expect(page.locator('#labAudio')).not.toBeChecked();
    await page.locator('#labMovie').click();
    await page.locator('#labDownload').waitFor({ timeout: 180000 });
    const received = page.waitForEvent('download');
    await page.locator('#labDownload').click();
    const file = await received;
    const path = await file.path();
    const { execFileSync } = await import('node:child_process');
    const json = execFileSync('ffprobe', ['-loglevel', 'error', '-show_streams', '-of', 'json', path], {
      encoding: 'utf8',
    });
    const streams = JSON.parse(json).streams;
    expect(streams).toHaveLength(1);
    expect(streams[0]).toMatchObject({ width: 720, height: 720, codec_name: 'h264', nb_frames: '96' });
    expect(Number(streams[0].duration)).toBeCloseTo(4);
    execFileSync('ffmpeg', ['-v', 'error', '-xerror', '-threads', '1', '-i', path, '-f', 'null', '-']);
    await info.attach('silent-passport', { path, contentType: 'video/mp4' });
  });
}
