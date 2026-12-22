// These figures count display callbacks, not unique WebGL frames.
const { chromium } = require('@playwright/test'),
  fs = require('fs');
(async () => {
  const out = process.env.KEYKIN_OUT || 'test-results/metrics';
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({
    executablePath: process.env.KEYKIN_CHROMIUM || '/usr/bin/chromium',
    args: ['--enable-unsafe-swiftshader'],
  });
  try {
    const name = process.argv[2] === 'before' ? 'before' : 'after',
      data = {};
    for (let [d, width, height] of [
      ['desktop', 1440, 960],
      ['mobile', 390, 844],
    ]) {
      const p = await b.newPage({
        viewport: { width, height },
        isMobile: d === 'mobile',
        hasTouch: d === 'mobile',
      });
      p.on('pageerror', (e) => console.error(e));
      await p.goto('http://127.0.0.1:' + (Number(process.argv[3]) || 4312) + '/');
      await p.waitForTimeout(1000);
      const measure = () =>
        p.evaluate(async () => {
          const start = performance.now();
          let n = 0;
          while (performance.now() - start < 3400) {
            await new Promise(requestAnimationFrame);
            n++;
          }
          return {
            fps: (1000 * n) / (performance.now() - start),
            heap: performance.memory.usedJSHeapSize,
            load: performance.getEntriesByType('navigation')[0].loadEventEnd,
            fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
            bytes: performance.getEntriesByType('resource').reduce((a, b) => a + b.transferSize, 0),
            webgl: typeof window.kinView,
            renderer: document.querySelector('#figure3d')?.width,
            overflow: document.body.scrollWidth - innerWidth,
          };
        });
      data[d] = await measure();
      await p.screenshot({ path: out + '/' + name + '-' + d + '.png' });
      await p.locator('#pressD').click({ timeout: 45000 });
      data[d + '-dance'] = await measure();
      await p.locator('#demoDesk').click();
      await p.waitForTimeout(1100);
      await p.screenshot({ path: out + '/' + name + '-studio-' + d + '.png' });
      await p.close();
    }
    console.log(data);
    fs.writeFileSync(out + '/' + name + '.json', JSON.stringify(data, null, 2));
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
