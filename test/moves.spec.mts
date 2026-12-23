import { expect, test } from '@playwright/test';
import { installXR, simulatedSpace } from './arXR.mjs';

type MoveApi = {
  earnMoves(year: number, month: number, activeDays: number): void;
  openCollection(year: number, month: number): void;
};

test('a private move can be replayed without giving a public AR link access to it', async ({
  page,
  context,
}, info) => {
  test.skip(info.project.name !== 'android-chromium', 'Touchscreen WebXR with a synthetic compositor.');
  await installXR(page);
  await page.goto('studio/');
  await page.evaluate(() => {
    const api = window as unknown as MoveApi;
    api.earnMoves(2026, 1, 7);
    api.earnMoves(2026, 2, 21);
    api.earnMoves(2026, 2, 1);
    api.openCollection(2026, 1);
  });
  await expect(page.locator('#moveName')).toHaveText('Jump & spin');
  await expect(page.locator('#moveKeys button:enabled')).toHaveCount(3);
  await page.locator('#movePlay').tap();
  await expect(page.locator('#moveGuide')).toContainText('still pose');
  await page.locator('#moveMonth').selectOption('2026-02');
  await expect(page.locator('#moveName')).toHaveText('Full routine');
  await page.locator('#moveKeys button').nth(3).tap();
  await expect(page.locator('#moveName')).toHaveText('Heartbeat');
  expect(await page.locator('#collection').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBeTruthy();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.locator('#moveAR').tap();
  const viewer = page.frameLocator('#privateAR iframe');
  await expect(viewer.locator('body')).toHaveAttribute('data-personal', 'true');
  const child = page.frames().find((f) => f.url().includes('/ar/#kin='))!;
  const url = child.url();
  expect(url).toMatch(/\/keykin\/ar\/#kin=[A-Z2-9]{6}$/);
  const xr = await simulatedSpace(child);
  await viewer.locator('#place').tap();
  await expect.poll(() => xr.evaluate((device) => device.metrics.source)).toBe(1);
  await xr.evaluate((d) => d.step({ hit: 0 }));
  await viewer.locator('#drop').tap();
  await xr.evaluate((d) => d.step({ hit: 0, frames: 10, dt: 250 }));
  const move = viewer.locator('#myMove');
  await expect(move).toHaveText('Heartbeat');
  await move.tap();
  await xr.evaluate((d) => d.step({ dt: 440 }));
  await expect(viewer.locator('#stage')).toHaveAttribute('data-action', 'routine');
  await expect(move).toHaveAttribute('aria-pressed', 'true');
  await viewer.locator('#spin').tap();
  await expect(move).toHaveAttribute('aria-pressed', 'false');
  await expect(viewer.locator('#stage')).toHaveAttribute('data-action', 'spin');
  await viewer.locator('#exit').tap();
  await page.locator('#privateAR .close').tap();
  await expect(page.locator('#privateAR iframe')).toHaveCount(0);
  await expect(page.locator('#privateMove')).toBeEmpty();
  await expect(page.locator('#moveAR')).toBeFocused();
  const publicTab = await context.newPage();
  await publicTab.goto(url);
  await expect(publicTab.locator('#name')).not.toBeEmpty();
  await publicTab.evaluate(() => window.postMessage({ type: 'keykin.move', id: 9 }, location.origin));
  await expect(publicTab.locator('#myMove')).toBeHidden();
  await expect(publicTab.locator('body')).not.toHaveAttribute('data-personal', 'true');
  await publicTab.close();
  await page.locator('#transfer summary').tap();
  await page.locator('#eraseMemories').tap();
  await page.locator('#applyMemory').tap();
  await expect(page.locator('#memoryNotice')).toContainText('Memories erased');
  await expect(page.locator('#moveShelf')).toBeHidden();
  await expect(page.locator('#moveMonth option')).toHaveCount(0);
  expect(await page.evaluate(() => sessionStorage.getItem('keykin.collection.v1'))).toBeNull();
});
