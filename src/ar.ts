import { playControls, playOverlay } from './arPlay';
import { trackCard } from './arCamera';
import type { CardView } from './arPortal';

type Mode = 'entry' | 'ready' | 'pending' | 'camera' | 'model' | 'error' | 'static' | 'space' | 'overlay';
type Experience = 'camera' | 'model' | 'space' | 'overlay' | 'hands';
const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const stage = el('stage'),
  scene = el('scene'),
  entry = el('entry');
const input = el<HTMLInputElement>('input'),
  portrait = el<HTMLCanvasElement>('portrait');
const video = stage.querySelector('video')!;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let kin: Kin | undefined;
let privateMove = 0;
let session: AbortController | undefined;
let supportsSpace = false,
  showAlternative = false;
let retry: Experience = 'camera';
let launcher = 'inspect';

function choices() {
  const mode = document.body.dataset.mode;
  el('place').hidden = mode !== 'ready' || !supportsSpace;
  el('cameraPlay').hidden = mode !== 'ready' || (supportsSpace && !showAlternative);
  el('more').hidden = mode === 'static';
  if (privateMove) {
    el('hint').textContent = supportsSpace
      ? 'Place your Kin, then tap your move to play it.'
      : 'Start camera play, then tap your move. Your Kin follows the screen.';
    return;
  }
  el('hint').textContent = supportsSpace
    ? 'Pick a spot on a table or floor. Tap to play, jump and dance. No card needed.'
    : 'Play, jump and dance on camera. Your Kin follows the screen. No card needed.';
}

async function checkSupport() {
  try {
    supportsSpace = !!(window.isSecureContext && (await navigator.xr?.isSessionSupported('immersive-ar')));
  } catch {
    supportsSpace = false;
  }
  choices();
}

function show(mode: Mode, problem = '') {
  document.body.dataset.mode = mode;
  stage.hidden = !['pending', 'camera', 'model', 'space', 'overlay'].includes(mode);
  el('welcome').hidden = !stage.hidden;
  el('intro').hidden = el('change').hidden = mode === 'entry';
  entry.hidden = mode !== 'entry';
  video.hidden = mode === 'model' || mode === 'space';
  el('problem').hidden = !problem;
  el('problem').textContent = problem;
  el('hint').hidden = el('inspect').hidden = mode === 'static';
  el('retry').hidden = mode !== 'static' && mode !== 'error';
  choices();
}

function clearSession() {
  session?.abort();
  session = undefined;
  video.pause();
  video.srcObject = null;
  scene.replaceChildren();
  scene.hidden = false;
  scene.style.removeProperty('opacity');
  scene.removeAttribute('aria-label');
  scene.removeAttribute('tabindex');
  window.disposeKin?.();
}

function exit() {
  if (document.body.dataset.mode === 'space' && stage.dataset.spatial !== 'placed') showAlternative = true;
  clearSession();
  show('ready');
  el(launcher).focus({ preventScroll: true });
}

function noGraphics() {
  clearSession();
  show('static', 'This view needs WebGL 2. Try again or open the card in another browser.');
  el('retry').focus({ preventScroll: true });
}

function open(k?: Kin) {
  clearSession();
  kin = k;
  showAlternative = false;
  const sample = k ?? arCode('ABRMSA')!;
  const { name, tone, key } = sample;
  document.title = (k ? name + ' · ' : '') + 'Holo AR | Keykin';
  el('name').textContent = name;
  el('code').textContent = kinCode(sample);
  el('identity').textContent = name + ' · ' + kinCode(sample);
  el('hue').textContent = hues[tone].toUpperCase();
  el('sleeve').style.setProperty('--tone', swatch[tone]);
  el('release').textContent = 'Release ' + name;
  el('invalid').hidden = !!k || (!location.hash && !location.search);
  input.value = '';
  show(k ? 'ready' : 'entry');
  el('fallback').hidden = true;
  portrait.hidden = false;
  try {
    if (!window.kinView) bootKin();
    el('symbol').textContent = window.kinSymbol(key);
    const image = kinView(sample, { w: 880, h: 880, launch: true, t: 1.2, yaw: -0.08, pitch: 0.03 });
    const ctx = portrait.getContext('2d')!;
    ctx.clearRect(0, 0, 880, 880);
    ctx.drawImage(image, 0, 0);
  } catch {
    portrait.hidden = true;
    el('fallback').hidden = false;
    el('fallback').textContent = name;
    if (k) noGraphics();
  }
}

