import { test, expect, type Page } from '@playwright/test';

async function openScanner(page: Page) {
  await page.goto('./');
  await page.getByRole('button', { name: 'Meet Piko' }).click();
  await expect(page.locator('#figure3d')).toBeVisible();
  await page.locator('#xray').click();
  await expect(page.locator('#loupe')).toBeVisible();
  await page.locator('#xray').focus();
}

test('X-Ray follows the projected part through a turn and reveals all seven components', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'The software WebGL test runs on desktop and mobile Chromium.');
  await openScanner(page);
  const output = page.locator('#scannerReadout');
  const lens = page.locator('#loupe');
  for (const [i, part] of ['head', 'eyes', 'chest', 'belly', 'arms', 'legs', 'usb'].entries()) {
    await page.keyboard.press(String(i + 1));
    await expect(output).toHaveAttribute('data-region', part);
    await expect(output).toBeVisible();
    if (process.env.KEYKIN_EVIDENCE) {
      const body = await page.screenshot({ scale: 'css' });
      await test.info().attach(part + '-scanner', { body, contentType: 'image/png' });
    }
  }
  const initial = await lens.boundingBox();
  expect(initial).toBeTruthy();
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
  await expect.poll(async () => Math.abs((await lens.boundingBox())!.x - initial!.x)).toBeGreaterThan(12);
  await expect(output).toHaveAttribute('data-region', 'usb');
  await page.keyboard.press('ArrowDown');
  await expect(output).toHaveAttribute('data-region', 'head');
  await page.keyboard.press('Escape');
  await expect(lens).toBeHidden();
  await expect(output).toBeHidden();
});

test('each personality reveals an individual circuit via its projected joint', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-chromium', 'Repeatable six-character visual sweep on desktop.');
  await openScanner(page);
  const output = page.locator('#scannerReadout');
  const scenes = [
    ['Piko', '3', 'Heart battery'],
    ['Numa', '3', 'Nova star'],
    ['Mizu', '4', 'Pocket reef'],
    ['Texi', '1', 'Hot processor'],
    ['Zuro', '1', 'Tiny terminal'],
    ['Lubi', '5', 'Loose screw'],
  ];
  for (const [name, key, secret] of scenes) {
    await page.getByRole('button', { name: 'Meet ' + name }).click();
    await page.locator('#xray').focus();
    await page.keyboard.press(key);
    await expect(output).toHaveAttribute('data-secret', secret);
    if (process.env.KEYKIN_EVIDENCE) {
      const body = await page.screenshot({ scale: 'css' });
      await info.attach(name + '-xray', { body, contentType: 'image/png' });
    }
  }
});
