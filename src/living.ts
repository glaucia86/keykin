// All transient actions share a presentation clock. The privacy latch is event
// driven and never waits for this clock (even if a tab is suspended).
type Spot = { x: number; y: number };
let petSide = 0.5;
let stillReply = '';
let replyTimeout = 0;
let scene = { act: '', start: 0, span: 0, variant: 0 };
let roomHour = new Date().getHours(),
  balance = 0,
  focused = false;
let arrival = true,
  roamAgain = 0;
let carried: Spot | null = null,
  fallFrom: Spot | null = null;
let glassNear = 0,
  glassTouch: Spot | undefined,
  lockedAt = -Infinity,
  closedBefore = 0,
  holdStart = 0;
let glassCue = '',
  lastGag = '',
  lastKnock: Spot | undefined;
const caps: HTMLElement[] = [];
const stageShell = () => (landing() ? $('stage') : $('workbench'));
function startAct(act: string, span = 3, variant = 0) {
  if (reduceMotion.matches || frozen || noGpu) return;
  scene = { act, start: artTime, span, variant };
  changed = true;
}
function resetTrip() {
  $('wandering').hidden = $('toyNote').hidden = true;
  $('figure3d').style.opacity = '';
  for (const dot of document.querySelectorAll<HTMLElement>('#stolenDot,#hero .period'))
    dot.style.visibility = '';
  for (const key of caps) key.style.transform = '';
}
function endAct() {
  stillReply = '';
  clearTimeout(replyTimeout);
  petSide = 0.5;
  scene.act = '';
  resetTrip();
  changed = true;
}
function switchPerformer() {
  endAct();
  cancelReply();
  heldStill();
  visitLater();
  if (airLocked) {
    closedBefore = max(0, countKin('glass') - 1);
    lockedAt = artTime - 1.85;
  }
}
function visitLater() {
  roamAgain = performance.now() + 22000 + Math.random() * 23000;
}
function welcomeKin() {
  if (ownedEdition()) activateStage();
  const seen = rememberKin('encounter') - 1;
  if (roomHour < 5) rememberKin('night');
  if (!arrival || !landing() || location.hash || document.querySelector('dialog[open]')) return;
  if (!seen) startAct('hello');
  else {
    const h = roomHour;
    const act =
      h < 5
        ? seen % 2
          ? 'sleep'
          : 'coffee'
        : h < 8
          ? 'wake'
          : h < 12
            ? 'coffee'
            : h < 14
              ? 'eat'
              : h < 18
                ? 'type'
                : h < 22
                  ? 'relax'
                  : 'sleepy';
    startAct(act, act === 'coffee' ? 5 : 3.6, seen % 3);
    if (act === 'relax' && seen % 2 && !frozen) {
      command = 3;
      since = artTime;
    }
  }
}
function exploreKin() {
  if (
    focused ||
    frozen ||
    inspecting() ||
    airLocked ||
    drag ||
    document.hidden ||
    document.querySelector('dialog[open]')
  )
    return;
  const act = ['steal', 'hide', 'sort', 'rage', 'terminal', 'slip'][personality(kin())];
  startAct(act, 4.6);
  visitLater();
  refreshStage();
}
const pranks = ['steal', 'hide', 'sort', 'rage', 'terminal', 'slip', 'pant'];
function isRoaming() {
  return pranks.includes(scene.act);
}
function sayToy(label: string, x: number, y: number, terminal = false) {
  const note = $('toyNote');
  note.textContent = label;
  note.hidden = false;
  note.classList.toggle('terminal', terminal);
  note.style.transform =
    'translate(' +
    max(5, min(innerWidth - note.offsetWidth - 5, x - note.offsetWidth / 2)) +
    'px,' +
    max(4, min(innerHeight - note.offsetHeight - 4, y)) +
    'px)';
}
function fly(out: HTMLCanvasElement, box: DOMRect, act: string, a: number) {
  const flight = $('wandering'),
    dot = landing()
      ? document.getElementById('stolenDot')
      : document.querySelector<HTMLElement>('#hero .period');
  const greeting = act === 'hello' && a < 1.96;
  const trip = isRoaming();
  const flip = act === 'invert' || (act === 'recover' && a < 0.43);
  const lift = act === 'lift' || (act === 'land' && a < 0.36);
  if (!greeting && !trip && !flip && !lift) {
    if (!flight.hidden) resetTrip();
    return;
  }
  let cx = box.left + box.width / 2,
    cy = box.top + box.height / 2,
    width = box.width;
  let x = cx,
    y = cy,
    w = width;
  let clip = '',
    roll = 0;
  const letter = landing() ? $('peekLetter') : $('first');
  const rect = letter.getBoundingClientRect();
  const leap = (amount: number, dx: number, dy: number, size: number, high: number) => {
    x += (dx - cx) * amount;
    y += (dy - cy) * amount - high * sin(Math.PI * amount);
    w += (size - width) * amount;
  };
  if (greeting) {
    const peek = smooth(a / 0.37) - smooth((a - 0.52) / 0.26) + smooth((a - 0.9) / 0.26);
    const progress = 1 - smooth((a - 1.19) / 0.77);
    const font = parseFloat(getComputedStyle(letter).fontSize);
    const seat = rect.right - font * 0.17;
    leap(
      progress,
      seat + font * (peek * 0.85 - 0.32),
      rect.top + font * 0.56,
      font * 1.4,
      min(76, rect.top * 0.43),
    );
    if (progress > 0.91) clip = 'inset(0 0 0 ' + max(0, seat - (x - w / 2)) + 'px)';
  } else if (flip) {
    const reach =
      act === 'recover' ? 1 - smooth(a / 0.39) : smooth((a - (scene.variant ? 0.25 : 0.08)) / 0.44);
    const size = min(360, innerWidth * 0.8, innerHeight * 0.64);
    leap(reach, innerWidth / 2, size * 0.465, size, 0);
  } else if (lift) {
    const pos = carried ?? fallFrom ?? { x: 0, y: -min(100, box.height * 0.2) };
    const amount = act === 'lift' ? 1 : 1 - clamp01(a / 0.36) ** 2;
    x += pos.x * amount;
    y += pos.y * amount;
  } else {
    const visible = box.bottom > 0 && box.top < innerHeight;
    const target =
      act === 'hide'
        ? document.querySelector(landing() ? '.locker' : '#stats')
        : act === 'terminal'
          ? document.querySelector(landing() ? '.mast' : 'header.wrap')
          : letter;
    const edge = target?.getBoundingClientRect() ?? rect;
    const inFrame = edge.bottom > 0 && edge.top < innerHeight;
    const size = min(180, innerWidth * 0.34, innerHeight * 0.27);
    const progress = smooth(a / 0.64) * (1 - smooth((a - 3.8) / 0.8));
    let aimX = inFrame ? min(innerWidth - size * 0.56, edge.right) : innerWidth - size * 0.37;
    let aimY = inFrame ? max(size * 0.51, edge.top - size * 0.3) : innerHeight - size * 0.64;
    if (act === 'hide') {
      aimX = inFrame ? max(size * 0.54, edge.left + size * 0.54) : size * 0.27;
      aimY = inFrame ? edge.top - size * 0.17 : innerHeight * 0.44;
      if (progress > 0.93 && inFrame) clip = 'inset(0 0 33% 0)';
    }
    if (act === 'sort') {
      aimX = innerWidth * 0.53;
      aimY = innerHeight * 0.31;
    }
    if (act === 'steal' && dot && inFrame) {
      const d = dot.getBoundingClientRect();
      aimX = d.left + size * 0.23 + size * 0.75 * sin(Math.PI * smooth((a - 1) / 2.72));
      aimY = d.top + d.height * 0.71 - size * 0.24 * sin(Math.PI * smooth((a - 1) / 2.72));
    }
    if (act === 'slip') {
      aimX -= size * 0.8;
      aimY += size * 0.86 * smooth((a - 1.24) / 0.51);
      roll = 0.42 * sin(Math.PI * clamp01((a - 1.24) / 0.68));
    }
    if (act === 'terminal' || act === 'rage' || act === 'pant') {
      const controls = (landing() ? $('deck') : $('artControls')).getBoundingClientRect();
      const above = controls.top - size * 0.67;
      const clear = above > size * 0.87 && controls.top < innerHeight + size;
      aimX = innerWidth - size * 0.54;
      aimY = clear ? above : innerHeight * 0.47;
      if (visible && innerWidth < 650) {
        aimX = box.left + box.width * 0.72;
        aimY = box.top + box.height * 0.52;
      }
    }
    if (!visible) {
      cx = x = innerWidth + size;
      cy = y = aimY;
      width = w = size;
    }
    leap(progress, aimX, aimY, size, min(110, max(24, aimY * 0.57)));
    x = max(w * 0.23, min(innerWidth - w * 0.23, x));
    if (a > 0.85 && a < 3.8) {
      if (act === 'terminal')
        sayToy(
          '$ ' + 'sudo nap --now'.slice(0, Math.floor((a - 0.85) * 7)) + '▌',
          x - size * 0.45,
          y - size * 0.64,
          true,
        );
      if (act === 'rage' || act === 'pant')
        sayToy(act === 'rage' ? '429 Too Many Requests' : 'Phew…', x - size * 0.4, y - size * 0.57);
    }
  }
  if (flight.width !== out.width) flight.width = flight.height = out.width;
  const c = canvasContext(flight);
  c.globalCompositeOperation = 'copy';
  c.drawImage(out, 0, 0);
  c.globalCompositeOperation = 'source-over';
  if (trip) {
    c.save();
    c.scale(out.width / 100, out.width / 100);
    if (act === 'steal' && dot && a > 1 && a < 3.72) {
      dot.style.visibility = 'hidden';
      c.fillStyle = '#3248eb';
      c.beginPath();
      c.arc(24, 53, 6.7, 0, tau);
      c.fill();
    } else if (dot) dot.style.visibility = '';
    if (act === 'sort') {
      for (let i = 0; i < 3; i++) {
        const u = smooth((a - 0.44 * i - 0.57) / 0.68);
        c.save();
        c.translate(
          21 + i * 27 + (1 - u) * (i === 0 ? 29 : i === 1 ? -24 : -9),
          83 + (1 - u) * [-13, 7, -18][i] - 14 * sin(u * Math.PI),
        );
        c.rotate((1 - u) * (i * 0.9 - 0.6));
        for (let j = 1; j >= 0; j--) {
          c.fillStyle = j ? '#51546a' : ['#ffc638', '#fffef8', '#78ebc8'][i];
          c.beginPath();
          c.roundRect(-11, -10 + j * 4, 22, 21, 4);
          c.fill();
        }
        c.fillStyle = '#151931';
        c.font = 'bold 11px Type';
        c.fillText('ABC'[i], -3, 4);
        c.restore();
      }
    }
    if (act === 'slip' && a > 1.4 && a < 3.74) {
      const u = clamp01((a - 1.4) / 1.72);
      c.translate(82 + 10 * u, 22 + 62 * u - 14 * abs(sin(7 * u)));
      c.rotate(a * 10);
      c.strokeStyle = '#343953';
      c.lineWidth = 1.35;
      c.fillStyle = '#9097bc';
      c.fillRect(-2, 0, 4, 10);
      c.strokeRect(-2, 0, 4, 10);
      c.fillStyle = '#ffcc37';
      c.fillRect(-6, -4, 12, 6);
      c.strokeRect(-6, -4, 12, 6);
      c.fillStyle = '#343953';
      c.fillRect(-1, -4, 2, 3);
    }
    c.restore();
  }
  flight.classList.toggle('peeking', greeting);
  flight.classList.toggle('hanging', flip);
  flight.style.clipPath = clip;
  flight.style.width = w + 'px';
  flight.style.transform =
    'translate3d(' + (x - w * 0.5) + 'px,' + (y - w * 0.5) + 'px,0) rotate(' + roll + 'rad)';
  flight.hidden = false;
  bg.canvas.style.opacity = '0';
}
function glassChanged() {
  cancelReply();
  endAct();
  glassNear = 0;
  stopPerformance();
  heldStill();
  if (airLocked) {
    closedBefore = max(0, rememberKin('glass') - 1);
    lockedAt = artTime;
    glassCue = '';
    holdStart = domePosition;
    tactileSynth.chirp(kin());
  } else {
    startAct('release', 2.48, closedBefore);
    tactileSynth.silence('reply', 'control', 'voice');
    tactileSynth.chirp(kin(), 'hello');
  }
  changed = true;
}
function glassMotion() {
  const a = artTime - lockedAt;
  if (!airLocked || scanning || frozen || reduceMotion.matches || closedBefore < 2 || a >= 1.85) return;
  // The rim and both wrists use this exact, already-eased height.
  return holdStart + (0.665 - holdStart) * smooth(a / 0.48) + 0.335 * smooth((a - 1.47) / 0.38);
}
let echoes: { time: number; point: Spot }[] = [];
let pendingReply = 0;
const responseTimers = new Set<number>();
function cancelReply() {
  clearTimeout(pendingReply);
  responseTimers.forEach((id) => clearTimeout(id));
  responseTimers.clear();
  echoes = [];
  lastKnock = glassTouch = undefined;
}
function knock(point: Spot) {
  if (!airLocked) return;
  const time = performance.now();
  rememberKin('knock');
  labSound('outside', 2 * point.x - 1);
  impact('tap', 0, point.x, point.y);
  vibrateKin();
  echoes.push({ time, point: { ...point } });
  clearTimeout(pendingReply);
  function answer() {
    const taps = echoes;
    echoes = [];
    for (const tap of taps) {
      const echo = () => {
        if (!airLocked || document.hidden || scanning || document.querySelector('dialog[open]')) return;
        lastKnock = tap.point;
        startAct('knock', 0.43);
        labSound('inside', tap.point.x * 2 - 1);
        impact('tap', 0, tap.point.x, tap.point.y);
        bg.canvas.dispatchEvent(new CustomEvent('kin:echo', { detail: tap.point }));
      };
      if (tap === taps[0]) echo();
      else {
        const timer = window.setTimeout(() => {
          responseTimers.delete(timer);
          echo();
        }, tap.time - taps[0].time);
        responseTimers.add(timer);
      }
    }
  }
  pendingReply = window.setTimeout(answer, echoes.length >= 3 ? 282 : 720);
}
function liveFrame(k: Kin): KinViewOptions {
  const a = artTime - scene.start;
  if (scene.act && a >= scene.span) endAct();
  let act = scene.act,
    actAge = a,
    variant = scene.variant;
  if (act === 'coffee' && a > 2.6 && roomHour >= 8) {
    act = 'type';
    actAge -= 2.6;
  }
  if (airLocked && !scanning) {
    const elapsed = artTime - lockedAt,
      loop = (elapsed - 1.85) % 10;
    let sound = '';
    const resistant = closedBefore >= 2;
    const lockTime = resistant ? 1.85 : 0.58;
    if (elapsed >= lockTime && elapsed < lockTime + 0.36) sound = 'lock';
    else if (resistant && elapsed >= 0.48 && elapsed < 1.6) sound = 'hold';
    else if (loop >= 4 && loop < 6) sound = 'escape';
    else if (loop >= 1 && loop < 1.4) sound = 'inside';
    if (sound !== glassCue && !frozen) {
      if (sound) labSound(sound);
      glassCue = sound;
    }
    if (glassTouch) {
      act = 'trace';
      actAge = 0;
    } else if (act !== 'knock' && !command) {
      act = 'glass';
      variant = closedBefore;
      actAge = elapsed;
    }
  }
  if (command === 2 && countKin('spin') >= 3 && artTime - since < 0.44) {
    act = 'brace';
    actAge = artTime - since;
  }
  if (inspecting() && act !== 'glass') act = '';
  const info = stageShell();
  if (info.dataset.act !== act) info.dataset.act = act;
  return {
    act,
    actAge,
    variant,
    handoffSwing: act === 'recover' ? handoffSwing : undefined,
    actWeight: ['hello', 'reunion', 'pet', 'tickle', 'dizzy', 'recover'].includes(act)
      ? smooth(a / 0.16) * smooth((scene.span - a) / 0.38)
      : undefined,
    touch: act === 'pet' ? { x: petSide, y: 0 } : (glassTouch ?? lastKnock),
    calm: frozen && !command,
    balance,
    near: glassNear,
    hour: landing() ? roomHour : undefined,
    bpm: ownedEdition()?.bpm ?? Math.round(120 * k.tempo),
  };
}
function dressBench(opt: KinViewOptions, t: number, age: number, box: DOMRect) {
  const rack = stageShell().querySelector<HTMLElement>('.station')!;
  const act = opt.act ?? '',
    a = opt.actAge ?? 0;
  const phase = inspecting()
    ? 'scan'
    : !landing()
      ? benchLamp.on
        ? 'dawn'
        : 'day'
      : roomHour < 5
        ? 'dawn'
        : roomHour < 12
          ? 'morning'
          : roomHour < 18
            ? 'day'
            : roomHour < 20
              ? 'gold'
              : 'evening';
  if (rack.dataset.phase !== phase) rack.dataset.phase = phase;
  if (rack.dataset.locked !== String(airLocked)) rack.dataset.locked = String(airLocked);
  const coffee = String(roomHour < 5 && countKin('night') > 1);
  if (rack.dataset.coffee !== coffee) rack.dataset.coffee = coffee;
  rack.classList.toggle('maintenance', !landing() && explodedView.on);
  const beat =
    command === 3 && age < 3 && !reduceMotion.matches ? sin((age * tau * (opt.bpm ?? 120)) / 60) : 0;
  if (beat) rack.style.setProperty('--led', 'hsl(' + (210 + 130 * beat) + ' 100% 65%)');
  else rack.style.removeProperty('--led');
  for (const [i, cap] of caps.entries()) {
    const spin = command === 2 && !reduceMotion.matches ? sin(Math.PI * clamp01(age / 1.62)) : 0;
    let dx = spin * (i === 1 ? 31 : -26),
      dy = sin(t * 1.64 + i * 2) * 5 - abs(beat) * (18 + i * 5) - spin * 26;
    let angle = beat * 13 + spin * (i === 1 ? 34 : -42);
    if (act === 'sort') {
      const amount = smooth((a - i * 0.38) / 0.65) * (1 - smooth((a - 3.44) / 0.8));
      dx += amount * (1 - i) * 9;
      dy -= amount * 15;
      angle = -14 * amount;
    }
    if (act === 'reunion' && i === 0) {
      dy += box.width * 0.5 * smooth(a / 0.57) * (1 - smooth((a - 1.9) / 0.85));
      angle += 360 * smooth(a / 3.2);
    }

    cap.style.transform = 'translate(' + dx + 'px,' + dy + 'px) rotate(' + angle + 'deg)';
  }
  $('toyNote').hidden = true;
  if (stillReply) sayToy(stillReply, box.left + box.width * 0.5, box.top + box.height * 0.08);
  if (act === 'glass' && a > 1.85 && (a - 1.85) % 10 > 7.5)
    sayToy('sudo unlock', box.left + box.width * 0.5, box.top + box.height * 0.62, true);
  if (act === 'sleep' || act === 'sleepy')
    sayToy('z Z z', box.left + box.width * 0.82, box.top + box.height * 0.18);
  if (act === 'release' && opt.variant === 3 && a > 1)
    sayToy('Still coding?!', box.left + box.width * 0.68, box.top + box.height * 0.12);
}
function drawProps(c: CanvasRenderingContext2D, opt: KinViewOptions) {
  const a = opt.actAge ?? 0,
    act = opt.act;
  if (act !== 'coffee' && act !== 'eat' && act !== 'type' && act !== 'terminal' && act !== 'sort') return;
  c.save();
  c.scale(c.canvas.width / 500, c.canvas.width / 500);
  const key = (x: number, y: number, w: number, h: number, col: string, r = 7) => {
    c.fillStyle = col;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  };
  c.shadowColor = '#13132a44';
  c.shadowBlur = 5;
  c.shadowOffsetY = 6;
  if (act === 'coffee' || act === 'eat') {
    c.translate(320, 303 - 33 * sin(4 * a));
    if (act === 'coffee') {
      c.strokeStyle = 'white';
      c.lineWidth = 7;
      c.beginPath();
      c.arc(29, 0, 16, 0, tau);
      c.stroke();
      key(-26, -30, 59, 59, '#fff8ed', 13);
      c.fillStyle = '#652e18';
      c.beginPath();
      c.ellipse(4, -24, 23, 7, 0, 0, tau);
      c.fill();
      c.font = 'bold 22px Type';
      c.fillStyle = '#3248eb';
      c.fillText('>_', -10, 10);
    } else {
      for (const [i, col] of ['#ffbd46', '#5ebd67', '#963822', '#ffc855'].entries())
        key(-40, -25 + 13 * i, 80, 19, col, 11);
    }
  } else {
    c.translate(250, 342);
    c.rotate(-0.07);
    key(-111, -30, 222, 74, '#545777');
    key(-111, -35, 222, 67, '#d7d9de');
    for (let i = 0; i < 24; i++)
      key(
        -103 + 26 * (i % 8),
        -28 + Math.floor(i / 8) * 19,
        23,
        16,
        i === Math.floor(a * 14) % 24 ? '#ffbf00' : '#fffdf7',
        4,
      );
  }
  c.restore();
}

