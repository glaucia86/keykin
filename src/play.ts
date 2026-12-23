// Coalesce raw pointer events into one gaze target per pose. Never persist them.
let gazePoint: Spot | null = null;
let command = 0,
  since = -99,
  pointerX = 0,
  pointerY = 0,
  pairTime = 0,
  pairAge = 0;
let crewSwap: { from: Kin; start: number } | null = null;
let lastActivity = performance.now(),
  idleTapped = false,
  lastBeat = -1;
let lastPose = -1;
let targetX = 0,
  targetY = 0;
let guest: Kin | null = null;
function kin(): Kin {
  return landing() ? homeCompanion() : traits(s, light);
}
function impact(kind: KinImpact['kind'], beat = 0, x = 0.5, y = 0.44) {
  bg.canvas.dispatchEvent(
    new CustomEvent<KinImpact>('kin:impact', {
      bubbles: true,
      detail: { kind, beat, x, y },
    }),
  );
}

function activity() {
  lastActivity = performance.now();
  idleTapped = false;
}

let danceClock: (() => number) | undefined;
function stopPerformance() {
  if (command === 3) tactileSynth.silence('music', 'voice');
  command = 0;
  danceClock = undefined;
}
function perform(mode: number, user = true) {
  endAct();
  heldStill();
  if (user) rememberKin(['', 'boop', 'spin', 'dance'][mode]);
  activity();
  crewSwap = null;
  command = mode;
  lastBeat = -1;
  since = artTime;
  changed = true;
  danceClock = tactileSynth.action(kin(), mode);
  if (mode === 3 && !danceClock) {
    const origin = performance.now();
    danceClock = () => (performance.now() - origin) / 1000;
  }
  if (mode === 2) impact('spin');
}

function motion() {
  const buttons = [$('pause')];
  if ($('home')) buttons.push($('stillness'));
  for (const button of buttons) {
    setIcon(button, frozen ? 'filled/player-play' : 'filled/player-pause');
    button.ariaLabel = frozen ? 'Resume idle motion' : 'Pause idle motion';
  }
  changed = true;
}

// One pending frame at most. The figure moves between home and the studio,
// while imports and pairing have their own independently visible canvases.
let refreshStage = () => {};
let activateStage = () => {};
function setupStageLoop() {
  const { signal } = pageLife;
  const figure = bg.canvas,
    scan = $('scanToy'),
    duet = $('duet');
  const visible = new Set<Element>();
  let parked = false;
  let activated = !landing() || !reduceMotion.matches;
  let active: HTMLCanvasElement | null = null;
  let frame: number | undefined;
  function surface() {
    if (signal.aborted || parked || document.hidden || noGpu || rendering) return null;
    const modal = document.querySelector('dialog[open]');
    if (modal === $('setup') && scanning && visible.has(scan)) return scan;
    if (modal === $('pairing') && guest && pairAge < 3200 && visible.has(duet)) return duet;
    return !modal && activated && (inView || isRoaming()) ? figure : null;
  }
  function tick(now: number) {
    frame = undefined;
    if (!active) return;
    if (active === figure && !inView && !isRoaming()) return refreshStage();
    if (!lastDraw) lastDraw = domeTime = now;
    const elapsed = min(200, max(0, now - lastDraw));
    lastDraw = now;
    if (active === duet) {
      pairAge += elapsed;
      if (pairAge - pairTime >= 63 || reduceMotion.matches) {
        pairTime = pairAge;
        paintPair(duet, reduceMotion.matches ? 0.67 : pairAge / 1000);
      }
      if (reduceMotion.matches) pairAge = 3200;
      if (pairAge >= 3200) return refreshStage();
    } else animate(now, elapsed);
    if (noGpu) return refreshStage();
    if (active && frame === undefined) frame = requestAnimationFrame(tick);
  }
  refreshStage = () => {
    const next = surface();
    if (active === next) return;
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
    lastDraw = 0;
    if (active === figure) {
      resetTrip();
      $('loupe').hidden = true;
      figure.dispatchEvent(new Event('kin:pause'));
    }
    active = next;
    activity();
    changed = true;
    if (active) frame = requestAnimationFrame(tick);
  };

  // Reduced motion keeps the poster until interaction or identity restoration. Scans and
  // modal players run independently, and visiting the studio wakes it for good.
  function activate() {
    activated = true;
    refreshStage();
  }
  activateStage = activate;
  if (!activated) {
    const first = { capture: true, passive: true, once: true, signal };
    $('stage').addEventListener('pointermove', activate, first);
    for (const surface of [$('stage'), $('castKeys')])
      for (const event of ['pointerdown', 'focusin', 'click'] as const)
        surface.addEventListener(event, activate, first);
  }
  const intersections = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) visible.add(entry.target);
      else visible.delete(entry.target);
    }
    inView = visible.has(figure);
    refreshStage();
  });
  inView = false;
  for (const canvas of [figure, scan, duet]) intersections.observe(canvas);
  const resize = new ResizeObserver(() => {
    changed = true;
  });
  resize.observe(figure);
  const panels = new MutationObserver(() => {
    if (!landing()) activated = true;
    if (!document.querySelector('dialog[open]')) window.trimKinCache?.(kin());
    refreshStage();
  });
  panels.observe(document.body, { attributeFilter: ['class'] });
  for (const dialog of document.querySelectorAll('dialog'))
    panels.observe(dialog, { attributeFilter: ['open'] });
  panels.observe($('busyPanel'), { attributeFilter: ['hidden'] });
  document.addEventListener('visibilitychange', refreshStage, { signal });
  window.addEventListener(
    'pagehide',
    () => {
      parked = true;
      refreshStage();
    },
    { signal },
  );
  window.addEventListener(
    'pageshow',
    () => {
      parked = false;
      refreshStage();
    },
    { signal },
  );
  signal.addEventListener(
    'abort',
    () => {
      refreshStage();
      panels.disconnect();
      intersections.disconnect();
      resize.disconnect();
    },
    { once: true },
  );
}

