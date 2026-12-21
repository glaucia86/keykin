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
  let worker: Worker | undefined;
  let session: AbortController | undefined;
  let node: AudioBufferSourceNode | null = null;
  let uiTimer: number | undefined,
    animation = 0;
  let position = 0,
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
  const releaseAudio = () => {
    stopSound();
    worker?.terminate();
    worker = undefined;
    score = undefined;
    if (context) {
      context.onstatechange = null;
      void context.close().catch(() => {});
      context = undefined;
    }
  };
  // Dropping files or finishing an asynchronous import does not grant audio activation.
  const prepare = (trustedClick = false) => {
    if (muted || document.hidden || !(navigator.userActivation?.isActive ?? trustedClick)) return;
    try {
      if (!context) {
        context = new (window.AudioContext || window.webkitAudioContext)();
        context.onstatechange = () => {
          if (!panel.open) return;
          updateVolume();
          startSound();
        };
        synth();
      }
      if (context.state !== 'running') void context.resume().catch(() => {});
    } catch {
      releaseAudio();
    }
  };
  const startSound = () => {
    stopSound();
    if (
      !playing ||
      muted ||
      context?.state !== 'running' ||
      !score ||
      seeking ||
      document.hidden ||
      !panel.open
    )
      return;
    node = context.createBufferSource();
    node.buffer = score;
    node.connect(context.destination);
    node.start(0, min(18, max(0, clock() - origin)));
  };
  function setScore(samples: PCM) {
    if (!context) return;
    score = context.createBuffer(1, samples.length, 48000);
    score.copyToChannel(samples, 0);
    startSound();
  }
  function synth() {
    let url: string | undefined;
    try {
      const script =
        'const samples=(' + kinScore.toString() + ')(48000);postMessage(samples,[samples.buffer])';
      url = URL.createObjectURL(new Blob([script], { type: 'text/javascript' }));
      const w = (worker = new Worker(url));
      w.onmessage = ({ data }: MessageEvent<PCM>) => {
        if (w !== worker) return;
        w.terminate();
        worker = undefined;
        setScore(data);
      };
      w.onerror = (event) => {
        if (w !== worker) return;
        event.preventDefault();
        w.terminate();
        worker = undefined;
        setScore(kinScore());
      };
    } catch {
      setScore(kinScore());
    } finally {
      if (url) URL.revokeObjectURL(url);
    }
  }
  function reveal() {
    panel.classList.add('showUI');
    clearTimeout(uiTimer);
    if (playing && !seeking) uiTimer = window.setTimeout(() => panel.classList.remove('showUI'), 1900);
  }
  function updateVolume() {
    const off = muted || context?.state !== 'running';
    setIcon($('volume'), off ? 'volume-off' : 'volume');
    $('volume').ariaLabel = $('volume').title = off ? 'Turn sound on' : 'Mute';
  }
  function controls() {
    updateVolume();
    setIcon($('playPause'), playing ? 'filled/player-pause' : 'filled/player-play');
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
    if (!playing || seeking || !panel.open || document.hidden) return;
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
    if (panel.open && !document.hidden) paint(true);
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
  function toggle(e: Event) {
    if (playing) pause();
    else {
      prepare(e.isTrusted);
      resume(position);
    }
  }
  function enter(event?: MouseEvent) {
    if (!graphicsReady()) {
      releaseAudio();
      return;
    }
    $('take').hidden = landing();
    if (event) prepare(event.isTrusted);
    if (!panel.open) {
      session?.abort();
      session = new AbortController();
      bindControls(session.signal);
      openDialog(panel);
    }
    resume(0);
  }
  window.onKeykinGesture = () => {
    if (!reduceMotion.matches) prepare();
  };
  window.onKeykinReady = () => {
    if (!reduceMotion.matches && !document.hidden) enter();
    else releaseAudio();
  };
  const { signal } = pageLife;
  $('watch').addEventListener('click', enter, { signal });
  $('setup').addEventListener(
    'close',
    () => {
      if (!panel.open && !$('setup').open) releaseAudio();
    },
    { signal },
  );
  function bindControls(signal: AbortSignal) {
    $('replay').addEventListener(
      'click',
      (event) => {
        prepare(event.isTrusted);
        resume(0);
      },
      { signal },
    );
    $('nextScene').addEventListener('click', () => resume(chapters[chapter() + 1]), { signal });
    $('playPause').addEventListener('click', toggle, { signal });
    canvas.addEventListener(
      'click',
      (e) => {
        const bounds = canvas.getBoundingClientRect(),
          x = (e.clientX - bounds.left) / bounds.width;
        if (e.detail && x < 0.22) resume(chapters[max(0, chapter() - 1)]);
        else if (e.detail && x > 0.78) resume(chapters[chapter() + 1]);
        else toggle(e);
      },
      { signal },
    );
    $('volume').addEventListener(
      'click',
      (event) => {
        muted = !muted && context?.state === 'running';
        prepare(event.isTrusted);
        startSound();
        controls();
      },
      { signal },
    );
    picture.addEventListener('pointermove', reveal, { signal });
    picture.addEventListener('pointerdown', reveal, { signal });
    timeline.addEventListener(
      'input',
      () => {
        cancelAnimationFrame(animation);
        seeking = true;
        stopSound();
        position = +timeline.value;
        paint();
        reveal();
      },
      { signal },
    );
    timeline.addEventListener(
      'change',
      () => {
        seeking = false;
        if (playing && position < runTime) resume(position);
        else pause();
      },
      { signal },
    );
    panel.addEventListener(
      'keydown',
      (e) => {
        if (
          e.target === timeline ||
          e.defaultPrevented ||
          e.isComposing ||
          e.altKey ||
          e.ctrlKey ||
          e.metaKey
        )
          return;
        if (e.key === ' ' || (e.key === 'Enter' && e.target === canvas)) {
          if (e.target instanceof HTMLButtonElement && e.key === ' ') return;
          e.preventDefault();
          if (!e.repeat) toggle(e);
        }
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault();
          resume(chapters[max(0, chapter() + (e.key === 'ArrowLeft' ? -1 : 1))]);
        }
        if (!e.repeat && e.key.toLowerCase() === 'm') $('volume').click();
      },
      { signal },
    );
    $('expand').hidden = !picture.requestFullscreen;
    $('expand').addEventListener(
      'click',
      async () => {
        try {
          if (document.fullscreenElement) await document.exitFullscreen();
          else await picture.requestFullscreen();
        } catch {
          if (!signal.aborted) $('expand').hidden = true;
        }
      },
      { signal },
    );
    const updateFullscreen = () => {
      setIcon($('expand'), document.fullscreenElement ? 'minimize' : 'maximize');
      $('expand').ariaLabel = $('expand').title = document.fullscreenElement
        ? 'Exit full screen'
        : 'Full screen';
    };
    updateFullscreen();
    document.addEventListener('fullscreenchange', updateFullscreen, { signal });
    $('take').addEventListener(
      'click',
      () => {
        panel.close();
        savePanel();
      },
      { signal },
    );
  }
  const suspend = () => {
    if (playing) pause();
    releaseAudio();
    if (panel.open) updateVolume();
  };
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) suspend();
    },
    { signal },
  );
  window.addEventListener('pagehide', suspend, { signal });
  const closePlayer = () => {
    session?.abort();
    session = undefined;
    playing = false;
    seeking = false;
    releaseAudio();
    clearTimeout(uiTimer);
    cancelAnimationFrame(animation);
    if (document.fullscreenElement === picture) document.exitFullscreen().catch(() => {});
    canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
  };
  panel.addEventListener(
    'close',
    () => {
      if (!panel.open) closePlayer();
    },
    { signal },
  );
  signal.addEventListener('abort', closePlayer, { once: true });
  signal.addEventListener('abort', tactileSynth.release, { once: true });
}
