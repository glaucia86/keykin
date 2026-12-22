// State is scoped to this page. The sandbox's CSP is unconditional.
// The additional latch governs the two explicit, public GitHub features.
let airLocked = false,
  scanning = false,
  pendingPublic = 0,
  publicRequests = 0;
// An offline event closes this gate for all in-flight requests, including
// response bodies. Reconnecting allows new lookups without retrying old ones.
let publicConnection = new AbortController();
let domePosition = 0,
  domeTime = 0;
let stepped = false;
const motionClock = (seconds: number) => (stepped ? Math.floor(seconds * 12) / 12 : seconds);

function displayAir() {
  const closed = airLocked || scanning;
  for (const button of document.querySelectorAll<HTMLButtonElement>('.airSwitch')) {
    button.setAttribute('aria-checked', String(closed));
    button.disabled = scanning;
  }
  for (const line of document.querySelectorAll<HTMLElement>('.airPanel .connectivity')) {
    line.hidden = !publicConnection.signal.aborted;
    if (!line.hidden && !line.textContent) line.textContent = 'OFFLINE MODE • VERIFIED';
  }
  for (const line of document.querySelectorAll<HTMLElement>('.airPanel .traffic')) {
    const activity = pendingPublic
      ? 'GITHUB • PUBLIC REQUEST IN PROGRESS'
      : publicRequests
        ? 'GITHUB • ' + publicRequests + ' PUBLIC REQUEST' + (publicRequests === 1 ? '' : 'S')
        : '';
    const note = scanning ? 'LOCAL IMPORT • GITHUB BLOCKED' : airLocked ? 'GITHUB BLOCKED' : '';
    const text = [activity, note].filter(Boolean).join(' / ');
    if (line.textContent !== text) line.textContent = text;
    line.hidden = !text;
  }
  changed = true;
}

function updateConnectivity(online: boolean) {
  if (!online) publicConnection.abort(Error('GitHub is blocked while offline.'));
  else if (publicConnection.signal.aborted) publicConnection = new AbortController();
  displayAir();
}

function setScanning(value: boolean) {
  if (value === scanning) return;
  scanning = value;
  if (value) cancelPublic();
  if (!airLocked) tactileSynth.hiss(value);
  displayAir();
  if (!value) {
    const toy = $('scanToy');
    toy.getContext('2d')?.clearRect(0, 0, toy.width, toy.height);
  }
}

// The counter measures attempted public requests. It has no access to the
// reader's MessagePort, stores no URLs and never inspects response bodies.
async function githubFetch(input: RequestInfo | URL, init?: RequestInit) {
  const connection = publicConnection.signal;
  connection.throwIfAborted();
  if (airLocked || scanning)
    throw Error('GitHub is blocked. Switch off Local Air-Gap to look up public activity.');
  const caller = init?.signal ?? (input instanceof Request ? input.signal : undefined);
  const signal = caller ? AbortSignal.any([connection, caller]) : connection;
  pendingPublic++;
  publicRequests++;
  displayAir();
  try {
    return await fetch(input, { ...init, signal });
  } finally {
    pendingPublic--;
    displayAir();
  }
}

function cancelPublic() {
  if (!publicConnection.signal.aborted) {
    publicConnection.abort(Error('GitHub is blocked by Local Air-Gap.'));
    publicConnection = new AbortController();
  }
}
function advanceDome(now: number) {
  const held = glassMotion();
  if (held !== undefined) {
    domeTime = now;
    changed = true;
    domePosition = held;
    return held;
  }
  if (!scanning && airLocked && !frozen && closedBefore >= 2 && artTime - lockedAt >= 1.85) domePosition = 1;
  const target = airLocked || scanning ? 1 : 0;
  const delta = min(64, max(0, now - domeTime)) / 580;
  domeTime = now;
  if (domePosition !== target) {
    domePosition =
      reduceMotion.matches || frozen ? target : clamp01(domePosition + (target ? delta : -delta));
    changed = true;
  }
  return domePosition * domePosition * (3 - 2 * domePosition);
}

// Deliberately held in memory, like all of the studio's other preferences.
let soundOffered = false;
function offerSound() {
  if (soundOffered) return;
  const speaker = document.querySelector<HTMLButtonElement>(
    landing() ? '#home .soundKey' : 'header.wrap .soundKey',
  );
  if (!speaker || speaker.getAttribute('aria-pressed') === 'true') return;
  soundOffered = true;
  const hint = $('soundHint');
  const rect = speaker.getBoundingClientRect();
  hint.style.setProperty('--speaker-x', rect.left + rect.width / 2 + 'px');
  hint.style.setProperty('--speaker-y', rect.bottom + 'px');
  hint.hidden = false;
  window.setTimeout(() => (hint.hidden = true), 3000);
}

function setupHardware() {
  setupImpacts();
  setupLoupe();
  const { signal } = pageLife;
  const soundKeys = document.querySelectorAll<HTMLButtonElement>('.soundKey');
  const prime = (event: Event) => {
    if (!(event.target instanceof Element)) return;
    const control = event.target.closest(
      '.soundKey, #deck button, #artControls button, #benchTools button, #castKeys button, .airSwitch, #tapper, #figure3d',
    );
    if (control) tactileSynth.prime(control.matches('.soundKey'));
  };
  document.addEventListener('pointerdown', prime, { capture: true, passive: true, signal });
  document.addEventListener('touchend', prime, { capture: true, passive: true, signal });
  for (const key of soundKeys)
    key.onclick = () => {
      const enabled = key.getAttribute('aria-pressed') !== 'true';
      $('soundHint').hidden = true;
      tactileSynth.setEnabled(enabled);
      for (const btn of soundKeys) {
        btn.setAttribute('aria-pressed', String(enabled));
        setIcon(btn, enabled ? 'volume' : 'volume-off');
        btn.title = enabled ? 'Mute sound effects' : 'Turn on sound effects';
      }
    };
  for (const panel of document.querySelectorAll('.airPanel')) {
    panel.append($('airControl').content.cloneNode(true));
    const button = panel.querySelector('button');
    if (button)
      button.onclick = () => {
        if (scanning) return;
        airLocked = !airLocked;
        if (airLocked) cancelPublic();
        tactileSynth.hiss(airLocked);
        glassChanged();
        displayAir();
      };
  }
  window.addEventListener('offline', () => updateConnectivity(false), { signal });
  window.addEventListener('online', () => updateConnectivity(true), { signal });
  window.addEventListener('pageshow', () => updateConnectivity(window.navigator.onLine), { signal });
  signal.addEventListener('abort', () => publicConnection.abort(), { once: true });
  updateConnectivity(window.navigator.onLine);
  const speed = (stopMotion: boolean) => {
    stepped = stopMotion;
    $('fps12').setAttribute('aria-pressed', String(stepped));
    $('fps60').setAttribute('aria-pressed', String(!stepped));
    changed = true;
  };
  $('fps12').onclick = () => speed(true);
  $('fps60').onclick = () => speed(false);
  document.addEventListener(
    'click',
    (e) => {
      if (
        e.isTrusted &&
        e.target instanceof Element &&
        e.target.closest('#deck button, #artControls button, #benchTools button, .airSwitch')
      ) {
        if (e.target.closest('#pressB,#pressS,#pressD,#boop,#spin,#dance')) offerSound();
        tactileSynth.thock();
      }
    },
    { signal },
  );
}
