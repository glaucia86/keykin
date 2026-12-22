import { expect, test } from '@playwright/test';

test('studio requires a choice, renders locally and recovers from a canceled share', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperties(navigator, {
      canShare: { configurable: true, value: () => true },
      share: {
        configurable: true,
        value: async ({ files }: ShareData) => {
          document.body.dataset.attempt = files?.map((file) => file.name).join(',');
          throw new DOMException('Canceled', 'AbortError');
        },
      },
    });
  });
  await page.goto('studio/');
  const trigger = page.locator('#story [data-lab=Signature]');
  await trigger.click();
  const lab = page.locator('#cinemaLab');
  await expect(lab).toBeVisible();
  await expect(page.locator('#labStyle')).toHaveValue('');
  await expect(page.locator('#labAudio')).not.toBeChecked();
  await expect(page.locator('#labMovie')).toBeDisabled();
  await expect(page.locator('#labPng')).toBeDisabled();
  await page.locator('#labStyle').selectOption('Passport');
  await expect(page.locator('#labScreen')).toHaveAccessibleName(/BPM.+Born.+Serial.+Edition.+Kin Code/);
  await expect(page.locator('#labTag')).toContainText('DEMO');
  expect(await lab.evaluate((node) => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
  await page.locator('#labPng').click();
  await page.locator('#labShare').click();
  await expect(page.locator('#labStatus')).toHaveText('Sharing canceled.');
  expect(await page.evaluate(() => document.body.dataset.attempt)).toBe('keykin-demo-passport.png');
  await expect(lab).toBeVisible();
  await page.locator('#labFormat').selectOption('landscape');
  await expect(page.locator('#labScreen')).toHaveAttribute('width', '1280');
  await expect(page.locator('#labDownload')).toBeHidden();
  await page.locator('#labStyle').selectOption('Evolution');
  await expect(page.locator('#labDescription')).toContainText('Import a changed profile');
  await page.locator('#labStyle').selectOption('Unboxing');
  await page.locator('#labGif').click();
  await page.locator('#labCancel').click();
  await expect(page.locator('#labStatus')).toHaveText('Render canceled.');
  await lab.locator('.close').click();
  await expect(lab).toBeHidden();
});

test('birth waits for the collector and can be replayed or skipped', async ({ page }) => {
  await page.clock.install();
  await page.goto('studio/');
  await page.locator('#story [data-lab=Passport]').click();
  await page.locator('#labStyle').selectOption('Birth');
  await expect(page.locator('#birthPrompt')).toContainText('Assembling');
  const speaker = page.getByRole('button', { name: 'Page sound' });
  await expect(speaker).toHaveAttribute('aria-pressed', 'false');
  await speaker.click();
  await expect(speaker).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#labAudio')).not.toBeChecked();
  await speaker.click();
  await page.locator('#labPlay').click();
  await page.clock.fastForward(8500);
  await expect(page.locator('#breakSeal')).toHaveText('Break the seal');
  await expect(page.locator('#birthPrompt')).toHaveText('A delivery for you.');
  await page.clock.fastForward(12000);
  await expect(page.locator('#labSeek')).toHaveValue('7');
  await page.locator('#breakSeal').click();
  await page.clock.fastForward(6200);
  await expect(page.locator('#birthPrompt')).toContainText('Hello,');
  await page.locator('#breakSeal').click();
  await expect(page.locator('#labStyle')).toHaveValue('Passport');
  await page.locator('#labStyle').selectOption('Birth');
  await page.locator('#labReplay').click();
  await page.locator('#skipBirth').click();
  await expect(page.locator('#cinemaLab')).toBeHidden();
});
