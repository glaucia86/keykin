// State is scoped to this page. The sandbox's CSP is unconditional.
// The additional latch governs the two explicit, public GitHub features.
let airLocked = false,
  scanning = false,
  pendingPublic = 0,
  publicRequests = 0;
let domePosition = 0,
  domeTime = 0;
let stepped = true;
const motionClock = (seconds: number) => (stepped ? Math.floor(seconds * 12) / 12 : seconds);

function displayAir() {
  const closed = airLocked || scanning;
  for (const button of document.querySelectorAll<HTMLButtonElement>('.airSwitch')) {
    button.setAttribute('aria-checked', String(closed));
    button.disabled = scanning || pendingPublic > 0;
  }
  for (const line of document.querySelectorAll<HTMLElement>('.airPanel .traffic')) {
    const activity = pendingPublic
      ? 'GITHUB • PUBLIC REQUEST IN PROGRESS'
      : publicRequests
        ? 'GITHUB • ' + publicRequests + ' PUBLIC REQUEST' + (publicRequests === 1 ? '' : 'S')
        : '';
    const note = scanning ? 'LOCAL IMPORT • GITHUB BLOCKED' : airLocked ? 'GITHUB BLOCKED' : '';
    line.textContent = [activity, note].filter(Boolean).join(' / ');
    line.hidden = !line.textContent;
  }
  changed = true;
}

function setScanning(value: boolean) {
  if (value === scanning) return;
  scanning = value;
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
  if (airLocked || scanning)
    throw Error('GitHub is blocked. Switch off Local Air-Gap to look up public activity.');
  pendingPublic++;
  publicRequests++;
  displayAir();
  try {
    return await fetch(input, init);
  } finally {
    pendingPublic--;
    displayAir();
  }
}

function advanceDome(now: number) {
  const target = airLocked || scanning ? 1 : 0;
  const delta = min(64, max(0, now - domeTime)) / 580;
  domeTime = now;
  if (domePosition !== target) {
    domePosition = reduceMotion.matches ? target : clamp01(domePosition + (target ? delta : -delta));
    changed = true;
  }
  return domePosition * domePosition * (3 - 2 * domePosition);
}

function setupHardware() {
  setupImpacts();
  setupLoupe();
  const soundKeys = document.querySelectorAll<HTMLButtonElement>('.soundKey');
  for (const key of soundKeys)
    key.onclick = () => {
      const enabled = key.getAttribute('aria-pressed') !== 'true';
      tactileSynth.setEnabled(enabled);
      for (const btn of soundKeys) {
        btn.setAttribute('aria-pressed', String(enabled));
        btn.innerHTML = enabled ? '[[volume]]' : '[[volume-off]]';
        btn.title = enabled ? 'Mute sound effects' : 'Turn on sound effects';
      }
    };
  for (const panel of document.querySelectorAll('.airPanel')) {
    panel.append($('airControl').content.cloneNode(true));
    const button = panel.querySelector('button');
    if (button)
      button.onclick = () => {
        if (scanning || pendingPublic) return;
        airLocked = !airLocked;
        tactileSynth.hiss(airLocked);
        displayAir();
      };
  }
  displayAir();
  const key = $('clockKey');
  key.onclick = () => {
    stepped = !stepped;
    key.setAttribute('aria-pressed', String(stepped));
    key.title = stepped ? 'Switch to smooth motion' : 'Switch to stop motion';
    const label = key.querySelector('span');
    if (label) label.textContent = stepped ? '12fps' : '60fps';
    changed = true;
  };
  document.addEventListener('click', (e) => {
    if (
      e.isTrusted &&
      e.target instanceof Element &&
      e.target.closest('#deck button, #artControls button, .airSwitch')
    ) {
      tactileSynth.thock();
    }
  });
}
