// Verify the actual opaque frame and a disposable worker on the same CSP.
// All probes address only the local fixture. No session data is supplied.
import assert from 'node:assert/strict';
import { chromium, firefox, webkit } from '@playwright/test';
import { writeFile, mkdir } from 'node:fs/promises';
const out = process.env.KEYKIN_OUT || 'test-results/reader';
await mkdir(out, { recursive: true });
const base = 'http://127.0.0.1:3000/keykin/';
const results = {};
for (const engine of [chromium, firefox, webkit]) {
  const b = await engine.launch(engine === chromium ? { channel: 'chromium' } : {});
  try {
    const p = await b.newPage({ reducedMotion: 'reduce', serviceWorkers: 'block' });
    const requested = [];
    p.on('request', (r) => {
      if (r.url().includes('reader-probe')) requested.push(r.url());
    });
    await p.goto(base);
    const frame = p.frames().find((f) => f.url() === 'about:srcdoc');
    assert.ok(frame);
    const state = await frame.evaluate(async (base) => {
      const checks = { origin: self.origin, blockedDOM: false, blockedStorage: false, events: [] };
      try {
        void parent.document.body;
      } catch {
        checks.blockedDOM = true;
      }
      try {
        void localStorage.length;
      } catch {
        checks.blockedStorage = true;
      }
      addEventListener('securitypolicyviolation', (e) => checks.events.push(e.effectiveDirective));
      const url = base + 'reader-probe';
      checks.blockedFetch = await fetch(url, { mode: 'no-cors' }).then(
        () => false,
        () => true,
      );
      const fn = async (url) => {
        const blocked = await fetch(url, { mode: 'no-cors' }).then(
          () => false,
          () => true,
        );
        self.postMessage(blocked);
      };
      const source = URL.createObjectURL(
        new Blob(['(' + fn.toString() + ')(' + JSON.stringify(url) + ')'], { type: 'text/javascript' }),
      );
      const worker = new Worker(source);
      try {
        checks.blockedWorkerFetch = await new Promise((resolve, reject) => {
          worker.onmessage = (e) => resolve(e.data);
          worker.onerror = () => reject(Error('worker was not available'));
          setTimeout(() => reject(Error('no worker reply')), 4000);
        });
      } finally {
        worker.terminate();
        URL.revokeObjectURL(source);
      }
      return checks;
    }, base);
    const result = { ...state, requested };
    console.log(engine.name(), result);
    results[engine.name()] = result;
    await writeFile(out + '/isolation.json', JSON.stringify(results, null, 2));
    assert.equal(state.origin, 'null');
    assert.ok(state.blockedDOM && state.blockedStorage && state.blockedFetch && state.blockedWorkerFetch);
    assert.deepEqual(requested, []);
    assert.ok(state.events.some((d) => d.startsWith('connect-src')));
  } finally {
    await b.close();
  }
}