function setupLiving() {
  const { signal } = pageLife;
  for (const rack of document.querySelectorAll('.station')) {
    rack.innerHTML =
      '<div class="sky"></div><div class="plinth"></div><span class="panelLight"></span><div class="bulb"></div><div class="cup"><i></i><b>&gt;_</b></div><div class="cup second"><i></i><b>{}</b></div>';
  }
  caps.push(...document.querySelectorAll<HTMLElement>('#stage .ornaments img'));
  setupPocketPlay();
  setupOffline();
  document.body.classList.toggle('stillWorld', frozen);
  const interrupt = () => {
    arrival = false;
    if (stillReply) endAct();
    if (scene.act && !['invert', 'recover', 'lift', 'land', 'knock'].includes(scene.act)) endAct();
    visitLater();
  };
  for (const type of ['pointerdown', 'keydown'] as const)
    document.addEventListener(type, interrupt, { capture: true, signal });
  // A locked dome attracts the face on approach, without displacing hit targets.
  const toy = $('figure3d');
  toy.addEventListener(
    'pointermove',
    (e) => {
      if (airLocked && !frozen && !inspecting() && e.pointerType === 'mouse') {
        const r = canvasSpot(e);
        const near = 1 - clamp01(Math.hypot(0.5 - r.x, 0.44 - r.y) * 1.82);
        glassNear = near;
      }
    },
    { signal },
  );
  toy.addEventListener(
    'pointerleave',
    () => {
      glassNear = 0;
    },
    { signal },
  );
  const mixer = $('mainAudio');
  const sound = document.querySelector<HTMLButtonElement>('.soundKey')!;
  mixer.onchange = () => sound.click();
  for (const key of document.querySelectorAll('.soundKey'))
    key.addEventListener(
      'click',
      () => {
        mixer.checked = key.getAttribute('aria-pressed') === 'true';
        if (mixer.checked) labSound('ambient');
      },
      { signal },
    );
  $('soundVoice').onchange = () => {
    if (!(mix.voice = $('soundVoice').checked)) tactileSynth.silence('voice');
  };
  $('soundTune').onchange = () => {
    if (!(mix.music = $('soundTune').checked)) tactileSynth.silence('ambient', 'music');
  };
  $('soundFx').onchange = () => {
    if (!(mix.fx = $('soundFx').checked))
      tactileSynth.silence('control', 'key', 'dome', 'reply', 'scan', 'rush');
  };
  $('focusMode').onchange = () => {
    focused = $('focusMode').checked;
    endAct();
    visitLater();
  };
  document.addEventListener(
    'click',
    (e) => {
      if (!(e.target instanceof Element)) return;
      const button = e.target.closest('button');
      if (!button) return;
      if (button.id === 'explode') labSound(explodedView.on ? 'explode' : 'assemble');
      else if (button.matches('#night,#daylight')) labSound('light');
      else if (button.matches('#movie,#photo,#saveAlbum,#duetSave,#holoSave')) labSound('record');
      else if (button.matches('#useReport,#addKin,#loadKin,#done')) labSound('confirm');
      else if (button.matches('[data-open],[data-memory],#make,#create,#settings,#save')) labSound('select');
      else if (button.matches('.close')) labSound('cancel');
      if (!button.closest('#cinemaLab') && document.querySelector('dialog[open]'))
        tactileSynth.silence('ambient', 'music', 'voice');
    },
    { signal },
  );
  window.addEventListener(
    'kin:memory',
    (e) => {
      const key = (e as CustomEvent<string>).detail;
      const notes: Record<string, string> = {
        week: 'One week together!',
        month: '30 days together!',
        century: '100 high fives!',
        birthday: 'Happy build day!',
        reunion: 'Welcome back!',
      };
      announce(notes[key] ?? '');
      if (key === 'reunion' && arrival && !airLocked && !drag && !document.querySelector('dialog[open]')) {
        stopPerformance();
        startAct('reunion', 3.2);
        labSound('reunion');
      }
      if (!frozen && inView && key !== 'reunion') impact('boop');
    },
    { signal },
  );
  visitLater();
  let lastY = scrollY,
    lastScroll = 0;
  window.addEventListener(
    'scroll',
    () => {
      const now = performance.now();
      if (
        !focused &&
        !frozen &&
        !airLocked &&
        !inspecting() &&
        !document.querySelector('dialog[open]') &&
        !drag &&
        !inverted &&
        !isRoaming() &&
        now - lastScroll < 150 &&
        abs(scrollY - lastY) > max(25, (now - lastScroll) * 1.9)
      ) {
        startAct(personality(kin()) === 3 ? 'rage' : 'pant', 4.6);
        refreshStage();
        visitLater();
      }
      lastY = scrollY;
      lastScroll = now;
    },
    { passive: true, signal },
  );
  const occasional = window.setInterval(() => {
    if (document.hidden || document.querySelector('dialog[open]') || noGpu) return;
    if (roomHour !== new Date().getHours()) {
      roomHour = new Date().getHours();
      changed = true;
    }
    if (frozen || focused || airLocked || inspecting() || command || drag || scene.act || explodedView.on)
      return;
    if (performance.now() > roamAgain && performance.now() - lastActivity > 5000) {
      if (inView && countKin('dance') >= 3 && lastGag !== 'dance') {
        lastGag = 'dance';
        perform(3, false);
        visitLater();
      } else {
        exploreKin();
        lastGag = scene.act;
      }
    }
  }, 1200);
  const musicTimer = window.setInterval(() => {
    if (inView && !document.hidden && !frozen && !command && !airLocked) labSound('ambient');
  }, 7400);
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) {
        cancelReply();
        tactileSynth.silence('ambient', 'music', 'voice', 'control', 'scan', 'reply', 'dome', 'key', 'rush');
        resetTrip();
      } else visitLater();
    },
    { signal },
  );
  signal.addEventListener(
    'abort',
    () => {
      cancelReply();
      clearInterval(occasional);
      clearInterval(musicTimer);
      tactileSynth.release();
    },
    { once: true },
  );
}
