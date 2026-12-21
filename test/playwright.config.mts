import { defineConfig, devices } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4173/keykin/';
export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.mts',
  forbidOnly: !!process.env.CI,
  workers: 2,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [['list'], ['html', { open: 'never', outputFolder: '../playwright-report' }]],
  outputDir: '../test-results',
  use: {
    baseURL,
    locale: 'en-US',
    reducedMotion: 'reduce',
    trace: process.env.KEYKIN_EVIDENCE ? 'on' : 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'python3 serve_pages.py',
    url: baseURL,
    reuseExistingServer: false,
  },
  projects: [
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'], channel: 'chromium' } },
    { name: 'iphone-webkit', use: { ...devices['iPhone 16'] } },
    { name: 'android-chromium', use: { ...devices['Pixel 9'], channel: 'chromium' } },
    { name: 'desktop-firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'desktop-webkit', use: { ...devices['Desktop Safari'] } },
  ],
});
