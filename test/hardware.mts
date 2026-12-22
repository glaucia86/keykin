// Run the compiled classic scripts with a minimal switch panel and offline fetch.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const scripts = ['tactileSynth', 'public', 'hardware']
  .map((name) => readFileSync('.build/' + name + '.js', 'utf8'))
  .join('\n');

function fixture(online = true, respond?: (signal: AbortSignal) => Promise<Response>) {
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
  const connectivity = { textContent: '', hidden: true };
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
    '.airPanel .connectivity': [connectivity],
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
  const browser = Object.assign(new EventTarget(), { AudioContext, navigator: { onLine: online } });
  const setOnline = (value: boolean) => {
    browser.navigator.onLine = value;
    browser.dispatchEvent(new Event(value ? 'online' : 'offline'));
  };
  const fetch = async (_input: RequestInfo | URL, init?: RequestInit) => {
    attempts++;
    if (respond) {
      assert.ok(init?.signal);
      return respond(init.signal);
    }
    if (attempts === 1) throw Error('Offline');
    return Response.json({ total_count: 1, incomplete_results: false });
  };
  const api: {
    motionClock(seconds: number): number;
    setScanning(active: boolean): void;
    lookup(signal?: AbortSignal): Promise<PublicActivity>;
  } = Function(
    'document',
    'window',
    '$',
    'fetch',
    `
    'use strict';
    let changed = false;
    const pageLife = new AbortController();
    function glassChanged() {}
    function setupImpacts() {}
    function setupLoupe() {}
    function setIcon() {}
    ${scripts}
    setupHardware();
    return { motionClock, setScanning,
      lookup: signal => githubActivity('dev-example', '2026-04-01', '2026-04-30', signal, githubFetch)
    };
  `,
  )(document, browser, (id: keyof typeof controls) => controls[id], fetch);
  return {
    ...api,
    fps12,
    fps60,
    air,
    sound,
    traffic,
    connectivity,
    setOnline,
    audio,
    attempts: () => attempts,
  };
}

test('12 fps holds poses between boundaries and smooth mode preserves elapsed time', () => {
  const { fps12, fps60, motionClock } = fixture();
  assert.equal(motionClock(0.082), 0.082);
  fps12.onclick();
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
  assert.equal(air.disabled, false);
  await assert.rejects(first, /Unable to reach GitHub/);
  assert.equal(air.disabled, false);
  assert.match(traffic.textContent, /1 PUBLIC REQUEST/);
  assert.equal((await lookup()).prs, 1);
  assert.equal(attempts(), 5);
  assert.match(traffic.textContent, /5 PUBLIC REQUESTS/);
  assert.doesNotMatch(traffic.textContent, /dev-example|2026|https:/);
});

test('starting offline blocks GitHub without probes and reconnecting preserves scan and switch state', async () => {
  const { air, connectivity, setOnline, setScanning, traffic, lookup, attempts } = fixture(false);
  assert.equal(connectivity.hidden, false);
  assert.equal(connectivity.textContent, 'OFFLINE MODE • VERIFIED');
  await assert.rejects(lookup(), /offline/i);
  setOnline(true);
  assert.equal(connectivity.hidden, true);
  assert.equal(air.getAttribute('aria-checked'), 'false');
  air.onclick();
  setScanning(true);
  setOnline(false);
  assert.match(traffic.textContent, /LOCAL IMPORT/);
  setOnline(true);
  assert.equal(air.disabled, true);
  setScanning(false);
  assert.equal(air.getAttribute('aria-checked'), 'true');
  await assert.rejects(lookup(), /blocked/);
  assert.equal(attempts(), 0);
});

test('disconnect aborts pending requests, retains the count and never retries on reconnect', async () => {
  const signals: AbortSignal[] = [];
  const { connectivity, setOnline, traffic, lookup, attempts } = fixture(true, async (signal) => {
    signals.push(signal);
    if (signals.length <= 2)
      return new Promise<Response>((_, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      });
    return Response.json({ total_count: 1, incomplete_results: false });
  });
  const first = lookup();
  const second = lookup();
  setOnline(false);
  assert.equal(signals.length, 2);
  assert.ok(signals.every((signal) => signal.aborted));
  await Promise.all([assert.rejects(first), assert.rejects(second)]);
  assert.equal(connectivity.hidden, false);
  assert.match(traffic.textContent, /2 PUBLIC REQUESTS/);
  await assert.rejects(lookup(), /offline/i);
  setOnline(true);
  assert.equal(attempts(), 2);
  assert.equal((await lookup()).prs, 1);
  assert.match(traffic.textContent, /6 PUBLIC REQUESTS/);
});

test('a caller can still cancel a public lookup while online', async () => {
  const { lookup, attempts } = fixture(
    true,
    (signal) =>
      new Promise<Response>((_, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      }),
  );
  const caller = new AbortController();
  const pending = lookup(caller.signal);
  caller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
  assert.equal(attempts(), 1);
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

test('closing the dome cancels a live public request before any animation, without retry', async () => {
  let inFlight: AbortSignal | undefined;
  const { air, lookup, attempts } = fixture(true, async (signal) => {
    inFlight = signal;
    return new Promise<Response>((_, reject) =>
      signal.addEventListener('abort', () => reject(signal.reason), { once: true }),
    );
  });
  const result = lookup();
  assert.equal(air.disabled, false);
  air.onclick();
  assert.ok(inFlight?.aborted);
  await assert.rejects(result);
  await assert.rejects(lookup(), /blocked/);
  air.onclick();
  assert.equal(attempts(), 1);
});
