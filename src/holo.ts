// Draw once per card. The preview moves four flat prints in perspective, so
// tilting never spins up the WebGL renderer or a second animation loop.
const holo = (() => {
  const width = 1080,
    height = 1512;
  const plates = [
    ['holoGrid', 0, 0, width, height],
    ['holoActor', 40, 240, 1000, 1000],
    ['holoBadge', 734, 89, 280, 284],
    ['holoCode', 76, 1195, 928, 200],
  ] as const;
  const ink = '#121942',
    paper = '#fffdf4';
  function layer(index: number) {
    const [id, x, y, w, h] = plates[index],
      cv = $(id);
    cv.width = w;
    cv.height = h;
    cv.style.width = (100 * w) / width + '%';
    cv.style.left = (100 * x) / width + '%';
    cv.style.top = (100 * y) / height + '%';
    return canvasContext(cv);
  }
  function box(
    c: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    color: string | CanvasGradient,
  ) {
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  }
  function spectrum(g: CanvasGradient, colors: string[]) {
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
    return g;
  }
  function glint(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
    c.save();
    c.translate(x, y);
    c.beginPath();
    c.moveTo(0, -r);
    for (let i = 0; i < 4; i++) {
      c.quadraticCurveTo(0.08 * r, -0.08 * r, r, 0);
      c.rotate(Math.PI / 2);
    }
    c.fillStyle = paper;
    c.fill();
    c.restore();
  }
  function drawBase(k: Kin) {
    const c = layer(0);
    const foil = spectrum(c.createLinearGradient(0, 0, width, 850), [
      '#c7e8ff',
      '#fcf4da',
      '#cb9eff',
      '#aafeff',
      '#fcffd5',
      '#ffc1e7',
      '#c8dfff',
      '#a8ffde',
      '#fff5be',
      '#d397ff',
    ]);
    box(c, 0, 0, width, height, 76, foil);
    box(c, 18, 18, 1044, 1476, 61, ink);
    box(c, 24, 24, 1032, 1464, 56, foil);
    box(
      c,
      30,
      30,
      1020,
      1452,
      51,
      spectrum(c.createLinearGradient(120, 0, 840, 1460), [
        '#101439',
        '#202f8a',
        '#4456b7',
        '#192664',
        '#0c1037',
      ]),
    );
    c.clip();
    const light = c.createRadialGradient(520, 712, 80, 510, 700, 620);
    light.addColorStop(0, swatch[k.tone]);
    light.addColorStop(0.62, '#9498ff');
    light.addColorStop(1, '#427bff00');
    c.fillStyle = light;
    c.fillRect(0, 0, width, height);
    for (let i = 0; i < 30; i++) {
      c.fillStyle = '#d7fffe28';
      c.fillRect(i * 54, 0, 2, height);
      c.fillRect(0, i * 54, width, 2);
    }
    c.lineWidth = 3;
    c.strokeStyle = foil;
    for (const [radius, scale, angle] of [
      [402, 1, 0],
      [420, 1, 0],
      [562, 0.44, -0.56],
    ]) {
      c.beginPath();
      c.ellipse(540, 748, radius, radius * scale, angle, 0, tau);
      if (radius === 402) {
        c.globalAlpha = 0.37;
        c.fillStyle = foil;
        c.fill();
      }
      c.globalAlpha = 0.75;
      c.stroke();
    }
    c.globalAlpha = 1;
    const rng = random(k.nameId + k.tone * 64);
    for (let i = 0; i < 240; i++) box(c, 64 + rng() * 955, 63 + rng() * 1384, 4, 4, 2, '#fffbe499');
    for (const [x, y, r] of [
      [134, 490, 65],
      [184, 417, 20],
      [958, 901, 49],
      [905, 975, 23],
      [161, 1061, 23],
      [883, 528, 29],
    ])
      glint(c, x, y, r);
    glint(c, 121, 119, 43);
    letter(c, 'keykin', 176, 143, 71, 'Display', paper, 220, 'left');
    letter(c, 'HOLO  /  ' + s.start.slice(0,4), 445, 132, 31, 'Type', '#b9f8ff', 277, 'left');
    c.letterSpacing = '-6px';
    letter(c, k.name, 84, 336, 201, 'Display', paper, 635, 'left');
    c.letterSpacing = '0px';
    letter(c, 'BY GLAUCIA LEMOS', 94, 1450, 27, 'Type', paper, 450, 'left');
    letter(c, hues[k.tone].toUpperCase(), 988, 1450, 27, 'Type', paper, 360, 'right');
    // Fine diffraction bands are baked into the PNG even without motion.
    c.globalCompositeOperation = 'screen';
    c.globalAlpha = 0.12;
    c.fillStyle = foil;
    for (let i = -height; i < width; i += 22) {
      c.beginPath();
      c.moveTo(i, height);
      c.lineTo(i + height * 0.55, 0);
      c.lineTo(i + height * 0.55 + 4, 0);
      c.lineTo(i + 4, height);
      c.fill();
    }
  }
  function drawCard() {
    const k = kin(),
      code = kinCode(k),
      peak = s.showNumbers && s.peak >= 0 ? short(s.peak).toUpperCase() : '';
    drawBase(k);
    const actor = layer(1);
    actor.drawImage(kinView(k, { w: 1000, h: 1000, t: 2.12, yaw: 0.02 }), 0, 0);
    const badge = layer(2);
    badge.translate(140, 142);
    badge.rotate(0.13);
    box(badge, -116, -112, 232, 231, 52, '#101336');
    box(badge, -109, -104, 218, 214, 46, swatch[k.tone]);
    box(badge, -107, -104, 214, 200, 44, '#ffffff55');
    box(badge, -99, -100, 198, 184, 40, paper);
    box(
      badge,
      -91,
      -93,
      182,
      170,
      34,
      spectrum(badge.createLinearGradient(-94, -87, 86, 84), [
        swatch[k.tone] + '66',
        paper,
        swatch[k.tone] + '77',
      ]),
    );
    letter(badge, window.kinSymbol(k.key), 0, 4, 91, 'Type', ink, 148);
    letter(badge, peak ? 'PEAK ' + peak : 'KEYCAP', 0, 49, 30, 'Type', ink, 152);
    const label = layer(3);
    box(label, 0, 8, 928, 192, 32, ink);
    box(
      label,
      0,
      0,
      928,
      192,
      32,
      spectrum(label.createLinearGradient(0, 0, 860, 190), ['#adf7ff', paper, '#e2cbff', '#abe3ff']),
    );
    letter(label, 'KIN CODE', 42, 62, 36, 'Type', ink, 365, 'left');
    letter(label, code, 36, 155, 104, 'Type', ink, 540, 'left');
    // Decorative registration bars derive only from the visible Kin Code.
    const bars = random(code.split('').reduce((seed, ch) => seed * 31 + ch.charCodeAt(0), 0));
    for (let x = 633; x < 881; x += 7 + Math.round(bars() * 5)) {
      label.fillStyle = ink;
      label.fillRect(x, 36, 3 + Math.round(bars() * 4), 118);
    }
    $('holoCard').ariaLabel =
      k.name +
      ' · ' +
      hues[k.tone] +
      ' · keycap ' +
      window.kinSymbol(k.key) +
      (peak ? ' · peak month ' + dateNames[s.peak] : '') +
      ' · Kin Code ' +
      code;
    say(
      'holoNote',
      peak
        ? 'Includes your peak month and Kin Code. No usage totals or GitHub credits.'
        : 'Includes your Kin Code. No usage totals or GitHub credits.',
    );
  }
  function print(out: HTMLCanvasElement) {
    out.width = width;
    out.height = height;
    const c = canvasContext(out);
    for (const [id, x, y] of plates) c.drawImage($(id), x, y);
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = spectrum(c.createLinearGradient(0, 0, 1040, 530), [
      '#69ffff14',
      '#ffd9ff05',
      '#fffde12a',
      '#a9eeff06',
      '#ffe9ff12',
    ]);
    c.fillRect(0, 0, width, height);
  }

  let x = 0,
    y = 0;
  function tilt(horizontal: number, vertical: number) {
    x = min(1, max(-1, horizontal));
    y = min(1, max(-1, vertical));
    const style = $('holoCard').style;
    style.setProperty('--rx', -y * 12 + 'deg');
    style.setProperty('--ry', x * 15 + 'deg');
    style.setProperty('--fx', 50 + x * 54 + '%');
    style.setProperty('--fy', 50 + y * 54 + '%');
  }

  // The sensor listener exists only during a user-initiated tilt session.
  // A session can end while the iOS permission sheet is still onscreen.
  let cardSession: AbortController | undefined;
  let sensorSession: AbortController | undefined;
  let timer = 0;
  let origin: { x: number; y: number } | undefined;
  function stopTilt() {
    sensorSession?.abort();
    sensorSession = undefined;
    clearTimeout(timer);
    origin = undefined;
    const button = $('enableTilt');
    button.disabled = false;
    button.ariaPressed = 'false';
    button.textContent = 'Enable tilt';
    tilt(0, 0);
  }
  function orient(event: DeviceOrientationEvent) {
    const { beta, gamma } = event;
    if (beta == null || gamma == null || !Number.isFinite(beta) || !Number.isFinite(gamma)) return;
    clearTimeout(timer);
    // Project gravity onto the screen to avoid jumps at the Euler angle wrap.
    const rad = Math.PI / 180;
    const a = (screen.orientation?.angle ?? window.orientation ?? 0) * rad;
    const gx = sin(gamma * rad) * cos(beta * rad),
      gy = sin(beta * rad);
    const px = gx * cos(a) + gy * sin(a),
      py = gy * cos(a) - gx * sin(a);
    origin ??= { x: px, y: py };
    tilt((px - origin.x) * 3.2, (py - origin.y) * 3.2);
  }
  function pointerHint() {
    return matchMedia('(pointer: coarse)').matches
      ? 'Swipe across the card.'
      : 'Move your pointer or use the arrow keys.';
  }
  function motionOptions() {
    stopTilt();
    const sensor = window.DeviceOrientationEvent;
    $('enableTilt').hidden =
      reduceMotion.matches || !sensor || (!navigator.maxTouchPoints && !('requestPermission' in sensor));
    $('holoCard').tabIndex = reduceMotion.matches ? -1 : 0;
    say('tiltHint', reduceMotion.matches ? 'Motion reduced' : pointerHint());
  }
  async function enable() {
    const button = $('enableTilt');
    if (button.ariaPressed === 'true') return motionOptions();
    if (sensorSession || !cardSession || document.hidden || reduceMotion.matches) return;
    sensorSession = new AbortController();
    const { signal } = sensorSession;
    button.disabled = true;
    try {
      const sensor: typeof DeviceOrientationEvent & { requestPermission?: () => Promise<PermissionState> } =
        window.DeviceOrientationEvent;
      if (sensor.requestPermission && (await sensor.requestPermission()) !== 'granted') throw Error();
      if (signal.aborted) return;
      if (document.hidden || !$('export').open || $('holoPreview').hidden || reduceMotion.matches)
        return stopTilt();
      button.disabled = false;
      button.ariaPressed = 'true';
      button.textContent = 'Disable tilt';
      say('tiltHint', 'Tilt your device.');
      window.addEventListener('deviceorientation', orient, { signal, passive: true });
      timer = window.setTimeout(() => {
        stopTilt();
        say('tiltHint', 'No motion signal. ' + pointerHint());
      }, 3200);
    } catch {
      if (signal.aborted) return;
      stopTilt();
      say('tiltHint', 'Tilt unavailable. ' + pointerHint());
    }
  }
  let posterCaption = '';
  function select(card: boolean) {
    if (rendering) return;
    if (card && $('holoGrid').width === 1) {
      try {
        drawCard();
      } catch {
        release();
        say('result', 'Card unavailable. Try saving the poster.');
        return;
      }
    }
    $('showHolo').ariaPressed = String(card);
    $('showPoster').ariaPressed = String(!card);
    $('mini').hidden = $('exportNote').hidden = card;
    $('holoPreview').hidden = $('holoNote').hidden = !card;
    $('export').classList.toggle('holoMode', card);
    say('shareLabel', card ? 'Share card' : 'Share poster');
    say(
      'caption',
      card
        ? 'Meet ' + kin().name + '! Enter Kin Code ' + kinCode(kin()) + ' to play Key Rush. #Keykin'
        : posterCaption,
    );
    say('result', '');
    if (card) startCard();
    else stopCard();
  }
  function stopCard() {
    cardSession?.abort();
    cardSession = undefined;
    stopTilt();
  }
  function release() {
    stopCard();
    for (const [id] of plates) $(id).width = $(id).height = 1;
    $('holoCard').ariaLabel = 'Holographic trading card';
  }
  function prepare(caption: string) {
    posterCaption = caption;
    release();
    select(false);
    $('movie').disabled = $('movieOptions').hidden = $('mp4Hint').hidden = true;
    const scene = s;
    void exportReady
      .then((loaded) => loaded && canEncodeFilm())
      .then((supported) => {
        if (scene !== s || !$('export').open) return;
        $('movie').disabled = $('movieOptions').hidden = !supported;
        $('mp4Hint').hidden = supported;
      });
  }
  function startCard() {
    if (cardSession) return;
    cardSession = new AbortController();
    const { signal } = cardSession;
    const card = $('holoCard');
    motionOptions();
    $('enableTilt').addEventListener('click', enable, { signal });
    const point = (event: PointerEvent) => {
      if (!event.isPrimary || reduceMotion.matches) return;
      const bounds = card.getBoundingClientRect();
      tilt(
        (2 * (event.clientX - bounds.left)) / bounds.width - 1,
        (2 * (event.clientY - bounds.top)) / bounds.height - 1,
      );
    };
    card.addEventListener('pointerdown', point, { signal });
    card.addEventListener('pointermove', point, { signal });
    for (const type of ['pointerleave', 'pointercancel', 'blur'])
      card.addEventListener(type, () => tilt(0, 0), { signal });
    card.addEventListener(
      'keydown',
      (event) => {
        if (event.defaultPrevented || reduceMotion.matches || event.altKey || event.ctrlKey || event.metaKey)
          return;
        switch (event.key) {
          case 'ArrowRight':
            tilt(x + 0.25, y);
            break;
          case 'ArrowLeft':
            tilt(x - 0.25, y);
            break;
          case 'ArrowUp':
            tilt(x, y - 0.25);
            break;
          case 'ArrowDown':
            tilt(x, y + 0.25);
            break;
          case 'Home':
            tilt(0, 0);
            break;
          default:
            return;
        }
        event.preventDefault();
      },
      { signal },
    );
    reduceMotion.addEventListener('change', motionOptions, { signal });
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden) motionOptions();
      },
      { signal },
    );
    window.addEventListener('pagehide', motionOptions, { signal });
  }
  function setup() {
    const { signal } = pageLife;
    $('showPoster').addEventListener('click', () => select(false), { signal });
    $('showHolo').addEventListener('click', () => select(true), { signal });
    signal.addEventListener('abort', release, { once: true });
    $('export').addEventListener(
      'close',
      () => {
        if ($('export').open) return;
        release();
        posterCaption = '';
        say('caption', '');
        say('exportNote', '');
        canvasContext($('mini')).clearRect(0, 0, $('mini').width, $('mini').height);
      },
      { signal },
    );
  }
  return { setup, prepare, print };
})();
