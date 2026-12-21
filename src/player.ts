// Decode no user content. Synthesize the score in a worker so the native folder
// picker can open on the original click, including on a slow computer.
function setupPlayer(): void {
  type PCM = ReturnType<typeof kinScore>;
  const panel = $('player'),
    canvas = $('screen'),
    timeline = $('seek'),
    picture = $('picture');
  let context: AudioContext | undefined;
  let score: AudioBuffer | undefined;
  let pcm: PCM | undefined;
  let node: AudioBufferSourceNode | null = null;
  let uiTimer: number | undefined,
    animation = 0;
  let startedAudio = false,
    position = 0,
    origin = 0,
    last = 0,
    playing = false,
    seeking = false,
    muted = false,
    current = -1;
  const clock = () => performance.now() / 1000;
  const titles = ['Hello', 'Power', 'Awake', 'Rhythm', 'Lift', 'Meet your kin'];
  const stopSound = () => {
    if (node) {
      try {
        node.stop();
      } catch {}
      node.disconnect();
      node = null;
    }
  };
  const prepare = () => {
    try {
      if (!startedAudio) {
        startedAudio = true;
        synth();
      }
      if (!context) context = new (window.AudioContext || window.webkitAudioContext)();
      if (context.state === 'suspended') context.resume().catch(() => {});
    } catch {
      muted = true;
    }
  };
  const startSound = () => {
    stopSound();
    if (!playing || muted || !context || !pcm || seeking) return;
    if (!score) {
      score = context.createBuffer(1, pcm.length, 48000);
      score.copyToChannel(pcm, 0);
    }
    node = context.createBufferSource();
    node.buffer = score;
    node.connect(context.destination);
    node.start(0, min(18, max(0, clock() - origin)));
  };
  function synth() {
    let url: string | undefined;
    try {
      const script =
        'const samples=(' + kinScore.toString() + ')(48000);postMessage(samples,[samples.buffer])';
      url = URL.createObjectURL(new Blob([script], { type: 'text/javascript' }));
      const w = new Worker(url);
      w.onmessage = ({ data }: MessageEvent<PCM>) => {
        pcm = data;
        w.terminate();
        startSound();
      };
      w.onerror = () => {
        w.terminate();
        pcm = kinScore();
        startSound();
      };
    } catch {
      pcm = kinScore();
    } finally {
      if (url) URL.revokeObjectURL(url);
    }
  }
  function reveal() {
    panel.classList.add('showUI');
    clearTimeout(uiTimer);
    if (playing && !seeking) uiTimer = window.setTimeout(() => panel.classList.remove('showUI'), 1900);
  }
  function controls() {
    $('volume').innerHTML = muted ? '[[volume-off]]' : '[[volume]]';
    $('volume').ariaLabel = $('volume').title = muted ? 'Turn sound on' : 'Mute';
    $('playPause').innerHTML = playing ? '[[filled/player-pause]]' : '[[filled/player-play]]';
    $('playPause').ariaLabel = $('playPause').title = playing
      ? 'Pause'
      : position >= runTime
        ? 'Play again'
        : 'Continue';
    reveal();
  }
  const chapter = () => min(5, chapters.filter((t) => t <= position).length - 1);
  function paint(still = false) {
    const i = chapter();
    if (current !== i) {
      current = i;
      say('chapterLabel', zero(i + 1) + '  /  ' + titles[i]);
    }
    timeline.value = String(position);
    timeline.style.setProperty('--pct', (position / runTime) * 100 + '%');
    drawFilm(
      canvas,
      landing() ? landingFilm() : s,
      position,
      landing() ? 0 : light,
      az,
      el,
      still ? 0.84 : 0.33,
    );
  }
  function tick() {
    if (!playing || seeking || !panel.open) return;
    const now = clock();
    position = min(runTime, now - origin);
    if (position >= runTime) {
      pause();
      return;
    }
    if (now - last >= 1 / 38) {
      last = now;
      paint();
    }
    animation = requestAnimationFrame(tick);
  }
  function pause() {
    cancelAnimationFrame(animation);
    playing = false;
    stopSound();
    controls();
    if (panel.open) paint(true);
  }
  function resume(from: number) {
    cancelAnimationFrame(animation);
    position = from >= runTime ? 0 : from;
    playing = true;
    seeking = false;
    origin = clock() - position;
    last = -1;
    startSound();
    controls();
    tick();
  }
  function toggle() {
    if (playing) pause();
    else {
      prepare();
      resume(position);
    }
  }
  function enter() {
    $('take').hidden = landing();
    prepare();
    if (!panel.open) panel.showModal();
    resume(0);
  }
  window.onKeykinGesture = prepare;
  window.onKeykinReady = () => {
    if (!reduceMotion.matches && !document.hidden) enter();
  };
  $('watch').onclick = enter;
  $('replay').onclick = () => {
    prepare();
    resume(0);
  };
  $('nextScene').onclick = () => resume(chapters[chapter() + 1]);
  $('playPause').onclick = toggle;
  canvas.onclick = (e: MouseEvent) => {
    const bounds = canvas.getBoundingClientRect(),
      x = (e.clientX - bounds.left) / bounds.width;
    if (e.detail && x < 0.22) resume(chapters[max(0, chapter() - 1)]);
    else if (e.detail && x > 0.78) resume(chapters[chapter() + 1]);
    else toggle();
  };
  $('volume').onclick = () => {
    muted = !muted;
    prepare();
    startSound();
    controls();
  };
  picture.onpointermove = picture.onpointerdown = reveal;
  timeline.oninput = () => {
    cancelAnimationFrame(animation);
    seeking = true;
    stopSound();
    position = +timeline.value;
    paint();
    reveal();
  };
  timeline.onchange = () => {
    seeking = false;
    if (playing && position < runTime) resume(position);
    else pause();
  };
  panel.onkeydown = (e: KeyboardEvent) => {
    if (e.target === timeline || ['Tab', 'Escape'].includes(e.key)) return;
    if (e.key === ' ' || (e.key === 'Enter' && e.target === canvas)) {
      if (e.target instanceof HTMLButtonElement && e.key === ' ') return;
      e.preventDefault();
      toggle();
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      resume(chapters[max(0, chapter() + (e.key === 'ArrowLeft' ? -1 : 1))]);
    }
    if (e.key.toLowerCase() === 'm') $('volume').click();
  };
  $('expand').hidden = !picture.requestFullscreen;
  $('expand').onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await picture.requestFullscreen();
    } catch {
      $('expand').hidden = true;
    }
  };
  document.addEventListener('fullscreenchange', () => {
    $('expand').innerHTML = document.fullscreenElement ? '[[minimize]]' : '[[maximize]]';
    $('expand').ariaLabel = $('expand').title = document.fullscreenElement
      ? 'Exit full screen'
      : 'Full screen';
  });
  document.addEventListener('visibilitychange', () => {
    if (playing && document.hidden) pause();
  });
  panel.onclose = () => {
    if (panel.open) return;
    playing = false;
    seeking = false;
    stopSound();
    clearTimeout(uiTimer);
    cancelAnimationFrame(animation);
    if (document.fullscreenElement === picture) document.exitFullscreen().catch(() => {});
  };
  $('take').onclick = () => {
    panel.close();
    savePanel();
  };
}
