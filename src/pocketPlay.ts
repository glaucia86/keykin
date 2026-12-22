let handoffSwing = 0;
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
  if (act === 'recover' && scene.act === 'invert') {
    handoffSwing = max(0, artTime - scene.start - (scene.variant ? 0.71 : 0.54));
  }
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
  if (act === 'balance' && !frozen && !reduceMotion.matches) {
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
    pendingFlip = -Infinity,
    lastTilt = -Infinity;
  let physicalDown = false,
    permissionAttempt = 0;
  let sensorPose: typeof scene | undefined;
  let gravity: { x: number; y: number; z: number; at: number } | undefined;
  function active() {
    return (
      !!events &&
      inView &&
      !noGpu &&
      !frozen &&
      !reduceMotion.matches &&
      !airLocked &&
      !inspecting() &&
      !document.hidden &&
      !document.querySelector('dialog[open]') &&
      !drag
    );
  }
  function suspend() {
    lastShake = pendingFlip = lastTilt = -Infinity;
    gravity = undefined;
    balance = 0;
    if (sensorPose === scene && scene.act === 'invert') {
      inverted = false;
      endAct();
    }
    sensorPose = undefined;
    physicalDown = false;
  }
  function orient(e: DeviceOrientationEvent) {
    if (!active()) return;
    const beta = e.beta,
      gamma = e.gamma;
    if (
      beta === null ||
      !Number.isFinite(beta) ||
      abs(beta) > 180 ||
      (gamma != null && (!Number.isFinite(gamma) || abs(gamma) > 90))
    ) {
      pendingFlip = -Infinity;
      return;
    }
    const now = performance.now();
    const rad = tau / 360;
    // Project gravity into the display plane, including landscape. Face down
    // (beta near 180 degrees) leaves the vertical component near zero.
    const angle = (screen.orientation?.angle ?? window.orientation ?? 0) * rad;
    const x = sin((gamma ?? 0) * rad) * cos(beta * rad),
      y = sin(beta * rad);
    const vertical = y * cos(angle) - x * sin(angle);
    const horizontal = x * cos(angle) + y * sin(angle);
    const target = abs(horizontal) < 0.04 ? 0 : 2 * clamp01(0.5 + horizontal * 0.86) - 1;
    balance += (target - balance) * (1 - Math.exp(-min(92, now - lastTilt) / 95));
    lastTilt = now;
    // Require sustained readings with hysteresis at the two edges. A
    // manually triggered inversion belongs to the person, not this sensor.
    const switching = physicalDown ? vertical > -0.28 : vertical < -0.72;
    if (!switching) pendingFlip = -Infinity;
    else if (now - pendingFlip > 450) pendingFlip = now;
    else if (now - pendingFlip >= 60) {
      pendingFlip = -Infinity;
      physicalDown = !physicalDown;
      if (physicalDown && !inverted) {
        pocketAction('invert');
        sensorPose = scene;
      } else if (!physicalDown) {
        if (sensorPose === scene && inverted && scene.act === 'invert') pocketAction('recover');
        sensorPose = undefined;
      }
    }
    changed = true;
  }
  function shake(e: DeviceMotionEvent) {
    if (!active() || physicalDown || inverted || performance.now() - lastShake < 2700) return;
    const now = performance.now();
    const direct = e.acceleration;
    let strength = 0;
    if (direct && [direct.x, direct.y, direct.z].some(Number.isFinite)) {
      strength = Math.hypot(direct.x ?? 0, direct.y ?? 0, direct.z ?? 0);
      gravity = undefined;
    } else {
      // Some phones expose only the sensor including gravity. Remove the
      // slow component and ignore the first reading after a gap or pause.
      const sample = e.accelerationIncludingGravity;
      if (!sample) return;
      const { x, y, z } = sample;
      if (x == null || y == null || z == null || ![x, y, z].every(Number.isFinite)) return;
      if (!gravity || now - gravity.at > 280) {
        gravity = { x, y, z, at: now };
        return;
      }
      const dx = x - gravity.x,
        dy = y - gravity.y,
        dz = z - gravity.z;
      const gain = 1 - Math.exp(-(now - gravity.at) / 130);
      gravity = { x: gravity.x + gain * dx, y: gravity.y + gain * dy, z: gravity.z + gain * dz, at: now };
      // Rotating the phone can move gravity between axes at constant norm.
      if (Math.abs(Math.hypot(x, y, z) - 9.81) < 1.6) return;
      strength = Math.hypot(dx, dy, dz);
    }
    if (Number.isFinite(strength) && strength > 7.8) {
      lastShake = now;
      gravity = undefined;
      pocketAction('dizzy');
    }
  }
  function disable() {
    events?.abort();
    events = undefined;
    suspend();
    changed = true;
    opt.setAttribute('aria-pressed', 'false');
    opt.textContent = 'Enable motion sensors';
    say('sensorStatus', 'Sensors off. Use the gesture keys instead.');
  }
  f.addEventListener('kin:pause', suspend, { signal });
  $('playroom').addEventListener(
    'close',
    () => {
      permissionAttempt++;
      opt.disabled = false;
    },
    { signal },
  );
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
    const request = ++permissionAttempt;
    opt.disabled = true;
    try {
      const permissions = await Promise.all(
        available.map(
          (api) =>
            (api as unknown as { requestPermission?: () => Promise<string> }).requestPermission?.() ??
            'granted',
        ),
      );
      if (request !== permissionAttempt || signal.aborted || !$('playroom').open) return;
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
      if (request !== permissionAttempt || signal.aborted) return;
      say('sensorStatus', 'Access denied. All gestures are available below.');
    } finally {
      if (request === permissionAttempt) opt.disabled = false;
    }
  };
  signal.addEventListener(
    'abort',
    () => {
      events?.abort();
      suspend();
      clearTimeout(replyTimeout);
      clearTimeout(longPress);
    },
    { once: true },
  );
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
