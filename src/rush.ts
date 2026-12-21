// One thumb, twelve chances. Timing follows elapsed time, not the screen refresh rate.
function setupRush() {
  const box = $('rush'),
    tap = $('tapper'),
    cv = $('runner'),
    bar = $('runnerBar');
  let state: 'idle' | 'run' | 'rest' | 'done' = 'idle';
  let beats: boolean[] = [];
  let fighter: Kin | null = null;
  let round: AbortController | undefined;
  let score = 0,
    streak = 0,
    best = 0,
    begin = 0,
    duration = 0,
    elapsed = 0,
    raf = 0,
    pausedAt = 0,
    roundStart = 0,
    poseTime = 0,
    pose = 0,
    last = 0,
    played = 0;
  const total = 12,
    goal = 8;
  // Keep the impact on the stage. The target, hit test and saved sticker never shake.
  const overlay = document.createElement('canvas');
  overlay.width = overlay.height = cv.width;
  overlay.className = 'rushFx';
  overlay.setAttribute('aria-hidden', 'true');
  const fx = canvasContext(overlay);
  const size = overlay.width;
  let shake: Animation | undefined,
    fxFrame = 0,
    sparkTime = -Infinity,
    goldTime = -Infinity;
  function clearEffects() {
    cancelAnimationFrame(fxFrame);
    shake?.cancel();
    shake = undefined;
    sparkTime = goldTime = -Infinity;
    box.classList.remove('rushSheen');
    fx.clearRect(0, 0, size, size);
    overlay.remove();
  }
  function drawEffects(now: number) {
    const gold = (now - goldTime) / 680,
      spark = (now - sparkTime) / 340;
    if (!box.open || reduceMotion.matches || (gold >= 1 && spark >= 1)) return clearEffects();
    fx.clearRect(0, 0, size, size);
    if (gold < 1) {
      // Use the live alpha silhouette as a stencil, even during a jump.
      fx.drawImage(cv, 0, 0);
      fx.globalCompositeOperation = 'source-in';
      const x = (gold * 1.9 - 0.65) * size;
      const strip = fx.createLinearGradient(x, 0, x + 132, 41);
      strip.addColorStop(0, '#ffac2000');
      strip.addColorStop(0.3, '#ffbf37aa');
      strip.addColorStop(0.44, '#fffdeaee');
      strip.addColorStop(0.63, '#ffd253aa');
      strip.addColorStop(0.7, '#ffffffaa');
      strip.addColorStop(1, '#ffac2000');
      fx.fillStyle = strip;
      fx.fillRect(0, 0, size, size);
      fx.globalCompositeOperation = 'source-over';
    }
    if (spark < 1) {
      const fly = 1 - (1 - spark) ** 3;
      for (let i = 0; i < 6; i++) {
        const a = ((i % 3) - 1) * 0.7;
        const side = i < 3 ? -1 : 1;
        const r = 85 + 130 * fly;
        fx.save();
        fx.translate(240 + side * r * Math.cos(a), 245 + r * Math.sin(a) - 56 * fly + 65 * spark ** 2);
        fx.rotate(side * (a * 0.5 + spark));
        fx.globalAlpha = 1 - spark ** 3;
        fx.beginPath();
        fx.roundRect(-18, -19, 36, 38, 7);
        fx.fillStyle = '#322545';
        fx.fill();
        fx.beginPath();
        fx.roundRect(-16, -17, 32, 30, 5);
        fx.fillStyle = i % 2 ? '#ffd248' : '#abffe4';
        fx.fill();
        fx.font = 'bold 22px monospace';
        fx.fillStyle = '#191a23';
        fx.fillText(['{', '+', '*', '}', '*', '+'][i], -7, 5);
        fx.restore();
      }
    }
    fxFrame = requestAnimationFrame(drawEffects);
  }
  function impact(hit: boolean, gold: boolean) {
    if (reduceMotion.matches) return;
    if (hit) {
      sparkTime = performance.now();
      shake = $('arena').animate(
        ['0 0', '-3px 2px', '2px -2px', '-1px 1px', '0 0'].map((translate) => ({ translate })),
        135,
      );
    }
    if (gold) {
      goldTime = performance.now();
      box.classList.add('rushSheen');
    }
    if (!overlay.isConnected) {
      cv.after(overlay);
      fxFrame = requestAnimationFrame(drawEffects);
    }
  }
  function transfer(k: Kin) {
    selectedHandle = null;
    endRead();
    $('setup').close();
    replaceData({ kind: 'pocket', pocket: k });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  const { signal } = pageLife;
  $('loadKin').addEventListener(
    'click',
    () => {
      const k = decodeKin($('kinInput').value);
      if (k) transfer(k);
      else say('codeStatus', 'Check the six characters in your Kin Code.');
    },
    { signal },
  );
  $('kinInput').addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Enter' || e.isComposing || e.defaultPrevented || e.repeat) return;
      e.preventDefault();
      $('loadKin').click();
    },
    { signal },
  );
  async function send(btn: HTMLButtonElement, challenge = false) {
    const character = challenge ? fighter : kin();
    if (!character) return;
    const code = kinCode(character);
    const msg = challenge
      ? 'I caught ' + score + '/12 with ' + character.name + ' in Key Rush. Your turn!'
      : 'Meet ' + character.name + ' on Keykin.';
    // A preview address may grant access to a private edition. Share text only.
    const text = msg + ' Enter Kin Code ' + code + ' in Keykin.';
    const dialog = btn.closest('dialog');
    if (!dialog?.open || btn.disabled) return;
    const original = Array.from(btn.childNodes);
    let timer = 0;
    const sharing = new AbortController();
    const restore = () => {
      clearTimeout(timer);
      sharing.abort();
      btn.replaceChildren(...original);
      btn.disabled = false;
    };
    dialog.addEventListener('close', restore, { signal: sharing.signal });
    signal.addEventListener('abort', restore, { signal: sharing.signal });
    btn.disabled = true;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Keykin', text });
        if (!sharing.signal.aborted) restore();
        return;
      }
      await navigator.clipboard.writeText(text);
      if (sharing.signal.aborted) return;
      btn.textContent = challenge ? 'Challenge copied' : 'Kin Code copied';
    } catch (err) {
      if (sharing.signal.aborted) return;
      if (err instanceof Error && err.name === 'AbortError') return restore();
      btn.textContent = 'Kin Code ' + code;
    }
    timer = window.setTimeout(restore, 2000);
  }
  $('sendKin').addEventListener('click', () => send($('sendKin')), { signal });
  function avatar(t: number, mode = 0, age = 20) {
    const ctx = cv.getContext('2d');
    if (!ctx || !fighter) return;
    const im = kinView(fighter, { w: 480, h: 480, t, yaw: mode === 4 ? 0.42 : 0.22, mode, age });
    ctx.clearRect(0, 0, 480, 480);
    ctx.drawImage(im, 0, 0);
  }
  const placing = (p: number) => {
    bar.style.left = p * 100 + '%';
    bar.classList.toggle('on', p >= 0.335 && p <= 0.665);
  };
  function reset() {
    if (!fighter) return;
    clearEffects();
    score = streak = best = played = pausedAt = 0;
    beats = [];
    pose = 0;
    last = 0;
    state = 'idle';
    cancelAnimationFrame(raf);
    $('steps').replaceChildren(...Array.from({ length: total }, () => document.createElement('i')));
    box.classList.remove('win');
    $('rewardRow').hidden = true;
    $('track').hidden = false;
    say('rushTitle', 'Key Rush');
    say('rPoints', '0 / 12');
    say('rCombo', fighter.name);
    say('gameMsg', 'Tap when the bar crosses the yellow zone.');
    say('rGuide', '8 hits unlock a gold pose   ·   12 beats');
    say('tapper', 'Start round');
    placing(0.05);
    avatar(2);
    tap.focus({ preventScroll: true });
  }
  function openRush() {
    if (box.open || document.hidden || !graphicsReady()) return;
    round?.abort();
    round = new AbortController();
    const { signal } = round;
    fighter = kin();
    openDialog(box);
    box.addEventListener('keydown', onKey, { signal });
    tap.addEventListener('pointerdown', onTap, { signal });
    tap.addEventListener(
      'click',
      (e) => {
        if (e.detail === 0) press();
      },
      { signal },
    );
    $('challenge').addEventListener('click', () => send($('challenge'), true), { signal });
    $('prize').addEventListener('click', savePrize, { signal });
    reduceMotion.addEventListener('change', clearEffects, { signal });
    document.addEventListener('visibilitychange', visibility, { signal });
    window.addEventListener('pagehide', pauseRound, { signal });
    window.addEventListener('pageshow', visibility, { signal });
    box.scrollTop = 0;
    try {
      reset();
    } catch {
      box.close();
      $('gpuNote').hidden = false;
    }
  }
  $('arcade').addEventListener('click', openRush, { signal });
  function closeRush() {
    round?.abort();
    round = undefined;
    cancelAnimationFrame(raf);
    clearEffects();
    state = 'idle';
    fighter = null;
    changed = true;
    cv.getContext('2d')?.clearRect(0, 0, 480, 480);
  }
  signal.addEventListener('abort', closeRush, { once: true });
  box.addEventListener(
    'close',
    () => {
      if (!box.open) closeRush();
    },
    { signal },
  );
  function finish() {
    if (!fighter) return;
    state = 'done';
    cancelAnimationFrame(raf);
    const win = score >= goal;
    box.classList.toggle('win', win);
    $('rewardRow').hidden = false;
    $('track').hidden = true;
    say('rushTitle', score === total ? 'Perfect run!' : win ? 'Gold unlocked!' : 'Nice moves!');
    say(
      'gameMsg',
      win
        ? 'You unlocked ' + fighter.name + '’s victory pose.'
        : 'Get ' + goal + ' hits to unlock the gold pose.',
    );
    say('tapper', 'Play again');
    say('rGuide', 'Best streak　× ' + best + '　·　' + score + ' of 12 hits');
    say('rCombo', win ? 'GOLD' : 'FINISH');
    avatar(1.51, win ? 4 : 1, 0.75);
    pose = win ? 4 : 1;
    // Reprise on the prize pose unless this last catch just unlocked it.
    if (win && !(score === goal && beats[total - 1])) {
      impact(false, true);
      tactileSynth.rush('gold', score);
    }
  }
  function next(now: number) {
    duration = 1430 - 44 * beats.length;
    begin = now;
    elapsed = 0;
    played = 0;
    tactileSynth.rush('beat', beats.length);
    placing(beats.length % 2 ? 1 : 0);
  }
  function hit(p: number) {
    if (played || !fighter) return;
    played = 1;
    const ok = p >= 0.335 && p <= 0.665;
    if (ok) {
      score++;
      best = max(best, ++streak);
      impact(true, score === goal);
      tactileSynth.rush(score === goal ? 'gold' : 'hit', score);
    } else streak = 0;
    pose = ok ? 1 : 0;
    poseTime = performance.now();
    $('steps').children[beats.length].className = ok ? 'good' : 'miss';
    if (ok) say('rPoints', score + ' / 12');
    say('rCombo', ok ? '× ' + streak : 'MISS');
    say(
      'rushTitle',
      !ok ? (p < 0.335 ? 'Too early' : 'Too late') : abs(p - 0.5) < 0.066 ? 'Perfect!' : 'Got it!',
    );
    beats.push(ok);
    if (beats.length === total) {
      finish();
      return;
    }
    state = 'rest';
    begin = performance.now();
    bar.classList.remove('on');
  }
  function tick(now: number) {
    if (!box.open || document.hidden || pausedAt || (state !== 'run' && state !== 'rest')) return;
    if (state === 'rest') {
      if (now - begin >= 300) {
        state = 'run';
        next(now);
      }
    } else {
      elapsed = max(0, (now - begin) / duration);
      placing(beats.length % 2 ? 1 - min(1, elapsed) : min(1, elapsed));
      if (elapsed >= 1) hit(elapsed);
    }
    if (beats.length === total) return;
    const frame = motionClock(max(0, now - roundStart) / 1000);
    if (!reduceMotion.matches && frame - last >= 0.015) {
      last = frame;
      avatar(frame, pose, motionClock(max(0, (now - poseTime) * 0.001)));
    }
    raf = requestAnimationFrame(tick);
  }
  function pauseRound() {
    clearEffects();
    cancelAnimationFrame(raf);
    if (!pausedAt && (state === 'run' || state === 'rest')) pausedAt = performance.now();
  }
  function visibility() {
    if (!box.open) return;
    if (document.hidden) return pauseRound();
    if (pausedAt) {
      const pause = performance.now() - pausedAt;
      begin += pause;
      poseTime += pause;
      roundStart += pause;
      pausedAt = 0;
      raf = requestAnimationFrame(tick);
    }
  }
  function press() {
    const now = performance.now();
    if (state === 'rest' || !fighter || document.hidden || pausedAt || !box.open) return;
    if (state === 'run') {
      hit(elapsed);
      return;
    }
    if (state === 'done') reset();
    state = 'run';
    roundStart = poseTime = now;
    next(now);
    say('tapper', 'TAP');
    say('rushTitle', 'Go!');
    say('rGuide', 'Tap the button or press Space');
    raf = requestAnimationFrame(tick);
  }
  function onTap(e: PointerEvent) {
    if (e.isPrimary && e.button === 0) {
      e.preventDefault();
      press();
    }
  }
  function onKey(e: KeyboardEvent) {
    if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    if ((e.key === ' ' || e.key === 'Enter') && (e.target === tap || e.target === box)) {
      e.preventDefault();
      if (!e.repeat) press();
    }
  }
  function savePrize() {
    const session = round;
    const finalScore = score;
    const out = document.createElement('canvas');
    out.width = 1080;
    out.height = 1350;
    const c = out.getContext('2d'),
      win = score >= goal,
      ink = '#1b1a2c',
      cream = '#fff9eb',
      gold = win ? '#ffc73c' : '#bdcaff';
    if (!c || !fighter) return;
    c.fillStyle = ink;
    c.fillRect(0, 0, 1080, 1350);
    const line = (text: string, y: number, sz: number, font: string, col: string) =>
      letter(c, text, 540, y, sz, font, col, 966);
    line('KEYKIN    /    KEY RUSH', 92, 32, 'Type', cream);
    line(fighter.name + '  ' + score + '/12', 251, 150, 'Display', gold);
    c.fillStyle = gold;
    c.beginPath();
    c.arc(540, 696, 392, 0, tau);
    c.fill();
    const im = kinView(fighter, {
      w: 926,
      h: 926,
      t: 1.51,
      yaw: win ? 0.42 : 0.22,
      mode: win ? 4 : 1,
      age: 0.75,
    });
    c.drawImage(im, 77, 238, 926, 926);
    line(win ? 'Gold unlocked.' : 'Your turn!', 1190, 88, 'Display', cream);
    line('KIN CODE  ' + kinCode(fighter) + '    /    BY GLAUCIA LEMOS', 1283, 26, 'Type', gold);
    out.toBlob((b) => {
      if (b && session === round && box.open) download(b, 'key-rush-' + finalScore + '.png');
    }, 'image/png');
  }
  $('copyKinLink').addEventListener('click', () => copyKinLink($('copyKinLink')), { signal });
  function loadLink() {
    if (loading || rendering || scanning || document.querySelector('dialog[open]')) return;
    const hash = location.hash;
    const params = new URLSearchParams(hash.slice(1));
    const fromLink = linkedKin(location.search, hash);
    if (fromLink) transfer(fromLink);
    if (hash === '#rush' || (params.get('play') === '1' && (!params.has('kin') || fromLink))) {
      requestAnimationFrame(() => {
        if (!signal.aborted && !document.querySelector('dialog[open]')) openRush();
      });
    }
  }
  window.addEventListener('hashchange', loadLink, { signal });
  loadLink();
}