// Adapt only the live backing store. Give a slow display a few frames
// before stepping down, and require sustained headroom to step back up.
let slowFrames = 0,
  quality = 0,
  headroom = 0;
let gazeTime = 0,
  lastLook = -Infinity;
function livePixels(css: number, elapsed: number) {
  const natural = Math.round(css * min(window.devicePixelRatio || 1, 1.6));
  if (scene.act === 'hello' && artTime - scene.start < 1.19) return min(natural, 192);
  if (elapsed > 0 && !frozen) {
    slowFrames = min(9, max(0, slowFrames + (elapsed > 42 ? 1 : elapsed < 30 ? -1 : 0)));
    headroom = elapsed < 22 ? headroom + 1 : 0;
    if (slowFrames >= 4 && quality < 3) {
      quality++;
      slowFrames = 0;
    } else if (headroom > 100 && quality) {
      quality--;
      headroom = 0;
    }
  }
  // Never enlarge a small canvas, and keep the scanner legible.
  const ceiling = [840, 520, 384, 304][quality];
  const ratio = [1, 0.92, 0.84, 0.8][quality];
  const floor = inspecting() ? 360 : 256;
  return min(natural, max(floor, min(ceiling, Math.round(natural * ratio))));
}
function animate(now: number, elapsed: number) {
  if (!frozen || command || crewSwap) artTime += elapsed * 0.001;
  const dome = advanceDome(now);
  const studio = !landing() && !scanning;
  const exploded = studio ? explodedView.advance(elapsed) : 0;
  const night = inspecting()
    ? 0.72
    : studio
      ? benchLamp.advance(elapsed)
      : roomHour >= 20 || roomHour < 5
        ? 0.42
        : 0;

  // A single exposure drives all the joints, including an action that
  // began between two frames. Orbit, the lens and the dome are continuous.
  const t = motionClock(artTime);
  const age = command === 3 && danceClock ? motionClock(danceClock()) : max(0, t - motionClock(since));
  const swap = crewSwap ? max(0, t - motionClock(crewSwap.start)) : undefined;
  if (command && age >= 3.15) stopPerformance();
  const newPose = lastPose !== t;
  const next = changed || newPose;
  if (!next && (!inspecting() || scanning || (!lensDirty && !$('loupe').hidden))) return;
  const context = scanning ? canvasContext($('scanToy')) : bg,
    f = context.canvas,
    box = f.getBoundingClientRect();
  if (box.width < 4 || box.height < 4) return;
  const k = crewSwap && swap !== undefined && swap < 0.33 ? crewSwap.from : kin();
  if (!next) {
    drawLoupe(k, box);
    return;
  }
  const size = scanning ? 420 : livePixels(box.width, elapsed);
  if (f.width !== size || f.height !== size) {
    f.width = size;
    f.height = size;
  }
  if (newPose) {
    // Eyes follow the pointer in toy coordinates. A short pause restores
    // eye contact, independently of stop-motion and actual frame rate.
    if (gazePoint) {
      targetX = 2 * clamp01((gazePoint.x - box.left) / box.width) - 1;
      targetY = 1 - 2 * clamp01((gazePoint.y - box.top) / box.height + 0.13);
      gazePoint = null;
    }
    if (now - lastLook > 1450) targetX = targetY = 0;
    const easing = 1 - Math.exp(-min(220, max(0, now - gazeTime)) / 104);
    gazeTime = now;
    pointerX += (targetX - pointerX) * easing;
    pointerY += (targetY - pointerY) * easing;
  }
  const quiet = (now - lastActivity) / 1000 - 8;
  const tapAge =
    !frozen &&
    !reduceMotion.matches &&
    !scanning &&
    !exploded &&
    !airLocked &&
    !scene.act &&
    !focused &&
    !drag &&
    document.hasFocus() &&
    box.bottom > 0 &&
    box.top < innerHeight &&
    quiet >= 0 &&
    quiet <= 1.65
      ? motionClock(quiet)
      : undefined;
  const contact = tapAge !== undefined && tapAge >= 2 / 3 && !idleTapped;
  try {
    const annotate = exploded > 0.5;
    if (!annotate) $('callouts').hidden = true;
    if (!graphicsReady()) return;
    const opt: KinViewOptions = scanning ? {} : liveFrame(k);
    const out = kinView(k, {
      ...opt,
      ...(!scanning ? scanOptions() : {}),
      w: size,
      h: size,
      t,
      launch: landing(),
      live: true,
      dome,
      exploded,
      night,
      callouts: annotate ? (points) => drawCallouts(k, points, box.width, exploded) : undefined,
      swap,
      tapAge,
      yaw: az,
      pitch: el,
      mode: command,
      age,
      look: pointerX,
      tilt: pointerY,
      inspect: !scanning && inspecting() ? blueprint : undefined,
      contactPoint: contact
        ? (x, y) => {
            idleTapped = true;
            impact('tap', 0, x, y);
            tactileSynth.tap();
          }
        : undefined,
    });
    context.globalCompositeOperation = 'copy';
    context.drawImage(out, 0, 0);
    context.globalCompositeOperation = 'source-over';
    if (!scanning) {
      dressBench(opt, t, age, box);
      drawProps(context, opt);
      fly(f, box, opt.act ?? '', opt.actAge ?? 0);
    }
    if (!scanning && inspecting()) {
      lensDirty = true;
      drawLoupe(k, box);
    }
    if (!scanning && command === 1 && age >= 0.25 && lastBeat < 0) {
      lastBeat = 0;
      impact('boop');
    } else if (!scanning && command === 3 && age < 3) {
      const beat = Math.floor((age * (opt.bpm ?? 120)) / 60 + 1e-8);
      if (beat !== lastBeat) {
        lastBeat = beat;
        impact('dance', beat);
      }
    }
    if (swap !== undefined && swap >= 1.6) crewSwap = null;
    if (landing()) $('still').hidden = true;
  } catch {
    staticFallback();
  }
  lastPose = t;
  changed = false;
}
function staticFallback() {
  if (noGpu) return;
  noGpu = true;
  $('callouts').hidden = $('benchTools').hidden = true;
  resetLens();
  $('scanToy').hidden = true;
  $('duoOpen').hidden = true;
  if ($('home')) {
    for (const id of ['deck', 'playRush', 'homeBook', 'findTwin'] as const) $(id).hidden = true;
    $('still').hidden = false;
    $('watchSample').disabled = true;
    $('castKeys')
      .querySelectorAll('button')
      .forEach((b) => (b.disabled = true));
    const hint = document.querySelector('.introPal p');
    if (hint) hint.textContent = 'Enable WebGL 2 to play.';
  }
  $('gpuNote').hidden = false;
  $('figure3d').hidden = true;
  $('fromPhone').hidden =
    $('arcade').hidden =
    $('artControls').hidden =
    $('yearbook').hidden =
    $('pair').hidden =
      true;
  $('save').disabled = $('watch').disabled = true;

  refreshStage();
}
// The static build wraps the engine so the landing poster needs no WebGL.
declare function bootKin(): void;
function graphicsReady() {
  if (noGpu) return false;
  try {
    if (typeof window.kinView !== 'function') bootKin();
    window.prepareKin();
    return true;
  } catch {
    staticFallback();
    return false;
  }
}
function artHandlers() {
  setupBench();
  const { signal } = pageLife;
  const f = $('figure3d');
  let heldTouch = false;
  let captured: number | undefined;
  const releaseDrag = (released = false) => {
    heldTouch = false;
    clearTimeout(longPress);
    if (captured !== undefined && f.hasPointerCapture(captured)) f.releasePointerCapture(captured);
    captured = undefined;
    if (carried) {
      if (released) dropKin();
      else {
        carried = fallFrom = null;
        endAct();
        tactileSynth.silence('voice');
      }
    }
    glassTouch = undefined;
    drag = null;
    f.classList.remove('dragging');
  };
  function suspendStage(lost: boolean) {
    noGpu = lost;
    $('gpuStatus').hidden = !lost;
    for (const element of document.querySelectorAll<HTMLElement>(
      '#deck,#castKeys,#playRush,#homeBook,#findTwin,#watchSample,#exhibit,#fromPhone,#arcade,#yearbook,#pair,#watch,#save,#duoOpen',
    ))
      element.inert = lost;
    if (lost) {
      releaseDrag();
      resetLens();
      resetTrip();
      // Stop the separate RAF loops and discard any incomplete previews.
      for (const id of ['rush', 'player', 'album', 'twins', 'pairing'] as const) $(id).close();
      if (!rendering) $('export').close();
      edition++;
    } else {
      changed = true;
      if (!landing()) sync();
      activity();
    }
    refreshStage();
  }
  window.addEventListener('kin:contextlost', () => suspendStage(true), { signal });
  window.addEventListener('kin:contextrestored', () => suspendStage(false), { signal });
  reduceMotion.addEventListener(
    'change',
    (e) => {
      frozen = e.matches;
      endAct();
      heldStill();
      document.body.classList.toggle('stillWorld', frozen);
      targetX = targetY = pointerX = pointerY = 0;
      crewSwap = null;
      stopPerformance();
      activity();
      motion();
    },
    { signal },
  );
  window.addEventListener(
    'pointermove',
    (e) => {
      if (!inView || noGpu) return;
      activity();
      if (e.pointerType === 'touch' || frozen || reduceMotion.matches || (airLocked && e.target === f))
        return;
      if (document.querySelector('dialog[open]')) return;
      gazePoint = { x: e.clientX, y: e.clientY };
      lastLook = performance.now();
    },
    { passive: true, signal },
  );
  for (const event of ['pointerdown', 'keydown', 'scroll', 'focus', 'blur'] as const)
    window.addEventListener(event, activity, { passive: true, signal });
  const resetPointer = () => {
    releaseDrag();
    gazePoint = null;
    targetX = targetY = 0;
  };
  document.documentElement.addEventListener(
    'pointerleave',
    () => {
      gazePoint = null;
      targetX = targetY = 0;
    },
    { signal },
  );
  window.addEventListener('blur', resetPointer, { signal });
  f.addEventListener(
    'kin:pause',
    () => {
      resetPointer();
      stopPerformance();
      tactileSynth.silence('scan', 'ambient');
    },
    { signal },
  );
  document.addEventListener(
    'keydown',
    (e) => {
      if (
        noGpu ||
        !inView ||
        e.isComposing ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        e.repeat ||
        e.defaultPrevented ||
        document.querySelector('dialog[open]') ||
        !(e.target instanceof Element) ||
        !e.target.closest('#stage,#castKeys,#exhibit') ||
        e.target.closest('input,textarea,select,[contenteditable]')
      )
        return;
      if (!landing() && e.key.toLowerCase() === 'e') {
        $('explode').click();
        tactileSynth.thock();
        return;
      }
      const i = ['b', 's', 'd'].indexOf(e.key.toLowerCase());
      if (i < 0) return;
      const id = (
        landing() ? (['pressB', 'pressS', 'pressD'] as const) : (['boop', 'spin', 'dance'] as const)
      )[i];
      offerSound();
      perform(i + 1);
      tactileSynth.thock(i);
      if (!reduceMotion.matches)
        $(id).animate([{ transform: 'translateY(4px)' }, { transform: 'translateY(0px)' }], {
          duration: 230,
        });
    },
    { signal },
  );
  f.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    f.setPointerCapture(e.pointerId);
    captured = e.pointerId;
    if (inspecting()) {
      positionLens(e);
      return;
    }
    drag = { x: e.clientX, y: e.clientY, az, el, moved: false };
    if (!frozen && !reduceMotion.matches)
      longPress = window.setTimeout(() => {
        if (!drag || drag.moved || inspecting()) return;
        heldTouch = e.pointerType === 'touch';
        if (airLocked) {
          glassTouch = canvasSpot(e);
          drag.moved = true;
          f.classList.add('dragging');
          changed = true;
          return;
        }
        carried = { x: 0, y: -25 };
        drag.moved = true;
        f.classList.add('dragging');
        pocketAction('lift');
      }, 260);
  };
  // A browser decides touch-action at pointerdown, before a long press can
  // promote this gesture to a lift. Preserve normal page panning until then.
  f.addEventListener(
    'touchmove',
    (e) => {
      if (e.cancelable && e.touches.length === 1 && heldTouch && (carried || glassTouch)) e.preventDefault();
    },
    { passive: false, signal },
  );
  f.onpointermove = (e) => {
    if (airLocked && !frozen && !inspecting() && e.pointerType !== 'touch') {
      const point = canvasSpot(e);
      lastLook = performance.now();
      targetX = (point.x - 0.5) * 2;
      targetY = (0.5 - point.y) * 2;
    }
    if (!drag || !e.isPrimary || inspecting()) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (!drag.moved) {
      if (Math.hypot(dx, dy) <= 5) return;
      drag.moved = true;
      f.classList.add('dragging');
    }
    if (airLocked) {
      glassTouch = canvasSpot(e);
      changed = true;
      return;
    }
    if (carried) {
      carried = { x: dx, y: dy - 25 };
      changed = true;
      return;
    }
    az = drag.az + dx * 0.009;
    el = min(0.47, max(-0.44, drag.el - dy * 0.005));
    changed = true;
  };
  f.onpointerup = (e) => {
    if (!e.isPrimary) return;
    if (drag && !drag.moved && !inspecting()) {
      const point = canvasSpot(e);
      if (airLocked) knock(point);
      else if (point.y < 0.44) pocketAction('pet', point);
      else if (point.y > 0.52 && point.y < 0.75) pocketAction('tickle');
      else {
        tactileSynth.thock();
        perform(1);
      }
    }
    releaseDrag(true);
  };
  f.onpointercancel = f.onlostpointercapture = (e) => {
    if (e.isPrimary) releaseDrag();
  };
  f.addEventListener(
    'keydown',
    (e) => {
      if (e.isComposing || e.ctrlKey || e.altKey || e.metaKey || e.defaultPrevented || noGpu) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        if (!e.repeat) airLocked ? knock({ x: 0.5, y: 0.47 }) : perform(1);
      }
      if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault();
        az += (e.key === 'ArrowLeft' ? -1 : 1) * 0.21;
        changed = true;
      }
    },
    { signal },
  );
  $('pause').onclick = () => {
    frozen = !frozen;
    endAct();
    heldStill();
    document.body.classList.toggle('stillWorld', frozen);
    if (frozen) tactileSynth.silence('music', 'voice', 'ambient', 'control');
    if (frozen) {
      stopPerformance();
      since = -90;
      crewSwap = null;
      targetX = targetY = 0;
    }
    motion();
  };
  motion();
  for (const [i, id] of (['boop', 'spin', 'dance'] as const).entries()) $(id).onclick = () => perform(i + 1);
  $('dress').onclick = () => {
    light = (light + 1) % 3;
    sync();
    perform(2);
  };
  $('pair').onclick = () => {
    if (!graphicsReady()) return;
    $('theirCode').value = '';
    guest = companion(kin());
    say('yourCode', kinCode(kin()));
    openDialog($('pairing'));
    startPair('Guest preview. Enter a Kin Code to bring a friend.');
  };
  $('visitor').onclick = () => {
    if (!guest) return;
    guest = companion(guest);
    $('theirCode').value = '';
    startPair('Guest preview. Tap the duo to play again.');
  };
  $('copyKin').onclick = async () => {
    try {
      await navigator.clipboard.writeText(kinCode(kin()));
      say('pairStatus', 'Kin Code copied. Your usage totals stay here.');
    } catch {
      say('pairStatus', 'Copy the code above to share your character.');
      const r = document.createRange();
      r.selectNodeContents($('yourCode'));
      const selection = getSelection();
      selection?.removeAllRanges();
      selection?.addRange(r);
    }
  };
  $('duet').onclick = () => {
    if (!guest) return;
    startPair('');
    tactileSynth.action(guest, 1);
  };
  $('duet').addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      if (!e.repeat) $('duet').click();
    },
    { signal },
  );
  $('theirCode').addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Enter' && !e.repeat && !e.isComposing) $('addKin').click();
    },
    { signal },
  );
  $('addKin').onclick = () => {
    const candidate = decodeKin($('theirCode').value);
    if (!candidate) {
      say('pairStatus', 'Check your six-character Kin Code.');
      return;
    }
    guest = candidate;
    startPair('Paired. Your duo poster includes the characters and their names.');
    tactileSynth.action(guest, 3);
  };
  $('duetSave').onclick = () => {
    if (!guest) return;
    const name = kin().name + '-and-' + guest.name;
    const cv = document.createElement('canvas');
    cv.width = cv.height = 1080;
    paintPair(cv, 0.74, true);
    cv.toBlob((blob) => {
      if (blob) download(blob, 'keykin-' + name + '.png');
    }, 'image/png');
  };
  $('pairing').addEventListener(
    'close',
    () => {
      if ($('pairing').open) return;
      $('theirCode').value = '';
      say('cast', '');
      say('yourCode', '');
      say('pairStatus', '');
      guest = null;
      $('duet').getContext('2d')?.clearRect(0, 0, 760, 476);
    },
    { signal },
  );
  $('yearbook').onclick = openAlbum;
  $('album').addEventListener(
    'close',
    () => {
      if ($('album').open) return;
      edition++;
      $('sheet').onclick = $('monthLink').onchange = null;
      $('sheet').getContext('2d')?.clearRect(0, 0, 1080, 1350);
      $('monthLink').replaceChildren();
      changed = true;
    },
    { signal },
  );
  $('saveAlbum').onclick = () =>
    $('sheet').toBlob((b) => {
      if (b)
        download(
          b,
          (landing() || isSample ? 'sample-' : '') +
            'keykin-' +
            (landing() ? '2026' : s.start.slice(0, 4)) +
            '-yearbook.png',
        );
    }, 'image/png');
  if (location.hash === '#yearbook')
    requestAnimationFrame(() => {
      if (!noGpu) openAlbum();
    });
}
function startPair(msg: string) {
  if (!guest) return;
  say('cast', kin().name + ' + ' + guest.name);
  say('pairStatus', msg);
  pairAge = 0;
  pairTime = -Infinity;
  refreshStage();
}
function paintPair(cv: HTMLCanvasElement, t: number, poster = false) {
  if (!guest) return;
  const P = cv.width,
    c = cv.getContext('2d');
  if (!c) return;
  c.clearRect(0, 0, P, cv.height);
  if (poster) {
    c.fillStyle = '#faf8f1';
    c.fillRect(0, 0, P, P);
    letter(c, 'CODEX  /  ' + s.scope + '    +    KEYKIN', 540, 100, 28, 'Type', '#2e43db', 830);
    c.letterSpacing = '-4px';
    letter(c, kin().name + ' + ' + guest.name, 540, 260, 128, 'Display', '#191926', 962);
    c.letterSpacing = '0px';
    letter(c, 'Better in pairs.', 540, 922, 69, 'Display', '#3248eb', 875);
    letter(c, 'KEYKIN   /   BY GLAUCIA LEMOS', 540, 1010, 24, 'Type', '#252636', 840);
  }
  for (const [i, k] of [kin(), guest].entries()) {
    const size = P * 0.53,
      cx = P * (i ? 0.735 : 0.265),
      cy = poster ? P * 0.532 : P * 0.332;
    c.fillStyle = i ? '#ffe0c1' : '#e1e6ff';
    c.beginPath();
    c.arc(cx, cy, P * 0.215, 0, tau);
    c.fill();
    const img = kinView(k, {
      w: Math.round(size),
      h: Math.round(size),
      t: t + (i ? 0.34 : 0),
      yaw: i ? -0.04 : 0.8,
      mode: 1,
      age: t - 0.082 * i,
    });
    c.drawImage(img, cx - size / 2, cy - size / 2, size, size);
  }
  c.save();
  c.translate(P * 0.5, P * (poster ? 0.343 : 0.132));
  c.scale(P * 0.00065, P * 0.00065);
  c.fillStyle = '#ff4d63';
  c.beginPath();
  c.moveTo(0, 44);
  c.bezierCurveTo(-85, -10, -32, -63, 0, -22);
  c.bezierCurveTo(32, -63, 85, -10, 0, 44);
  c.fill();
  c.restore();
}
// A month only gets a seat if we have recorded tokens for it.
let edition = 0;
async function openAlbum() {
  if (!graphicsReady()) return;
  const sample = landing() || isSample,
    data = landing() ? demo() : D,
    palette = landing() ? 0 : light;
  if (data.kind === 'pocket') return;
  const book = $('album'),
    cv = $('sheet'),
    c = cv.getContext('2d'),
    menu = $('monthLink'),
    job = ++edition;
  if (!c) return;
  const blue = '#3248eb',
    paper = '#fffaf0',
    ink = '#1b1a26',
    styles = ['#ffd260', '#d5cdff', '#ffba9e', '#beebde', '#c3daff', '#f9c7dc'];
  say('albumLabel', sample ? 'SAMPLE YEARBOOK' : 'YOUR YEARBOOK');
  say('sheetStatus', 'Getting everyone together…');
  menu.replaceChildren(new Option('Meet a kin…', ''));
  menu.disabled = $('saveAlbum').disabled = true;
  const annualYear = Number(data.end.slice(0, 4));
  const moves = $('yearbookMoves');
  moves.hidden = sample || !data.months.some((_, i) => unlockedMoves(annualYear, i + 1));
  moves.onclick = () => {
    book.close();
    openCollection(annualYear, section + 1);
  };
  openDialog(book);
  const circle = (x: number, y: number, r: number, color: string) => {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, tau);
    c.fill();
  };
  const star = (x: number, y: number, r: number, col: string) => {
    c.save();
    c.translate(x, y);
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(0, -r);
    for (let i = 0; i < 4; i++) {
      c.quadraticCurveTo(0, 0, r, 0);
      c.rotate(Math.PI / 2);
    }
    c.fill();
    c.restore();
  };
  const paint = (
    text: string,
    x: number,
    y: number,
    size: number,
    color: string,
    display = false,
    align: CanvasTextAlign = 'center',
    maxWidth = 820,
  ) => {
    c.letterSpacing = display ? '-2px' : '1px';
    letter(c, text, x, y, size, display ? 'Display' : 'Type', color, maxWidth, align);
    c.letterSpacing = '0px';
  };
  const go = (i: number) => {
    if (menu.disabled || landing() || i > 11 || i < -1 || (i !== -1 && !data.months[i]?.total)) return;
    book.close();
    choose(i);
    window.scrollTo({ top: 0, behavior: 'instant' });
    perform(1);
  };
  menu.onchange = () => {
    if (menu.value !== '') go(Number(menu.value));
  };
  cv.onclick = (e) => {
    const r = cv.getBoundingClientRect(),
      x = ((e.clientX - r.left) / r.width) * 1080,
      y = ((e.clientY - r.top) / r.height) * 1350;
    if (y < 228) go(-1);
    else if (y < 1284) go(3 * Math.floor((y - 228) / 264) + Math.min(2, Math.floor(x / 360)));
  };
  c.fillStyle = paper;
  c.fillRect(0, 0, 1080, 1350);
  c.fillStyle = blue;
  c.fillRect(0, 0, 1080, 228);
  paint('KEYKIN   /   CODEX YEARBOOK' + (sample ? '   /   SAMPLE' : ''), 48, 64, 24, paper, false, 'left');
  paint('Class of ' + data.end.slice(0, 4) + '.', 43, 180, 112, paper, true, 'left', 714);
  const annual = traits(snapshot(data, -1, true, null), palette);
  circle(895, 125, 112, '#ffbf1b');
  star(782, 57, 23, paper);
  star(1022, 134, 34, paper);
  paint('BY GLAUCIA LEMOS', 50, 1320, 23, ink, false, 'left');
  paint('ANNUAL KIN   /   ' + annual.name.toUpperCase(), 1026, 1320, 23, blue, false, 'right');
  cv.style.cursor = landing() ? 'default' : 'pointer';
  menu.add(new Option('Year · ' + annual.name, '-1'));
  menu.hidden = landing();
  try {
    for (let i = -1; i < 12; i++) {
      await new Promise<number>((resolve) => requestAnimationFrame(resolve));
      if (job !== edition || !book.open) return;
      if (i === -1) {
        c.save();
        c.beginPath();
        c.rect(0, 0, 1080, 228);
        c.clip();
        c.drawImage(
          kinView(annual, { w: 336, h: 336, t: 1.45, yaw: 0.055, mode: 1, age: 0.74 }),
          737,
          2,
          312,
          312,
        );
        c.restore();
        continue;
      }
      const x = 213 + 327 * (i % 3),
        y = 348 + 264 * Math.floor(i / 3);
      if (!data.months[i]?.total) {
        c.save();
        c.strokeStyle = '#ddd8cb';
        c.lineWidth = 2;
        c.setLineDash([6, 7]);
        c.beginPath();
        c.arc(x, y, 88, 0, tau);
        c.stroke();
        c.restore();
        star(x, y, 29, '#e3dfd4');
        paint(short(i).toUpperCase(), x, y + 129, 23, '#6b6a72');
        continue;
      }
      const k = traits(snapshot(data, i, true, null), palette),
        mode = [0, 3, 1, 2, 0, 3][i % 6];
      menu.add(new Option(short(i) + ' · ' + k.name, '' + i));
      circle(x, y, 95, styles[(i + Math.floor(i / 3)) % styles.length]);
      const yaw = [0.62, 0.21, -0.025][i % 3],
        age = mode === 1 ? 0.76 : mode === 2 ? 1.234 : 1.94;
      const image = kinView(k, { w: 310, h: 310, t: 0.833 + i * 0.78, yaw, mode, age });
      c.drawImage(image, x - 115, y - 113, 230, 230);
      paint(short(i).toUpperCase(), x - 13, y + 130, 22, blue, false, 'right');
      paint(k.name, x + 3, y + 131, 35, ink, true, 'left');
    }
    say(
      'sheetStatus',
      landing()
        ? 'Fictional activity. Choose your sessions folder to collect yours.'
        : 'Select a character to visit that month. Empty slots have no recorded tokens.',
    );
    menu.disabled = $('saveAlbum').disabled = false;
  } catch {
    say('sheetStatus', 'The yearbook needs WebGL 2. Try a recent version of Chrome or Edge.');
  }
}
