// Synthetic clock for the presentation, with the real app's Web Audio graph
// scheduled in an OfflineAudioContext on that same clock. No screen or mic access.
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
const source = new URL(process.env.KEYKIN_URL || 'http://127.0.0.1:4313/');
assert(['localhost', '127.0.0.1'].includes(source.hostname));
const out = process.env.KEYKIN_OUT || 'test-results/live';
const name = process.argv[2] || 'glass';
const phone = name === 'mobile',
  board = name === 'tour',
  crew = name === 'crew',
  release = name === 'release',
  meetup = name === 'reunion';
const length = release ? 13 : phone ? 10 : board ? 27 : crew ? 18 : meetup ? 5 : 22,
  fps = 8;
const dir = out + '/frames-' + name;
await mkdir(dir, { recursive: true });
const b = await chromium.launch({ channel: 'chromium', args: ['--enable-unsafe-swiftshader'] });
try {
  const p = await b.newPage({
    viewport: phone ? { width: 390, height: 844 } : { width: 1240, height: 864 },
    hasTouch: phone,
    isMobile: phone,
    reducedMotion: 'no-preference',
    timezoneId: 'UTC',
  });
  const issues = [];
  p.on('pageerror', (e) => {
    issues.push(e.message);
    console.log(e.message);
  });
  await p.addInitScript((length) => {
    if (window !== window.top) return;
    const offline = new OfflineAudioContext(2, 48000 * (length + 1), 48000);
    window.userClock = 0;
    // An offline context computes prior samples at the end of the take.
    // Cutting a bus immediately would also erase all of its previous notes.
    // Live start() means "now". In the offline renderer its default would
    // incorrectly put the dance at sample zero, before the sound gesture.
    const stop = AudioBufferSourceNode.prototype.stop;
    AudioBufferSourceNode.prototype.stop = function (...args) {
      if (this.context === offline && !args.length) return stop.call(this, window.userClock);
      return stop.apply(this, args);
    };
    const play = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.context === offline && !args.length) return play.call(this, window.userClock);
      return play.apply(this, args);
    };
    const disconnect = GainNode.prototype.disconnect;
    GainNode.prototype.disconnect = function (...args) {
      if (this.context === offline && offline.state === 'suspended' && !args.length) {
        this.gain.cancelScheduledValues(window.userClock);
        this.gain.setValueAtTime(0, window.userClock);
      } else disconnect.apply(this, args);
    };
    window.readBack = async () => {
      const pcm = await offline.startRendering();
      const samples = new Int16Array(pcm.length * 2);
      for (let ch = 0; ch < 2; ch++) {
        const data = pcm.getChannelData(ch);
        for (let i = 0; i < data.length; i++)
          samples[2 * i + ch] = Math.max(-32767, Math.min(32767, data[i] * 32767));
      }
      let text = '';
      const bytes = new Uint8Array(samples.buffer);
      for (let i = 0; i < bytes.length; i += 12000)
        text += String.fromCharCode(...bytes.subarray(i, i + 12000));
      return btoa(text);
    };
    window.AudioContext = class {
      constructor() {
        return new Proxy(offline, {
          get(target, key) {
            if (key === 'state') return 'running';
            if (key === 'close' || key === 'resume') return () => Promise.resolve();
            if (key === 'currentTime') return window.userClock;
            const val = target[key];
            return typeof val === 'function' ? val.bind(target) : val;
          },
        });
      }
    };
  }, length);
  const start = new Date('2026-03-09T09:30:00Z');
  await p.clock.install({ time: start });
  await p.clock.pauseAt(new Date(+start + 5000));
  await p.goto(source.href);
  await p.evaluate(() => document.fonts.ready);
  await p.waitForSelector('#lead .airSwitch', { state: 'attached' });
  if (meetup) {
    await p.clock.fastForward(160);
    await p.clock.setSystemTime(new Date(+start + 8 * 86400000));
    await p.reload();
    await p.evaluate(() => document.fonts.ready);
    await p.waitForSelector('#lead .airSwitch', { state: 'attached' });
  }
  await p.evaluate(() => {
    window.replies = [];
    document
      .querySelector('#figure3d')
      .addEventListener('kin:echo', (e) => replies.push([performance.now(), e.detail.x, e.detail.y]));
  });
  const click = (sel) => p.evaluate((s) => document.querySelector(s).click(), sel);
  const key = (key) =>
    p.evaluate((key) => {
      const f = document.querySelector('#figure3d');
      f.focus({ preventScroll: true });
      f.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    }, key);
  const frames = [];
  for (let i = 0; i < fps * length; i++) {
    const t = i / fps;
    await p.evaluate((t) => (window.userClock = t), t);
    if (i === (meetup ? 0 : phone ? 12 : crew ? 1 : 26)) await click('#home .soundKey');
    if (crew) {
      if (i % 24 === 0) {
        const actor = ['Piko', 'Numa', 'Mizu', 'Texi', 'Zuro', 'Lubi'][Math.floor(i / 24)];
        await click('#castKeys button[aria-label="Meet ' + actor + '"]');
        assert.equal(await p.evaluate(() => currentEdition().kin.name), actor);
      }
      if (i % 24 === 8) await click('#pressB');
      if (i % 24 === 15 || i % 24 === 22) await click('#lead .airSwitch');
    }
    if (release) {
      if (i === 30 || i === 84) await click('#lead .airSwitch');
      if ([47, 82].includes(i) || (i >= 59 && i <= 68)) {
        const r = await p.locator('#figure3d').boundingBox();
        if (i === 47 || i === 82) await p.mouse.click(r.x + r.width * 0.6, r.y + r.height * 0.45);
        else {
          await p.mouse.move(r.x + r.width * (0.32 + (i - 59) * 0.042), r.y + r.height * 0.49);
          if (i === 59) await p.mouse.down();
          if (i === 68) await p.mouse.up();
        }
      }
    }
    if (!phone && !board && !meetup && !crew && !release) {
      if ([30, 43, 53, 66, 75, 157].includes(i)) await click('#lead .airSwitch');
      if ([97, 99, 104, 155].includes(i)) {
        const r = await p.locator('#figure3d').boundingBox();
        const [x, y] = i === 97 ? [0.41, 0.39] : i === 99 ? [0.58, 0.52] : [0.62, 0.43];
        await p.mouse.click(r.x + r.width * x, r.y + r.height * y);
        await p.mouse.move(42, 46);
      }
    }
    if (phone) {
      if ([27, 42, 59, 72].includes(i)) await key('i');
      if (i === 14) await key('t');
    }

    if (board) {
      if (i === 28 || i === 99) await click('#xray');
      if (i >= 34 && i < 90 && (i - 34) % 8 === 0) await key(String(1 + (i - 34) / 8));
      if (i === 93) await key('ArrowRight');
      if (i === 105) await click('#pressS');
      if (i === 121) await click('#pressD');
      if (i === 150)
        await p.evaluate(() => {
          document.querySelector('.mixKey').click();
          document.querySelector('[data-act="visit"]').click();
        });
      if (i === 190) await click('#demoDesk');
      if (i === 194) await click('#explode');
      if (i === 205) await click('#night');
    }
    await p.clock.fastForward(125);
    const status = await p.evaluate(() => [
      document.querySelector('#stage').dataset.act,
      document.querySelector('#scannerReadout')?.dataset.region,
      document.querySelector('#figure3d').hidden,
    ]);
    frames.push([t, ...status]);
    const path = dir + '/' + String(i).padStart(3, '0') + '.jpg';
    if (!process.env.KEYKIN_AUDIO_PASS)
      await p.screenshot({ path, type: 'jpeg', quality: 91, caret: 'initial', timeout: 90000 });
    if (i % 24 === 0) console.log(i, t, ...status);
  }
  const replies = await p.evaluate(() => window.replies);
  if (meetup) assert.ok(frames.filter((f) => f[1] === 'reunion').length >= 20);
  if (release) {
    assert.equal(replies.length, 1);
    assert.ok(frames.some((f) => f[1] === 'trace'));
    assert.equal(frames[83][1], 'glass');
    assert.equal(frames[85][1], 'release');
  }
  if (name === 'glass') {
    assert.equal(replies.length, 3);
    assert.deepEqual(
      replies.slice(1).map((e, i) => e[0] - replies[i][0]),
      [250, 625],
    );
  }
  const pcm = Buffer.from(await p.evaluate(() => window.readBack()), 'base64');
  const enabledAt = meetup ? 0 : phone ? 12 : crew ? 1 : 26;
  const offset = (48000 * 4 * enabledAt) / fps;
  assert.ok(!pcm.subarray(0, offset).some(Boolean), 'unexpected audio before opt-in');
  assert.ok(pcm.subarray(offset).some(Boolean), 'empty audio after opt-in');
  await writeFile(dir + '/audio.pcm', pcm);
  await writeFile(out + '/' + name + '.json', JSON.stringify({ frames, replies, issues }));
  console.log(
    name,
    'echoes',
    replies,
    'audio peak bytes',
    pcm.some((x) => x),
  );
  assert.deepEqual(issues, []);
  execFileSync('ffmpeg', [
    '-y',
    '-loglevel',
    'error',
    '-framerate',
    String(fps),
    '-i',
    dir + '/%03d.jpg',
    '-f',
    's16le',
    '-ar',
    '48000',
    '-ac',
    '2',
    '-i',
    dir + '/audio.pcm',
    '-t',
    String(length),
    '-pix_fmt',
    'yuv420p',
    '-c:v',
    'libx264',
    '-threads',
    '2',
    '-crf',
    '17',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-movflags',
    '+faststart',
    out + '/' + name + '.mp4',
  ]);
} finally {
  await b.close();
}
