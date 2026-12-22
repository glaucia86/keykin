let inverted = false,
  longPress = 0;
function vibrateKin() {
  if ($('vibrate').checked && navigator.vibrate) navigator.vibrate(22);
}
function heldStill() {
  clearTimeout(longPress);
  carried = fallFrom = null;
  inverted = false;
  balance = 0;
}
function pocketAction(act: string, point?: Spot) {
  if (act === 'visit') {
    exploreKin();
    return;
  }
  if (airLocked || inspecting() || noGpu) return;
  if (act === 'invert' && inverted) act = 'recover';
  stopPerformance();
  inverted = act === 'invert';
  const attempt = countKin(act);
  if (act !== 'recover') rememberKin(act);
  const label: Record<string, string> = {
    pet: attempt >= 2 ? 'A high five for you!' : attempt ? 'One more, please!' : 'A little head rub.',
    tickle: 'Tickles!',
    lift: 'Up we go!',
    balance: 'Balancing…',
    dizzy: 'A little dizzy!',
    invert: attempt ? 'Ready this time!' : 'Hanging on!',
    recover: 'Back on my feet.',
  };
  announce(kin().name + ' · ' + (label[act] ?? ''));
  vibrateKin();
  if (act === 'pet') petSide = point?.x ?? 0.5;
  if (frozen || reduceMotion.matches) {
    clearTimeout(replyTimeout);
    stillReply = label[act] ?? '';
    replyTimeout = window.setTimeout(() => {
      stillReply = '';
      petSide = 0.5;
      changed = true;
    }, 1850);
    activateStage();
  }
  if (act === 'balance') {
    balance = 0.88;
    window.setTimeout(() => {
      balance = 0;
      changed = true;
    }, 1200);
  }
  if (act === 'lift') fallFrom = null;
  startAct(
    act,
    act === 'invert' || (act === 'lift' && drag)
      ? Infinity
      : act === 'recover'
        ? 2.76
        : act === 'pet' && attempt >= 2
          ? 1.94
          : 1.34,
    attempt,
  );
  if (act === 'lift' && !drag) {
    window.setTimeout(() => {
      if (scene.act === 'lift' && !drag) dropKin();
    }, 1080);
  }
  if (act === 'recover') labSound('land');
  else if (['dizzy', 'tickle', 'pet'].includes(act)) labSound(act);
  else tactileSynth.chirp(kin());
  changed = true;
}
function dropKin() {
  fallFrom = carried;
  carried = null;
  startAct('land', 0.88);
  vibrateKin();
  labSound('land');
}
function canvasSpot(e: PointerEvent) {
  const b = bg.canvas.getBoundingClientRect();
  return { x: clamp01((e.clientX - b.left) / b.width), y: clamp01((e.clientY - b.top) / b.height) };
}
function setupPocketPlay() {
  const { signal } = pageLife;
  const f = bg.canvas;
  const feedback = $('vibrate');
  feedback.disabled = !navigator.vibrate;
  if (feedback.disabled) feedback.parentElement?.append(' · unavailable');
  feedback.onchange = vibrateKin;
  for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-act]')) {
    btn.onclick = () => {
      $('playroom').close();
      if (!inView) stageShell().scrollIntoView({ block: 'center', behavior: 'instant' });
      f.focus({ preventScroll: true });
      pocketAction(btn.dataset.act!);
    };
  }
  f.addEventListener(
    'keydown',
    (e) => {
      if (e.isComposing || e.ctrlKey || e.altKey || e.metaKey || e.repeat || inspecting()) return;
      const keys: Record<string, string> = {
        p: 'pet',
        t: 'tickle',
        l: 'lift',
        a: 'balance',
        j: 'dizzy',
        i: 'invert',
      };
      const act = keys[e.key.toLowerCase()];
      if (act) {
        e.preventDefault();
        pocketAction(act);
      }
    },
    { signal },
  );
  const opt = $('motionOpt');
  let events: AbortController | undefined;
  let lastShake = -Infinity,
    flipped = false;
  function active() {
    return (
      inView &&
      !frozen &&
      !airLocked &&
      !inspecting() &&
      !document.hidden &&
      !document.querySelector('dialog[open]') &&
      !drag
    );
  }
  function orient(e: DeviceOrientationEvent) {
    if (!active()) return;
    // Gravity along the portrait axis changes sign when the top edge
    // points down. A face-down device (beta near ±180°) is horizontal.
    const upright = e.beta === null ? null : sin((e.beta * tau) / 360);
    balance = 2 * clamp01(0.5 + (e.gamma ?? 0) / 72) - 1;
    if (upright !== null && upright < -0.72 && !flipped) {
      flipped = true;
      pocketAction('invert');
    } else if (upright !== null && upright > -0.28 && flipped) {
      flipped = false;
      if (inverted) pocketAction('recover');
    }
    changed = true;
  }
  function shake(e: DeviceMotionEvent) {
    if (!active() || flipped || !e.acceleration || performance.now() - lastShake < 2700) return;
    const { x, y, z } = e.acceleration;
    if (Math.hypot(x ?? 0, y ?? 0, z ?? 0) > 7.8) {
      lastShake = performance.now();
      pocketAction('dizzy');
    }
  }
  function disable() {
    events?.abort();
    events = undefined;
    balance = 0;
    flipped = false;
    opt.setAttribute('aria-pressed', 'false');
    opt.textContent = 'Enable motion sensors';
    if (inverted) pocketAction('recover');
    say('sensorStatus', 'Sensors off. Use the gesture keys instead.');
  }
  opt.onclick = async () => {
    if (events) {
      disable();
      return;
    }
    const available = [window.DeviceOrientationEvent, window.DeviceMotionEvent].filter(Boolean);
    if (!available.length) {
      say('sensorStatus', 'No motion sensors available. Try the gesture keys below.');
      return;
    }
    opt.disabled = true;
    try {
      const permissions = await Promise.all(
        available.map(
          (api) =>
            (api as unknown as { requestPermission?: () => Promise<string> }).requestPermission?.() ??
            'granted',
        ),
      );
      if (signal.aborted || !$('playroom').open) return;
      if (permissions.some((p) => p !== 'granted')) throw Error();
      events = new AbortController();
      window.addEventListener('deviceorientation', orient, { signal: events.signal });
      window.addEventListener('devicemotion', shake, { signal: events.signal });
      opt.setAttribute('aria-pressed', 'true');
      opt.textContent = 'Disable motion sensors';
      say(
        'sensorStatus',
        'Listening while the toy is visible. If your device sends no readings, use the gesture keys.',
      );
    } catch {
      say('sensorStatus', 'Access denied. All gestures are available below.');
    } finally {
      opt.disabled = false;
    }
  };
  signal.addEventListener('abort', () => events?.abort(), { once: true });
}
function setupOffline() {
  const { signal } = pageLife;
  let invite: (Event & { prompt: () => Promise<void> }) | null = null;
  window.addEventListener(
    'beforeinstallprompt',
    (e) => {
      e.preventDefault();
      invite = e as Event & { prompt: () => Promise<void> };
      $('installKin').hidden = false;
    },
    { signal },
  );
  $('installKin').onclick = () => {
    void invite?.prompt();
    invite = null;
    $('installKin').hidden = true;
  };
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  const manifest = document.querySelector<HTMLLinkElement>('link[rel=manifest]')!;
  const url = new URL('sw.js', manifest.href);
  void navigator.serviceWorker
    .register(url, { updateViaCache: 'none' })
    .then(() => navigator.serviceWorker.ready)
    .then(() => {
      say(
        'offlineState',
        'Ready offline. Reopen to play, visit your saved shelf or prepare files. GitHub lookups need a connection. Install from your browser menu or use Add to Home Screen.',
      );
    })
    .catch(() => say('offlineState', 'Offline setup unavailable. You can keep playing in this tab.'));
}
