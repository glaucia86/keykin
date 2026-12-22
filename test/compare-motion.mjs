// First port serves the previous private build. The second serves this build.
// Both windows receive identical pointer and clock input. Compare motion-bench
// separately for real-time throughput (these are sampled, edited recordings).
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
const out = process.env.KEYKIN_OUT || 'test-results/comparison';
const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-unsafe-swiftshader'] });
const fps = 24,
  n = 144,
  poses = [],
  issues = [];
const origin = new Date('2026-02-16T14:00:00Z');
try {
  for (const [version, port] of [
    ['before', Number(process.argv[2] || 4312)],
    ['now', Number(process.argv[3] || 3000)],
  ]) {
    await mkdir(out + '/' + version, { recursive: true });
    for (const mobile of [false, true]) {
      const p = await browser.newPage({
        viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 960 },
        hasTouch: mobile,
        isMobile: mobile,
        serviceWorkers: 'block',
        reducedMotion: 'no-preference',
        timezoneId: 'UTC',
      });
      p.on('pageerror', (e) => issues.push(e.message));
      await p.clock.install({ time: origin });
      await p.clock.pauseAt(new Date(+origin + 5000));
      await p.goto('http://127.0.0.1:' + port + '/keykin/');
      await p.evaluate(() => document.fonts.ready);
      await p.waitForSelector('#lead .airSwitch', { state: 'attached' });
      for (let i = 0; i < 20; i++) await p.clock.fastForward(175);
      const r = await p.locator('#figure3d').boundingBox();
      const clip = {
        x: Math.round(r.x),
        y: Math.round(r.y),
        width: Math.floor(r.width / 2) * 2,
        height: Math.floor(r.height / 2) * 2,
      };
      console.log(version, mobile, clip);
      const still = (tag) =>
        p.screenshot({
          path: out + '/' + version + '-' + (mobile ? 'mobile' : 'desktop') + '-' + tag + '.png',
        });
      await still('rest');
      for (let i = 0; i < n; i++) {
        if ([7, 46, 85].includes(i)) {
          const x = r.x + r.width * (i === 46 ? 0.66 : 0.37),
            y = r.y + r.height * 0.31;
          if (mobile) await p.touchscreen.tap(x, y);
          else await p.mouse.click(x, y);
        }
        await p.clock.fastForward(Math.round(((i + 1) * 1000) / fps) - Math.round((i * 1000) / fps));
        if (!mobile)
          await p.screenshot({
            path: out + '/' + version + '/' + String(i).padStart(3, '0') + '.jpg',
            quality: 92,
            type: 'jpeg',
            clip,
            caret: 'initial',
          });
        if ([17, 66, 113].includes(i)) {
          const state = await p.evaluate(() => ({
            name: kin().name,
            act: scene.act,
            count: countKin('pet'),
            t: artTime - scene.start,
          }));
          console.log(state);
          poses.push({ version, mobile, i, ...state });
          assert.equal(state.act, 'pet');
          if (i === 113) await still('reply');
        }
      }
      await p.close();
    }
  }
  assert.deepEqual(issues, []);
  await writeFile(out + '/observations.json', JSON.stringify({ fps, n, poses, issues }, null, 2));
  const pane = (i, label, color) =>
    '[' +
    i +
    ':v]scale=600:600,pad=600:674:0:74:color=0xfaf9f3,drawtext=fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf:fontsize=27:fontcolor=' +
    color +
    ':text=' +
    label +
    ':x=(w-text_w)/2:y=26[p' +
    i +
    ']';
  execFileSync('ffmpeg', [
    '-v',
    'error',
    '-y',
    '-filter_complex_threads',
    '1',
    ...['before', 'now'].flatMap((v) => [
      '-threads',
      '1',
      '-framerate',
      '24',
      '-i',
      out + '/' + v + '/%03d.jpg',
    ]),
    '-filter_complex',
    pane(0, 'Antes', '0x23243b') + ';' + pane(1, 'Agora', '0x3047ee') + ';[p0][p1]hstack=inputs=2',
    '-threads',
    '2',
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-crf',
    '17',
    '-movflags',
    '+faststart',
    out + '/compare.mp4',
  ]);
} finally {
  await browser.close();
}
