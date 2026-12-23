import { onScreen, PlayMotion, touchPlay, type Trick } from './arMotion';
import { watchHands } from './arHands';

const get = (id: string) => document.getElementById(id)!;
const actions = ['dance', 'jump', 'spin'] as const;
type Phase = 'search' | 'ready' | 'placed' | 'lost';
const touchHint = 'Tap to boop · Drag to turn · Pinch to resize';
const handHint = 'Show a peace sign to dance · Tap Help for more';

export function playControls(signal: AbortSignal, spatial: boolean, hands: boolean, moveId = 0) {
  const selected = get('myMove');
  const month = Math.ceil(moveId / 5),
    level = ((moveId - 1) % 5) + 1;
  let playing = false;
  const stage = get('stage'),
    surface = get('playTouch'),
    guide = get('guide');
  const actionsBar = get('tricks'),
    move = get('move'),
    drop = get('drop'),
    help = get('how');
  const guidance = get('guidance');
  let phase: Phase | undefined;
  let pending: 'place' | 'move' | undefined;
  const announce = (action: Trick) => {
    if (playing) {
      playing = false;
      selected.setAttribute('aria-pressed', 'false');
    }
    stage.dataset.action = action;
    for (const name of actions) get(name).dataset.active = String(name === action);
  };
  const motion = new PlayMotion(announce);
  if (moveId) {
    selected.textContent = moveTitle(month, level);
    selected.setAttribute('aria-pressed', 'false');
    selected.addEventListener(
      'click',
      () => {
        const play = !playing;
        motion.perform('idle');
        if (play) {
          playing = true;
          stage.dataset.action = 'routine';
          selected.setAttribute('aria-pressed', 'true');
        }
      },
      { signal },
    );
  }
  const status = (value: Phase) => {
    if (signal.aborted || value === phase) return;
    const prior = phase;
    phase = value;
    if (spatial) stage.dataset.spatial = value;
    selected.hidden = !moveId || value !== 'placed';
    drop.hidden = value !== 'ready';
    move.hidden = !spatial || (value !== 'placed' && value !== 'lost');
    actionsBar.hidden = value !== 'placed' && move.hidden;
    for (const name of actions) get(name).hidden = value !== 'placed';
    if (value === 'placed') {
      if (prior !== 'lost') motion.reset();
      guidance.textContent = hands ? 'Loading hand gestures…' : touchHint;
    } else {
      motion.pause();
      guidance.textContent =
        value === 'ready'
          ? 'Tap to place your Kin on the ring'
          : value === 'lost'
            ? 'Look back at the surface or choose Move'
            : 'Move slowly over a well-lit table or floor';
    }
  };
  const tap = () => {
    if (phase === 'ready') pending = 'place';
    else if (phase === 'placed') motion.perform('boop');
  };
  surface.hidden = false;
  get('screenNote').hidden = spatial;
  help.hidden = !hands;
  status(spatial ? 'search' : 'placed');
  touchPlay(surface, motion, tap, signal);
  // A DOM tap must not also send an XR select to the space behind a button.
  stage.addEventListener('beforexrselect', (e) => e.preventDefault(), { signal });
  drop.addEventListener('click', tap, { signal });
  move.addEventListener(
    'click',
    () => {
      pending = 'move';
    },
    { signal },
  );
  for (const name of actions) get(name).addEventListener('click', () => motion.perform(name), { signal });

  function showHelp(visible: boolean) {
    guide.hidden = !visible;
    help.setAttribute('aria-expanded', String(visible));
    if (visible) get('closeGuide').focus();
    else help.focus();
  }
  help.addEventListener('click', () => showHelp(!!guide.hidden), { signal });
  get('closeGuide').addEventListener('click', () => showHelp(false), { signal });

  signal.addEventListener(
    'abort',
    () => {
      surface.hidden = drop.hidden = actionsBar.hidden = guide.hidden = get('screenNote').hidden = true;
      help.setAttribute('aria-expanded', 'false');
      selected.hidden = true;
      selected.textContent = '';
      selected.removeAttribute('aria-pressed');
      delete stage.dataset.spatial;
      delete stage.dataset.action;
    },
    { once: true },
  );

  if (hands) {
    const unavailable = () => {
      guidance.textContent = 'Hand gestures unavailable. Use the touch controls.';
      help.hidden = guide.hidden = true;
    };
    try {
      watchHands(stage.querySelector('video')!, signal, (event) => {
        if (signal.aborted) return;
        if (event.type === 'failed') return unavailable();
        if (event.type === 'ready' || event.type === 'empty') guidance.textContent = handHint;
        if (!guide.hidden) return;
        if (event.type === 'action') {
          const feedback = {
            hello: 'Open palm · Hello!',
            dance: 'Peace sign · Dance',
            jump: 'Point up · Jump',
            spin: 'Thumbs up · Spin',
            stop: 'Fist · Stop',
          };
          guidance.textContent = feedback[event.action];
          motion.perform(event.action === 'stop' ? 'idle' : event.action);
        }
        if (event.type === 'pinch') {
          const video = stage.querySelector('video')!;
          if (!video.videoWidth || !video.videoHeight || !stage.clientWidth || !stage.clientHeight) return;
          const { x, y } = onScreen(
            event.x,
            event.y,
            stage.clientWidth,
            stage.clientHeight,
            video.videoWidth,
            video.videoHeight,
          );
          motion.x += 0.62 * (x - motion.x);
          motion.y += 0.62 * (y - motion.y);
          motion.interact();
          guidance.textContent = 'Pinch · Move';
        }
      });
    } catch {
      unavailable();
    }
  }

  return {
    status,
    signal,
    command() {
      const value = pending;
      pending = undefined;
      return value;
    },
    sample(now: number) {
      // Sample the same joints and timing as the collection replay while
      // preserving the user's AR transform and the original ground anchor.
      if (playing) motion.interact();
      const options = motion.sample(now, reduced.matches);
      if (!playing) return options;
      if (motion.elapsed >= moveDuration(month, level)) {
        motion.perform('idle');
        return options;
      }
      const pose = sampleMove(month, level, reduced.matches ? 0.42 : motion.elapsed);
      return { ...pose, play: options.play };
    },
  };
}

const reduced = matchMedia('(prefers-reduced-motion: reduce)');

// Unlike WebXR, this explicit fallback draws over a regular video and follows
// the viewport. It never tries to infer a surface from camera orientation.
export function playOverlay(k: Kin, hands: boolean, signal: AbortSignal, failed: () => void, moveId = 0) {
  const controls = playControls(signal, false, hands, moveId);
  const scene = get('scene');
  let raf = 0,
    previous = '';
  function draw(now: number) {
    if (signal.aborted) return;
    raf = requestAnimationFrame(draw);
    const width = scene.clientWidth,
      height = scene.clientHeight;
    if (!width || !height) return;
    const ratio = Math.min(devicePixelRatio, 1280 / Math.max(width, height));
    const options = controls.sample(now);
    options.w = Math.round(width * ratio);
    options.h = Math.round(height * ratio);
    const still = reduced.matches ? JSON.stringify(options) : '';
    if (still && previous === still) return;
    previous = still;
    try {
      const canvas = kinView(k, options);
      if (canvas.parentElement !== scene) {
        canvas.id = 'model';
        scene.replaceChildren(canvas);
      }
    } catch {
      failed();
    }
  }
  raf = requestAnimationFrame(draw);
  signal.addEventListener('abort', () => cancelAnimationFrame(raf), { once: true });
}
