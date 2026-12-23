// Draw once per card. The preview moves four flat prints in perspective, so
// tilting never spins up the WebGL renderer or a second animation loop.
const holo = (() => {
  const { width, height, spectrum } = holoArt;
  const plates = [
    ['holoGrid', 0, 0, width, height],
    ['holoActor', 40, 240, 1000, 1000],
    ['holoBadge', 734, 89, 280, 284],
    ['holoCode', 76, 1195, 928, 200],
  ] as const;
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
  function drawCard() {
    const k = kin(),
      code = kinCode(k),
      peak = s.showNumbers && s.peak >= 0 ? short(s.peak).toUpperCase() : '';
    holoArt.background(layer(0), k, 'HOLO  /  ' + s.start.slice(0, 4));
    const actor = layer(1);
    actor.drawImage(kinView(k, { w: 1000, h: 1000, t: 2.12, yaw: 0.02 }), 0, 0);
    holoArt.badge(layer(2), k, peak);
    holoArt.label(layer(3), code);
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
  let arKin: Kin | undefined;
  function print(out: HTMLCanvasElement) {
    out.width = width;
    out.height = height;
    const c = canvasContext(out);
    if (arKin) return c.drawImage($('arCard'), 0, 0);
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
  function select(format: 'poster' | 'classic' | 'ar') {
    if (rendering) return;
    const card = format !== 'poster',
      ar = format === 'ar';
    let k: Kin | undefined;
    if (ar) {
      try {
        // Reconstruct the printed portrait from exactly what the viewer receives.
        k = arCode(kinCode(kin()));
        if (!k) throw Error('Invalid Kin Code');
        renderArCard($('arCard'), k);
        $('arCard').ariaLabel = k.name + ' · Scan to release · Kin Code ' + kinCode(k);
      } catch {
        say('result', 'AR card unavailable. Try saving the classic card.');
        return;
      }
    } else if (card && $('holoGrid').width === 1) {
      try {
        drawCard();
      } catch {
        release();
        say('result', 'Card unavailable. Try saving the poster.');
        return;
      }
    }
    arKin = k;
    const launch = $('openAr');
    launch.hidden = !card || location.protocol === 'file:';
    launch.hash = card ? 'kin=' + kinCode(k ?? kin()).replace('-', '') : '';
    $('export').querySelector('.manualKinLink')?.remove();
    $('showHolo').ariaPressed = String(card);
    $('showPoster').ariaPressed = String(!card);
    $('mini').hidden = $('exportNote').hidden = card;
    $('holoPreview').hidden = $('showArCard').hidden = !card;
    $('holoCard').hidden = $('tiltTools').hidden = $('holoNote').hidden = format !== 'classic';
    $('arCard').hidden = $('enlargeAr').hidden = $('arNote').hidden = $('copyArLink').hidden = !ar;
    $('exportKinLink').hidden = ar;
    $('export').classList.toggle('holoMode', card);
    say('arToggleLabel', ar ? 'Show classic card' : 'Show AR card');
    say('photoLabel', ar ? 'Save AR PNG' : 'Save PNG');
    say('shareLabel', ar ? 'Share AR card' : card ? 'Share card' : 'Share poster');
    say(
      'caption',
      k
        ? 'Scan to release ' + k.name + '! Kin Code ' + kinCode(k) + ' · #Keykin'
        : card
          ? 'Meet ' + kin().name + '! Enter Kin Code ' + kinCode(kin()) + ' to play Key Rush. #Keykin'
          : posterCaption,
    );
    say('result', '');
    if (format === 'classic') startCard();
    else stopCard();
  }
  function stopCard() {
    cardSession?.abort();
    cardSession = undefined;
    stopTilt();
  }
  function release() {
    stopCard();
    $('arZoom').close();
    $('arCard').width = $('arCard').height = 1;
    $('arCard').ariaLabel = '';
    arKin = undefined;
    for (const [id] of plates) $(id).width = $(id).height = 1;
    $('holoCard').ariaLabel = 'Holographic trading card';
  }
  function prepare(caption: string) {
    posterCaption = caption;
    release();
    select('poster');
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
    $('showPoster').addEventListener('click', () => select('poster'), { signal });
    $('showHolo').addEventListener('click', () => select('classic'), { signal });
    $('showArCard').addEventListener('click', () => select(arKin ? 'classic' : 'ar'), { signal });
    $('copyArLink').addEventListener(
      'click',
      () => {
        if (arKin) void copyKinLink($('copyArLink'), arLink(arKin));
      },
      { signal },
    );
    // Reparent the same print for scanning. No new renderer, bitmap, or tilt session.
    $('enlargeAr').addEventListener(
      'click',
      () => {
        $('arZoom').append($('arCard'));
        openDialog($('arZoom'));
      },
      { signal },
    );
    $('arZoom').addEventListener(
      'close',
      () => {
        if (!$('arZoom').open) $('enlargeAr').before($('arCard'));
      },
      { signal },
    );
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
  return {
    setup,
    prepare,
    print,
    get arKin() {
      return arKin;
    },
  };
})();
