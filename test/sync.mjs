// Probe the Web Audio graph, pose inputs and real preview scrubber without a microphone.
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
const out = process.env.KEYKIN_OUT || 'test-results/sync';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-unsafe-swiftshader'] });
try {
  const p = await browser.newPage({
    viewport: { width: 1360, height: 940 },
    reducedMotion: 'no-preference',
    serviceWorkers: 'block',
  });
  const issues = [];
  p.on('pageerror', (e) => issues.push(e.message));
  await p.addInitScript(() => {
    if (window !== window.top) return;
    window.logbook = { starts: [], stops: [], dance: [], heart: [], preview: [], stalls: [] };
    const start = AudioBufferSourceNode.prototype.start,
      stop = AudioBufferSourceNode.prototype.stop;
    let track;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer?.duration >= 1.99 && this.buffer.sampleRate === 48000) {
        const t = {
          id: logbook.starts.length,
          duration: this.buffer.duration,
          at: args[0] || this.context.currentTime,
          offset: args[1] || 0,
        };
        logbook.starts.push(t);
        track = { ...t, node: this };
      }
      return start.apply(this, args);
    };
    AudioBufferSourceNode.prototype.stop = function (...args) {
      if (track?.node === this) logbook.stops.push(track.id);
      return stop.apply(this, args);
    };
    const read = () => track.node.context.currentTime - track.at + track.offset;
    const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    // A requested seek is user input. Only the app's position writes
    // after drawing the preview are playback samples.
    logbook.requested = [];
    window.requestSeek = (el, value) => {
      logbook.requested.push(value);
      desc.set.call(el, value);
      el.dispatchEvent(new Event('input'));
    };
    Object.defineProperty(HTMLInputElement.prototype, 'value', {
      ...desc,
      set(v) {
        if (this.id === 'labSeek' && track?.duration === 18 && !logbook.stops.includes(track.id))
          logbook.preview.push({ id: track.id, t: +v, audio: read() });
        desc.set.call(this, v);
      },
    });
    let engine;
    Object.defineProperty(window, 'kinView', {
      configurable: true,
      get: () => engine,
      set(fn) {
        engine = (k, opt) => {
          if (opt?.mode === 3 && opt.live && track?.duration < 4 && !logbook.stops.includes(track.id))
            logbook.dance.push({ id: track.id, t: opt.age, audio: read(), bpm: opt.bpm });
          if (opt?.scan?.part === 'chest' && opt.anatomy) {
            const go = opt.anatomy;
            opt.anatomy = (points, cycle) => {
              logbook.heart.push({ cycle, expected: (opt.scan.age * opt.bpm) / 60 });
              go(points, cycle);
            };
          }
          return fn(k, opt);
        };
      },
    });
  });
  await p.goto('http://127.0.0.1:' + Number(process.argv[2] || 3000) + '/keykin/');
  const click = (s) => p.locator(s).click();
  const stall = () =>
    p.evaluate(() => {
      const t = performance.now();
      while (performance.now() - t < 410) {
        /* Deliberately block the UI, not audio. */
      }
      logbook.stalls.push(performance.now() - t);
    });
  await click('#pressD');
  await p.waitForTimeout(280);
  assert.deepEqual(await p.evaluate(() => logbook.starts), []);
  await click('#home .soundKey');
  await click('#pressD');
  await p.waitForFunction(() => logbook.dance.length >= 3);
  await stall();
  await p.waitForTimeout(450);
  await p.locator('#figure3d').focus();
  await p.keyboard.press('p');
  assert.deepEqual(await p.evaluate(() => logbook.stops), [0]);
  await click('#pressD');
  await p.waitForTimeout(190);
  await click('#lead .airSwitch');
  assert.deepEqual(await p.evaluate(() => logbook.stops), [0, 1]);
  await click('#lead .airSwitch');
  await click('#xray');
  await p.locator('#xray').focus();
  await p.keyboard.press('3');
  await p.waitForFunction(() => logbook.heart.length >= 4);
  await stall();
  await p.waitForTimeout(240);
  await p.screenshot({ path: out + '/pulse.png' });
  await p.keyboard.press('Escape');
  await click('#demoDesk');
  await click('#story [data-lab=Signature]');
  await p.locator('#labStyle').selectOption('Signature');
  await p.locator('#labAudio').check();
  await click('#labPlay');
  await p.waitForFunction(() => logbook.preview.length >= 4);
  await stall();
  await p.waitForTimeout(340);
  await click('#labPlay');
  const paused = await p.locator('#labSeek').inputValue();
  await p.waitForTimeout(260);
  assert.equal(await p.locator('#labSeek').inputValue(), paused);
  await p.locator('#labSeek').evaluate((el) => {
    window.requestSeek(el, '5.5');
  });
  await click('#labPlay');
  await p.waitForFunction(() => logbook.preview.some((s) => s.t > 5.85));
  await p.locator('#labSeek').evaluate((el) => {
    window.requestSeek(el, '12.5');
  });
  await p.waitForTimeout(180);
  assert.equal(await p.locator('#labSeek').inputValue(), '12.5');
  const data = await p.evaluate(() => logbook);
  const offsets = await p.evaluate(() => {
    const first = currentEdition(),
      second = { ...first, edition: 2 };
    const cut = { style: 'Evolution', history: [first, second, first] };
    return [
      labMusicTime(cut, 5.25),
      labMusicTime(cut, 5.5),
      labMusicTime(cut, 7.5),
      labMusicTime(cut, 8.5),
      labMusicTime(cut, 9.25),
      labMusicTime({ style: 'Birth' }, 10.25),
      labMusicTime({ style: 'Unboxing' }, 10.25),
    ];
  });
  const metrics = (rows) => {
    const err = rows.map((r) => Math.abs(r.t - r.audio) * 1000).sort((a, b) => a - b);
    return {
      samples: rows.length,
      medianMs: +err[Math.floor(rows.length / 2)].toFixed(2),
      maxMs: +err.at(-1).toFixed(2),
    };
  };
  const summary = {
    dance: metrics(data.dance),
    preview: metrics(data.preview),
    pulseError: Math.max(...data.heart.map((s) => Math.abs(s.cycle - s.expected))),
    offsets,
    issues,
  };
  console.log(summary, data.starts, data.stops);
  await writeFile(out + '/clocks.json', JSON.stringify({ summary, ...data }, null, 2));
  assert.deepEqual(issues, []);
  assert.deepEqual(offsets, [5.25, 0, 2, 0, 0.75, 0.25, 10.25]);
  assert.ok(summary.pulseError < 1e-7);
  assert.ok(summary.dance.maxMs < 50);
  assert.ok(summary.preview.medianMs < 60);
  assert.ok(data.stalls.every((ms) => ms >= 410));
  assert.ok(data.dance.some((s) => s.t > 0.65));
  assert.equal(data.starts.at(-1).offset, 5.5);
  assert.ok(data.starts.every((s) => data.stops.includes(s.id)));
} finally {
  await browser.close();
}