function loadLink() {
  privateMove = 0;
  document.body.removeAttribute('data-personal');
  open(location.search ? undefined : arHash(location.hash));
}

function describe(text: string) {
  if (el('guidance').textContent !== text) el('guidance').textContent = text;
}

// The camera-free stage uses the same glass and IK sequence. Drag the print
// around its QR centre instead of spinning a flat rendering of the character.
function virtualCard(k: Kin, signal: AbortSignal) {
  const print = document.createElement('canvas');
  print.width = 1080;
  print.height = 1512;
  drawArFrame(print.getContext('2d')!, k, '3D');
  let yaw = -0.22,
    pitch = 0.06;
  const tilt = (x: number, y: number) => {
    yaw = Math.max(-1.18, Math.min(1.18, yaw + x));
    pitch = Math.max(-0.85, Math.min(0.85, pitch + y));
  };
  scene.tabIndex = 0;
  scene.setAttribute('aria-label', 'Rotate the card by dragging or using the arrow keys');
  let x = 0,
    y = 0;
  scene.addEventListener(
    'pointerdown',
    (e) => {
      scene.setPointerCapture(e.pointerId);
      x = e.clientX;
      y = e.clientY;
    },
    { signal },
  );
  scene.addEventListener(
    'pointermove',
    (e) => {
      if (!scene.hasPointerCapture(e.pointerId)) return;
      tilt((e.clientX - x) / 155, (e.clientY - y) / 190);
      x = e.clientX;
      y = e.clientY;
    },
    { signal },
  );
  scene.addEventListener(
    'keydown',
    (e) => {
      if (!e.key.startsWith('Arrow')) return;
      e.preventDefault();
      tilt(
        e.key === 'ArrowLeft' ? -0.12 : e.key === 'ArrowRight' ? 0.12 : 0,
        e.key === 'ArrowUp' ? -0.12 : e.key === 'ArrowDown' ? 0.12 : 0,
      );
    },
    { signal },
  );
  const geometry = arGeometry(37);
  return () => {
    const width = scene.clientWidth,
      height = scene.clientHeight;
    const pixelRatio = Math.min(devicePixelRatio, 1440 / Math.max(width, height));
    const w = Math.max(1, Math.round(width * pixelRatio)),
      h = Math.max(1, Math.round(height * pixelRatio));
    const x = pitch / 2,
      y = yaw / 2;
    const card: Omit<CardView, 'knockAge' | 'lift'> = {
      position: [0, 0, -Math.max(5.2, (3.95 * h) / w)],
      quaternion: [sin(x) * cos(y), cos(x) * sin(y), -sin(x) * sin(y), cos(x) * cos(y)],
      fov: 43,
      geometry,
      print,
    };
    return { w, h, card, opacity: 1 };
  };
}

