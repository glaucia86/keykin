// One thumb, twelve chances. Timing follows elapsed time, not the screen refresh rate.
function setupRush() {
  const box = $('rush'),
    tap = $('tapper'),
    cv = $('runner'),
    bar = $('runnerBar');
  let state: 'idle' | 'run' | 'rest' | 'done' = 'idle';
  let beats: boolean[] = [];
  let fighter: Kin | null = null;
  let score = 0,
    streak = 0,
    best = 0,
    begin = 0,
    duration = 0,
    elapsed = 0,
    raf = 0,
    poseTime = 0,
    pose = 0,
    last = 0,
    played = 0;
  const total = 12,
    goal = 8;
  function transfer(k: Kin) {
    selectedHandle = null;
    endRead();
    $('setup').close();
    replaceData({ kind: 'pocket', pocket: k });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  $('loadKin').onclick = () => {
    const k = decodeKin($('kinInput').value);
    if (k) transfer(k);
    else say('codeStatus', 'Check the six characters in your Kin Code.');
  };
  $('kinInput').onkeydown = (e) => {
    if (e.key === 'Enter') $('loadKin').click();
  };
  async function send(btn: HTMLButtonElement, challenge = false) {
    const character = challenge ? fighter : kin();
    if (!character) return;
    const code = kinCode(character);
    const msg = challenge
      ? 'I caught ' + score + '/12 with ' + character.name + ' in Key Rush. Your turn!'
      : 'Meet ' + character.name + ' on Keykin.';
    // A preview address may grant access to a private edition. Share text only.
    const text = msg + ' Enter Kin Code ' + code + ' in Keykin.';
    const original = btn.innerHTML;
    btn.disabled = true;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Keykin', text });
        btn.disabled = false;
        return;
      }
      await navigator.clipboard.writeText(text);
      btn.textContent = challenge ? 'Challenge copied' : 'Kin Code copied';
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        btn.disabled = false;
        return;
      }
      btn.textContent = 'Kin Code ' + code;
    }
    setTimeout(() => {
      btn.innerHTML = original;
      btn.disabled = false;
    }, 2000);
  }
  $('sendKin').onclick = () => send($('sendKin'));
  $('challenge').onclick = () => send($('challenge'), true);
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
    score = streak = best = played = 0;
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
    fighter = kin();
    box.showModal();
    box.scrollTop = 0;
    try {
      reset();
    } catch {
      box.close();
      $('gpuNote').hidden = false;
    }
  }
  $('arcade').onclick = openRush;
  box.onclose = () => {
    cancelAnimationFrame(raf);
    state = 'idle';
    fighter = null;
    changed = true;
    cv.getContext('2d')?.clearRect(0, 0, 480, 480);
  };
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
    playBeep(fighter, win ? 3 : 1);
  }
  function next(now: number) {
    duration = 1430 - 44 * beats.length;
    begin = now;
    elapsed = 0;
    played = 0;
    placing(beats.length % 2 ? 1 : 0);
  }
  function hit(p: number) {
    if (played || !fighter) return;
    played = 1;
    const ok = p >= 0.335 && p <= 0.665;
    if (ok) {
      score++;
      best = max(best, ++streak);
      playBeep(fighter, 1);
    } else streak = 0;
    pose = ok ? 1 : 0;
    poseTime = performance.now();
    $('steps').children[beats.length].className = ok ? 'good' : 'miss';
    say('rPoints', score + ' / 12');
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
    if (!box.open || (state !== 'run' && state !== 'rest')) return;
    if (!document.hidden) {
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
      if (now - last > 70 && !reduceMotion.matches) {
        last = now;
        avatar(now / 1000, pose, max(0, (now - poseTime) * 0.001));
      }
    }
    raf = requestAnimationFrame(tick);
  }
  document.addEventListener('visibilitychange', () => {
    if (state === 'run' && !document.hidden) begin = performance.now() - elapsed * duration;
  });
  function press() {
    const now = performance.now();
    if (state === 'rest' || !fighter) return;
    if (state === 'run') {
      hit(elapsed);
      return;
    }
    if (state === 'done') reset();
    state = 'run';
    poseTime = now;
    next(now);
    say('tapper', 'TAP');
    say('rushTitle', 'Go!');
    say('rGuide', 'Tap the button or press Space');
    playBeep(fighter, 2);
    raf = requestAnimationFrame(tick);
  }
  tap.onpointerdown = (e) => {
    if (e.isPrimary && e.button === 0) {
      e.preventDefault();
      press();
    }
  };
  tap.onclick = (e) => {
    if (e.detail === 0) press();
  };
  box.onkeydown = (e) => {
    if (
      (e.code === 'Space' || e.code === 'Enter') &&
      (e.target === tap || e.target === box || state === 'run' || state === 'rest')
    ) {
      e.preventDefault();
      if (!e.repeat) press();
    }
  };
  $('prize').onclick = () => {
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
      if (b) download(b, 'key-rush-' + score + '.png');
    }, 'image/png');
  };
  const params = new URLSearchParams(location.hash.slice(1)),
    code = params.get('kin');
  const fromLink = code && decodeKin(code);
  if (fromLink) transfer(fromLink);
  if (location.hash === '#rush' || params.get('play') === '1') requestAnimationFrame(openRush);
}
