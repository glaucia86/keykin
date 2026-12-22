const { chromium } = require('@playwright/test');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const out = process.env.KEYKIN_OUT || 'test-results/audit';
fs.mkdirSync(out, { recursive: true });
(async () => {
  const b = await chromium.launch({ channel: 'chromium', args: ['--enable-unsafe-swiftshader'] });
  try {
    const p = await b.newPage({
      viewport: { width: 1440, height: 960 },
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    });
    await p.goto('http://127.0.0.1:4313/');
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.waitForSelector('#lead .airSwitch');
    const report = { layout: {}, audit: {} };
    for (const width of [320, 360, 390, 430, 540, 768, 900, 912, 1024, 1080, 1120, 1280, 1440]) {
      await p.setViewportSize({ width, height: width < 600 ? 844 : 956 });
      report.layout[width] = await p.evaluate(() => {
        const items = [
          '.mast .homeBrand',
          '.headEnd',
          '.mast nav',
          '#lead h1',
          '#lead p',
          '#demoToy',
          '#deck',
          '#lead .choices',
          '#lead .airPanel',
          '#stage .ornaments',
        ];
        const rect = (s) => document.querySelector(s).getBoundingClientRect();
        const conflicts = [];
        for (let i = 0; i < items.length; i++) {
          const l = rect(items[i]);
          if (l.right > innerWidth + 1 || l.x < -1) conflicts.push('offscreen ' + items[i]);
          for (const name of items.slice(i + 1)) {
            if ([name, items[i]].some((s) => s === '#demoToy' || s.includes('ornaments'))) continue;
            const r = rect(name);
            if (
              Math.min(r.right, l.right) - Math.max(l.x, r.x) > 1 &&
              Math.min(l.bottom, r.bottom) - Math.max(l.y, r.y) > 1
            )
              conflicts.push([items[i], name]);
          }
        }
        return { overflow: document.documentElement.scrollWidth - innerWidth, conflicts };
      });
      if ([320, 390, 912].includes(width)) await p.screenshot({ path: out + '/reduce-' + width + '.png' });
    }
    await p.evaluate(
      fs.readFileSync(process.env.KEYKIN_AXE || require.resolve('axe-core/axe.min.js'), 'utf8'),
    );
    const audit = async (name) => {
      const all = await p.evaluate(async () => {
        const result = await window.axe.run({
          runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
        });
        return {
          passes: result.passes.length,
          incomplete: result.incomplete.map((i) => i.id),
          violations: result.violations.map((i) => [i.id, i.nodes.map((n) => [n.target, n.failureSummary])]),
        };
      });
      report.audit[name] = all;
      fs.writeFileSync(out + '/accessibility.json', JSON.stringify(report, null, 2));
      console.log(name, JSON.stringify(all.violations));
    };
    await audit('home');
    for (const [label, sel] of [
      ['playroom', '.mixKey'],
      ['import', '#create'],
      ['collection', '#links [data-memory]'],
      ['lab', '.introPal [data-lab]'],
    ]) {
      await p.locator(sel).click({ timeout: 60000 });
      await audit(label);
      await p.keyboard.press('Escape');
    }
    await p.locator('#demoDesk').click();
    await audit('studio');
    assert.deepEqual(errors, []);
    for (const row of Object.values(report.layout)) {
      assert.equal(row.overflow, 0);
      assert.deepEqual(row.conflicts, []);
    }
    for (const row of Object.values(report.audit)) assert.deepEqual(row.violations, []);
  } finally {
    await b.close();
  }
})();