function animate(k: Kin, signal: AbortSignal, camera: boolean) {
  const sample = camera ? trackCard(video, k, signal, cameraError) : virtualCard(k, signal);
  const release = el('release'),
    replay = el('again');
  let previousStill = '';
  let elapsed = 0,
    releasedAt = Infinity,
    previous = performance.now(),
    raf = 0;
  const reset = () => {
    previousStill = '';
    elapsed = 0;
    releasedAt = Infinity;
    stage.dataset.released = 'false';
  };
  reset();
  release.addEventListener(
    'click',
    () => {
      releasedAt = elapsed;
      stage.dataset.released = 'true';
      release.hidden = true;
    },
    { signal },
  );
  replay.addEventListener('click', reset, { signal });
  signal.addEventListener('abort', () => cancelAnimationFrame(raf), { once: true });

  function frame(now: number) {
    if (signal.aborted) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.2, Math.max(0, now - previous) / 1000);
    previous = now;
    const calm = reduced.matches;
    const view = sample(now, calm);
    const tracked = view?.opacity === 1;
    if (stage.dataset.tracked !== String(tracked)) stage.dataset.tracked = String(tracked);
    const released = Number.isFinite(releasedAt);
    release.hidden = released || !tracked || (!calm && elapsed < 2.05);
    replay.hidden = !released || !tracked || (!calm && elapsed - releasedAt < 2.25);
    describe(!tracked ? 'Point at the same QR code' : camera ? '' : 'Drag to turn the card');
    if (!view) {
      previousStill = '';
      if (!scene.hidden) scene.hidden = true;
      return;
    }
    if (scene.hidden) scene.hidden = false;
    scene.style.opacity = String(view.opacity);
    // A reduced-motion still needs a redraw only when the pose, viewport or
    // phase changes. The detector continues independently of this GPU work.
    const still = calm
      ? [view.w, view.h, view.card.geometry.symbol, view.card.position, view.card.quaternion, released].join()
      : '';
    if (still && still === previousStill) return;
    previousStill = still;
    if (tracked) elapsed += dt;
    const age = calm ? 2.3 : elapsed;
    const out = !released ? 0 : calm ? 4 : elapsed - releasedAt;
    // Cock the wrist before each impact. A negative age is the wind-up.
    const knockAge = calm || released || age < 1.14 ? 1 : age - (age < 1.67 ? 1.42 : 1.92);
    const rise = Math.min(1, Math.max(0, (out - 0.12) / 0.86));
    const lift =
      rise * rise * (3 - 2 * rise) + (!calm && released ? 0.027 * sin((out - 0.98) * 4 * k.tempo) * rise : 0);
    const intro = out < 0.24;
    const act = intro ? 'glass' : out < 1.12 ? 'release' : 'hello';
    const actAge = intro
      ? 1.85 + Math.min(2, age * 1.27) - out * 4.25
      : act === 'release'
        ? out - 0.24
        : Math.min(3, out + 0.6);
    try {
      const canvas = kinView(k, {
        w: view.w,
        h: view.h,
        t: age,
        live: true,
        yaw: 0.1,
        act,
        actAge,
        variant: act === 'release' ? 1 : 0,
        card: { ...view.card, knockAge, lift },
      });
      if (canvas.parentElement !== scene) {
        canvas.id = 'model';
        scene.replaceChildren(canvas);
      }
    } catch {
      noGraphics();
    }
  }
  raf = requestAnimationFrame(frame);
}

function cameraError() {
  clearSession();
  show('error', 'Camera unavailable. Allow camera access on a secure connection, then try again.');
  el('retry').focus();
}

async function placeInSpace(k: Kin, signal: AbortSignal) {
  function failed() {
    if (signal.aborted) return;
    clearSession();
    showAlternative = true;
    show(
      'ready',
      'Surface tracking unavailable. Open in Chrome and check AR access, or choose Play on camera.',
    );
    el('cameraPlay').focus();
  }
  try {
    // Preserve user activation. The device owns the immersive camera and
    // projects the real world behind a transparent DOM overlay.
    const xr = await navigator.xr!.requestSession('immersive-ar', {
      requiredFeatures: ['hit-test', 'dom-overlay'],
      optionalFeatures: ['anchors'],
      domOverlay: { root: stage },
    });
    let ended = false;
    const stop = () => {
      if (ended) return;
      ended = true;
      void xr.end().catch(() => {});
    };
    if (signal.aborted) return stop();
    signal.addEventListener('abort', stop, { once: true });
    xr.addEventListener(
      'end',
      () => {
        ended = true;
        if (!signal.aborted) exit();
      },
      { signal },
    );
    xr.addEventListener(
      'visibilitychange',
      () => {
        if (xr.visibilityState === 'hidden') exit();
      },
      { signal },
    );
    if (document.hidden) return exit();
    if (!xr.domOverlayState) return failed();
    show('space');
    const controls = playControls(signal, true, false, privateMove);
    await window.startKinSpace(xr, k, { ...controls, failed });
  } catch {
    failed();
  }
}

