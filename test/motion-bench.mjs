// Count actual live model exposures, not all requestAnimationFrame callbacks.
// Serve the previous build and the candidate locally with review.py.
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { writeFile, mkdir } from 'node:fs/promises';
const port = Number(process.argv[2] || 3000);
const out = process.env.KEYKIN_OUT || 'test-results/motion';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-unsafe-swiftshader'] });
const results = { version: browser.version(), start: new Date().toISOString(), windows: [] };
try {
  for (const [width, height] of [
    [1440, 960],
    [390, 844],
  ]) {
    const p = await browser.newPage({
      viewport: { width, height },
      hasTouch: width < 600,
      isMobile: width < 600,
      serviceWorkers: 'block',
      reducedMotion: 'no-preference',
      timezoneId: 'UTC',
    });
    const issues = [];
    p.on('pageerror', (e) => issues.push(e.message));
    await p.clock.setFixedTime(new Date('2026-01-15T14:00:00Z'));
    await p.addInitScript(() => {
      if (window.top !== window) return;
      const log = (window.probe = { frames: [], actions: [] });
      let draw = 0,
        triangles = 0,
        engine;
      for (const method of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) {
        const real = WebGL2RenderingContext.prototype[method];
        WebGL2RenderingContext.prototype[method] = function (...args) {
          draw++;
          triangles +=
            ((method.includes('Arrays') ? args[2] : args[1]) *
              (method.endsWith('Instanced') ? args.at(-1) : 1)) /
            3;
          return real.apply(this, args);
        };
      }
      Object.defineProperty(window, 'kinView', {
        configurable: true,
        get() {
          return engine;
        },
        set(fn) {
          engine = function (kin, opt) {
            draw = triangles = 0;
            const start = performance.now();
            const canvas = fn(kin, opt);
            if (opt.live)
              log.frames.push({
                start,
                end: performance.now(),
                t: opt.t,
                age: opt.age,
                act: opt.act,
                mode: opt.mode,
                w: opt.w,
                draw,
                triangles: Math.round(triangles),
              });
            return canvas;
          };
        },
      });
    });
    await p.goto('http://127.0.0.1:' + port + '/keykin/');
    await p.waitForFunction(() => window.probe.frames.length > 0);
    const begin = async (name, selector) =>
      p.evaluate(
        ([name, selector]) => {
          probe.actions.push([name, performance.now()]);
          if (selector) document.querySelector(selector).click();
        },
        [name, selector],
      );
    await p.waitForTimeout(4200);
    await begin('smooth', '#fps60');
    await p.waitForTimeout(3500);
    await begin('dance', '#pressD');
    await p.waitForTimeout(3350);
    await begin('spin', '#pressS');
    await p.waitForTimeout(2450);
    await begin('end');
    const raw = await p.evaluate(() => probe);
    const first = raw.frames[0].start;
    const log = { width, height, issues, firstDrawMs: Math.round(first), stages: {} };
    const steps = [['arrival', first], ...raw.actions];
    for (let i = 0; i < steps.length - 1; i++) {
      const [name, start] = steps[i];
      const end = steps[i + 1][1];
      const frames = raw.frames.filter((f) => f.start >= start && f.start < end);
      if (!frames.length) throw Error('No WebGL frames in ' + name);
      const gaps = frames
        .slice(1)
        .map((f, j) => f.start - frames[j].start)
        .sort((a, b) => a - b);
      const q = (v) => Math.round(gaps[Math.floor((gaps.length - 1) * v)] || 0);
      log.stages[name] = {
        count: frames.length,
        exposuresPerSec: +((frames.length * 1000) / (end - start)).toFixed(2),
        medianMs: q(0.5),
        p95Ms: q(0.95),
        widths: [...new Set(frames.map((f) => f.w))],
        maxDraws: Math.max(...frames.map((f) => f.draw)),
        maxTriangles: Math.max(...frames.map((f) => f.triangles)),
        firstUpdateMs: Math.round(frames[0].start - start),
      };
    }
    console.log(JSON.stringify(log));
    assert.deepEqual(issues, []);
    results.windows.push(log);
    await writeFile(out + '/raw-' + width + '.json', JSON.stringify(raw));
    await writeFile(out + '/summary.json', JSON.stringify(results, null, 2));
    await p.close();
  }
} finally {
  await browser.close();
}
