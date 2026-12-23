// Build a private, explicitly addressed copy for an HTTPS device test. Never
// change site/, the normal Studio download or its public clipboard target.
import { cp, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { PNG } from 'pngjs';
import jsQR from 'jsqr';

const [, , origin, code = 'ABRMSA'] = process.argv;
if (
  !origin ||
  !/^https:\/\/[a-z\d.:-]+$/.test(origin) ||
  new URL(origin).origin !== origin ||
  !/^[A-Z\d]{6}$/.test(code)
) {
  throw Error('Usage: node test/preview-ar.mjs https://hostname[:port] [ABRMSA]');
}
const path = '.build/preview/keykin';
await cp('site', path, { recursive: true });
const viewer = path + '/ar/index.html';
const html = await readFile(viewer, 'utf-8');
await writeFile(
  viewer,
  html.replace('</head>', `<meta name="keykin-test-origin" content="${origin}">\n</head>`),
);

const browser = await chromium.launch({ channel: 'chromium' });
try {
  const page = await browser.newPage({ serviceWorkers: 'block', reducedMotion: 'reduce' });
  // Load the packaged Studio entirely from disk, without contacting the host.
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://127.0.0.1' || !url.pathname.startsWith('/keykin/')) return route.abort();
    const file = url.pathname.slice(8) + (url.pathname.endsWith('/') ? 'index.html' : '');
    return route.fulfill({ path: resolve(path, file) });
  });
  await page.goto('http://127.0.0.1/keykin/studio/');
  const png = await page.evaluate(
    async ({ origin, code }) => {
      await document.fonts.ready;
      if (!graphicsReady()) throw Error('WebGL 2 is required for the printed portrait');
      const k = arCode(code);
      if (!k) throw Error('Invalid Kin Code');
      const canvas = document.createElement('canvas');
      renderArCard(canvas, k, origin);
      return canvas.toDataURL();
    },
    { origin, code },
  );
  const bytes = Buffer.from(png.split(',')[1], 'base64');
  const { width, height, data } = PNG.sync.read(bytes);
  const decoded = jsQR(new Uint8ClampedArray(data), width, height);
  if (decoded?.data !== origin + '/keykin/ar/#kin=' + code) throw Error('Test QR did not round-trip');
  await writeFile(path + '/test-card.png', bytes);
  console.log(`Test card verified at ${path}/test-card.png (QR version ${decoded.version}).`);
  console.log('Serve .build/preview at the supplied HTTPS origin to open ' + decoded.data);
} finally {
  await browser.close();
}
