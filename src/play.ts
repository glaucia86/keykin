// Pointer gestures are limited to the character canvas. No listeners read typed prompts.
let command = 0,
  since = -99,
  pointerX = 0,
  pointerY = 0,
  pairTime = 0,
  friendPose = 0;
let keySound: AudioContext | undefined;
let guest: Kin | null = null;
function kin(): Kin {
  return landing() ? crew[pal] : traits(s, light);
}
function playBeep(k: Kin, mode: number) {
  try {
    keySound ||= new (window.AudioContext || window.webkitAudioContext)();
    const a = keySound;
    a.resume().catch(() => {});
    const notes = mode === 1 ? [0, 7, 12] : mode === 2 ? [4, 7, 12, 16] : [0, 12, 7, 9, 12, 16, 7, 12];
    notes.forEach((half, i) => {
      const start = a.currentTime + 0.012 + (i * 0.092) / k.tempo,
        q = a.createOscillator(),
        gain = a.createGain();
      q.type = 'triangle';
      const hz = 310 * Math.pow(2, (half + (k.nameId % 9)) / 12);
      q.frequency.value = hz;
      q.frequency.exponentialRampToValueAtTime(hz * 1.14, start + 0.095);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.091, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.173);
      q.connect(gain).connect(a.destination);
      q.start(start);
      q.stop(start + 0.19);
    });
  } catch {}
}
function perform(mode: number) {
  command = mode;
  since = performance.now() * 0.001;
  changed = true;
  playBeep(kin(), mode);
}
function motion() {
  $('pause').innerHTML = frozen ? '[[filled/player-play]]' : '[[filled/player-pause]]';
  $('pause').ariaLabel = frozen ? 'Resume idle motion' : 'Pause idle motion';
}
function animate(now: number) {
  requestAnimationFrame(animate);
  if (noGpu || document.hidden || rendering) return;
  if ($('pairing').open) {
    if (now - pairTime > (reduceMotion.matches ? 220 : 63) && now * 0.001 - friendPose < 3.2) {
      pairTime = now;
      paintPair($('duet'), now * 0.001 - friendPose);
    }
    return;
  }
  if (document.querySelector('dialog[open]') || (landing() && !inView && !changed)) return;
  const age = now * 0.001 - since;
  if (!changed && ((frozen && age > 3.15) || now - lastDraw < 35)) return;
  if (!frozen || age < 3.15) artTime += min(130, now - lastDraw) * 0.001;
  const f = bg.canvas,
    box = f.getBoundingClientRect();
  const size = min(1050, Math.round(box.width * min(devicePixelRatio || 1, 1.8)));
  if (size < 4) return;
  if (f.width !== size || f.height !== size) {
    f.width = size;
    f.height = size;
  }
  try {
    const out = kinView(kin(), {
      w: size,
      h: size,
      t: artTime,
      launch: landing(),
      yaw: az,
      pitch: el,
      mode: command,
      age,
      look: pointerX,
      tilt: pointerY,
    });
    bg.clearRect(0, 0, size, size);
    bg.drawImage(out, 0, 0);
    if (landing()) $('still').hidden = true;
  } catch {
    noGpu = true;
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
    f.hidden = true;
    $('fromPhone').hidden =
      $('arcade').hidden =
      $('artControls').hidden =
      $('yearbook').hidden =
      $('pair').hidden =
        true;
    $('save').disabled = $('watch').disabled = true;
  }
  lastDraw = now;
  changed = false;
}
function artHandlers() {
  const f = $('figure3d');
  new ResizeObserver(() => {
    changed = true;
  }).observe(f);
  f.onpointerdown = (e) => {
    f.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, az, el, moved: false };
  };
  f.onpointermove = (e) => {
    const r = f.getBoundingClientRect();
    pointerX = 2 * clamp01((e.clientX - r.left) / r.width) - 1;
    pointerY = 1 - 2 * clamp01((e.clientY - r.top) / r.height);
    if (drag) {
      const dx = e.clientX - drag.x,
        dy = e.clientY - drag.y;
      if (Math.hypot(dx, dy) > 5) drag.moved = true;
      az = drag.az + dx * 0.009;
      el = min(0.47, max(-0.44, drag.el - dy * 0.005));
    }
    changed = true;
  };
  f.onpointerleave = () => {
    pointerX = pointerY = 0;
    changed = true;
  };
  f.onpointerup = () => {
    if (drag && !drag.moved) perform(1);
    drag = null;
  };
  f.onpointercancel = () => {
    drag = null;
  };
  f.onkeydown = (e) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      perform(1);
    }
    if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault();
      az += (e.key === 'ArrowLeft' ? -1 : 1) * 0.21;
      changed = true;
    }
  };
  $('pause').onclick = () => {
    frozen = !frozen;
    if (frozen) since = -90;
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
    $('theirCode').value = '';
    guest = companion(kin());
    say('yourCode', kinCode(kin()));
    $('pairing').showModal();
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
    playBeep(guest, 1);
  };
  $('theirCode').onkeydown = (e) => {
    if (e.key === 'Enter') $('addKin').click();
  };
  $('addKin').onclick = () => {
    const candidate = decodeKin($('theirCode').value);
    if (!candidate) {
      say('pairStatus', 'Check your six-character Kin Code.');
      return;
    }
    guest = candidate;
    startPair('Paired. Your duo poster includes the characters and their names.');
    playBeep(guest, 3);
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
  $('pairing').onclose = () => {
    $('theirCode').value = '';
    say('cast', '');
    say('yourCode', '');
    say('pairStatus', '');
    guest = null;
    $('duet').getContext('2d')?.clearRect(0, 0, 760, 476);
  };
  $('yearbook').onclick = openAlbum;
  $('album').onclose = () => {
    $('sheet').getContext('2d')?.clearRect(0, 0, 1080, 1350);
    $('monthLink').replaceChildren();
    changed = true;
  };
  $('saveAlbum').onclick = () =>
    $('sheet').toBlob((b) => {
      if (b) download(b, (landing() || isSample ? 'sample-' : '') + 'keykin-2026-yearbook.png');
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
  friendPose = performance.now() * 0.001 - (reduceMotion.matches ? 0.68 : 0);
  paintPair($('duet'), 0.67);
  if (reduceMotion.matches) friendPose = -99;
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
  book.showModal();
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
  paint('Class of 2026.', 43, 180, 112, paper, true, 'left', 714);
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