async function begin(experience: Experience) {
  if (!kin || session || document.hidden) return;
  retry = experience;
  launcher = { camera: 'start', model: 'inspect', space: 'place', overlay: 'cameraPlay', hands: 'gestures' }[
    experience
  ];
  session = new AbortController();
  const { signal } = session;
  stage.dataset.tracked = stage.dataset.released = 'false';
  el('release').hidden = el('again').hidden = true;
  const camera = experience !== 'model';
  describe(camera ? 'Waiting for camera access…' : 'Drag to turn the card');
  show(camera ? 'pending' : 'model');
  el('exit').focus();
  if (experience === 'space') return placeInSpace(kin, signal);
  if (camera) {
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) return cameraError();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      const stop = () => stream.getTracks().forEach((track) => track.stop());
      if (signal.aborted) return stop();
      if (document.hidden) {
        stop();
        return exit();
      }
      signal.addEventListener('abort', stop, { once: true });
      for (const track of stream.getVideoTracks()) track.addEventListener('ended', cameraError, { signal });
      video.muted = true;
      video.srcObject = stream;
      await video.play();
      if (signal.aborted) return;
      if (experience === 'overlay' || experience === 'hands') {
        show('overlay');
        playOverlay(kin, experience === 'hands', signal, noGraphics, privateMove);
        return;
      }
      show('camera');
      describe('Point at the same QR code');
    } catch {
      if (!signal.aborted) cameraError();
      return;
    }
  }
  try {
    animate(kin, signal, camera);
  } catch {
    if (camera) cameraError();
    else noGraphics();
  }
}

entry.addEventListener('submit', (event) => {
  event.preventDefault();
  const k = arCode(input.value);
  if (!k) {
    el('invalid').hidden = false;
    input.focus();
    return;
  }
  history.replaceState(null, '', location.pathname + '#kin=' + kinCode(k).replace('-', ''));
  open(k);
  el(supportsSpace ? 'place' : 'cameraPlay').focus();
});
el('place').onclick = () => void begin('space');
el('cameraPlay').onclick = () => void begin('overlay');
el('gestures').onclick = () => void begin('hands');
el('start').onclick = () => void begin('camera');
el('inspect').onclick = () => void begin('model');
el('retry').onclick = () => (document.body.dataset.mode === 'static' ? open(kin) : void begin(retry));
el('exit').onclick = exit;
el('change').onclick = () => {
  history.replaceState(null, '', location.pathname);
  loadLink();
  input.focus();
};
window.addEventListener('hashchange', loadLink);
window.addEventListener('kin:contextlost', noGraphics);
window.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !session) return;
  if (!el('guide').hidden) el('closeGuide').click();
  else exit();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && session) exit();
});
window.addEventListener('pagehide', () => {
  if (session) exit();
  else clearSession();
});
loadLink();
// Accept a single playback instruction from the Studio that owns this frame.
// Standalone AR (including a QR or copied address) never reads a collection.
if (window.parent !== window) {
  window.addEventListener('message', (event: MessageEvent) => {
    if (!kin || privateMove || session || event.source !== parent || event.origin !== location.origin) return;
    if (
      event.data?.type !== 'keykin.move' ||
      !Number.isInteger(event.data.id) ||
      event.data.id < 1 ||
      event.data.id > 60
    )
      return;
    privateMove = event.data.id;
    document.body.dataset.personal = 'true';
    choices();
  });
}
void checkSupport();
