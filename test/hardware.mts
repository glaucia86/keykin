// Run the compiled classic scripts with a minimal switch panel and offline fetch.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const scripts = ['tactileSynth', 'public', 'hardware']
  .map((name) => readFileSync('.build/' + name + '.js', 'utf8'))
  .join('\n');

function fixture() {
  const button = () => {
    const attributes = new Map<string, string>();
    return {
      disabled: false,
      onclick() {},
      setAttribute: attributes.set.bind(attributes),
      getAttribute: attributes.get.bind(attributes),
      querySelector: () => null,
    };
  };
  const fps12 = button(),
    fps60 = button(),
    air = button(),
    sound = button();
  const traffic = { textContent: '', hidden: true };
  const controls = {
    airControl: { content: { cloneNode() {} } },
    scanToy: { getContext: () => null },
    fps12,
    fps60,
    soundHint: { hidden: true },
  };
  const panels: Record<string, object[]> = {
    '.soundKey': [sound],
    '.airSwitch': [air],
    '.airPanel': [{ append() {}, querySelector: () => air }],
    '.airPanel .traffic': [traffic],
  };
  const document = {
    addEventListener() {},
    querySelectorAll: (selector: string) => panels[selector] ?? [],
  };
  const audio = { opened: 0, closed: 0 };
  class AudioContext {
    constructor() {
      audio.opened++;
    }
    async resume() {}
    async close() {
      audio.closed++;
    }
  }
  let attempts = 0;
  const fetch = async () => {
    attempts++;
    if (attempts === 1) throw Error('Offline');
    return Response.json({ total_count: 1, incomplete_results: false });
  };
  const api: {
    motionClock(seconds: number): number;
    setScanning(active: boolean): void;
    lookup(): Promise<PublicActivity>;
  } = Function(
    'document',
    'window',
    '$',
    'fetch',
    `
    'use strict';
    let changed = false;
    function setupImpacts() {}
    function setupLoupe() {}
    ${scripts}
    setupHardware();
    return { motionClock, setScanning,
      lookup: () => githubActivity('dev-example', '2026-04-01', '2026-04-30', undefined, githubFetch)
    };
  `,
  )(document, { AudioContext }, (id: keyof typeof controls) => controls[id], fetch);
  return { ...api, fps12, fps60, air, sound, traffic, audio, attempts: () => attempts };
}

test('12 fps holds poses between boundaries and smooth mode preserves elapsed time', () => {
  const { fps12, fps60, motionClock } = fixture();
  assert.equal(motionClock(0.082), 0);
  assert.equal(motionClock(1 / 12), 1 / 12);
  assert.equal(motionClock(1.49), 17 / 12);
  fps60.onclick();
  fps60.onclick();
  assert.equal(fps60.getAttribute('aria-pressed'), 'true');
  assert.equal(fps12.getAttribute('aria-pressed'), 'false');
  assert.equal(motionClock(1.49), 1.49);
  fps12.onclick();
  assert.equal(fps12.getAttribute('aria-pressed'), 'true');
  assert.equal(fps60.getAttribute('aria-pressed'), 'false');
  assert.equal(motionClock(1.49), 17 / 12);
});

test('local scans lock GitHub and restore the previous manual switch on exit', async () => {
  const { air, traffic, lookup, setScanning, attempts } = fixture();
  for (const locked of [false, true]) {
    if (locked) air.onclick();
    setScanning(true);
    assert.equal(air.disabled, true);
    assert.match(traffic.textContent, /GITHUB BLOCKED/);
    await assert.rejects(lookup(), /blocked/);
    setScanning(false);
    assert.equal(air.disabled, false);
    assert.equal(air.getAttribute('aria-checked'), String(locked));
    if (locked) await assert.rejects(lookup(), /blocked/);
  }
  assert.equal(attempts(), 0);
  assert.doesNotMatch(traffic.textContent, /REQUEST/);
});

test('the LCD counts attempted public requests, recovers on errors and omits identity', async () => {
  const { air, traffic, lookup, attempts } = fixture();
  assert.equal(traffic.hidden, true);
  const first = lookup();
  assert.match(traffic.textContent, /IN PROGRESS/);
  assert.equal(air.disabled, true);
  await assert.rejects(first, /Unable to reach GitHub/);
  assert.equal(air.disabled, false);
  assert.match(traffic.textContent, /1 PUBLIC REQUEST/);
  assert.equal((await lookup()).prs, 1);
  assert.equal(attempts(), 5);
  assert.match(traffic.textContent, /5 PUBLIC REQUESTS/);
  assert.doesNotMatch(traffic.textContent, /dev-example|2026|https:/);
});

test('sound effects allocate audio only on opt-in and release it on mute', () => {
  const { air, sound, audio } = fixture();
  air.onclick();
  assert.equal(audio.opened, 0);
  sound.onclick();
  assert.equal(audio.opened, 1);
  sound.onclick();
  assert.equal(audio.closed, 1);
  air.onclick();
  assert.equal(audio.opened, 1);
});
