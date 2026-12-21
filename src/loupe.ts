// Keep the wireframe on a detached canvas. Pointer movement only resamples
// this texture. No scene cloning or extra WebGL contexts are needed.
const blueprint = document.createElement('canvas');
let lensLocked = false,
  spaceHeld = false;
let lensX = 0.43,
  lensY = 0.4,
  lensDirty = true;
const inspecting = () => lensLocked || spaceHeld;

function updateLens() {
  const active = inspecting();
  $('xray').setAttribute('aria-pressed', String(active));
  $('figure3d').classList.toggle('inspecting', active);
  if (!active) {
    $('loupe').hidden = true;
    $('loupe').width = 360;
    blueprint.width = blueprint.height = 0;
    window.releaseKinInspection?.();
  }
  changed = lensDirty = true;
}
function resetLens() {
  spaceHeld = lensLocked = false;
  lensX = 0.43;
  lensY = 0.4;
  updateLens();
}
function positionLens(e: PointerEvent) {
  const r = $('figure3d').getBoundingClientRect();
  if (!r.width) return;
  lensX = clamp01((e.clientX - r.left) / r.width);
  lensY = clamp01((e.clientY - r.top) / r.height);
  lensDirty = true;
}
function setupLoupe() {
  const { signal } = pageLife;
  const key = $('xray'),
    f = $('figure3d');
  key.onclick = () => {
    lensLocked = !lensLocked;
    // A click on the control starts over the visor, even if the pointer
    // just crossed the edge of the canvas on its way to the switch.
    if (lensLocked && !spaceHeld) {
      lensX = 0.43;
      lensY = 0.4;
    }
    updateLens();
  };
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.defaultPrevented || e.isComposing || document.querySelector('dialog[open]')) return;
      if (e.key === 'Escape' && inspecting()) return resetLens();
      if (
        e.code !== 'Space' ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        noGpu ||
        !inView ||
        (e.target !== f && !f.matches(':hover')) ||
        (e.target instanceof Element &&
          e.target.closest('a,button,input,textarea,select,summary,[contenteditable]'))
      )
        return;
      e.preventDefault();
      if (!e.repeat) {
        spaceHeld = true;
        updateLens();
      }
    },
    { signal },
  );
  const release = () => {
    if (spaceHeld) {
      spaceHeld = false;
      updateLens();
    }
  };
  window.addEventListener(
    'keyup',
    (e) => {
      if (e.code === 'Space') release();
    },
    { signal },
  );
  window.addEventListener('blur', release, { signal });
  f.addEventListener('kin:pause', release, { signal });
  window.addEventListener(
    'scroll',
    () => {
      lensDirty = true;
    },
    { passive: true, signal },
  );
  f.addEventListener(
    'pointermove',
    (event) => {
      if (event.isPrimary && (inspecting() || event.pointerType !== 'touch')) positionLens(event);
    },
    { signal },
  );
}

// Text follows the bezel. No dates, usernames or session totals on this layer.
function drawLoupe(k: Kin, rect: DOMRect) {
  const glass = $('loupe');
  if (!inspecting() || !blueprint.width || rect.bottom < 0 || rect.top > innerHeight) {
    glass.hidden = true;
    return;
  }
  if (!lensDirty && !glass.hidden) return;
  lensDirty = false;
  const x = max(91, min(innerWidth - 91, rect.left + lensX * rect.width));
  const y = max(91, min(innerHeight - 91, rect.top + lensY * rect.height));
  glass.hidden = false;
  glass.style.transform = 'translate3d(' + (x - 90) + 'px,' + (y - 90) + 'px,0)';
  const c = canvasContext(glass);
  c.setTransform(2, 0, 0, 2, 180, 180);
  const circle = (r: number, fill: string) => {
    c.fillStyle = fill;
    c.beginPath();
    c.arc(0, 0, r, 0, tau);
    c.fill();
  };
  circle(90, '#11152c');
  circle(88, '#303958');
  circle(86, '#101933');
  circle(70, '#83dfff');
  circle(69, '#10277a');
  c.save();
  c.clip();
  c.drawImage(blueprint, rect.left - x, rect.top - y, rect.width, rect.height);
  for (let i = -68; i <= 68; i += 4) {
    c.fillStyle = i % 16 ? '#07174536' : '#6ac8ff54';
    c.fillRect(-70, i, 140, 0.7);
    if (!(i % 16)) c.fillRect(i, -70, 0.7, 140);
  }
  for (let i = 0; i < 4; i++) {
    c.fillStyle = '#eaffff';
    c.fillRect(5, -0.55, 6, 1.1);
    c.fillRect(62, -0.55, 7, 1.1);
    c.rotate(tau / 4);
  }
  c.restore();
  const engrave = (text: string, top: boolean) => {
    c.save();
    c.fillStyle = top ? '#fffdf2' : '#78f6f3';
    c.font = '11px Type, monospace';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const step = (top ? 1 : -1) * 0.103;
    c.rotate((-step * (text.length - 1)) / 2);
    for (const ch of text) {
      c.fillText(ch, 0, top ? -78 : 78);
      c.rotate(step);
    }
    c.restore();
  };
  engrave(k.name.toUpperCase() + ' • ' + hues[k.tone].toUpperCase() + ' • ' + window.kinSymbol(k.key), true);
  engrave(Math.round(k.tempo * 120) + ' BPM • ' + (stepped ? '12' : '60') + ' FPS', false);
  c.fillStyle = swatch[k.tone];
  for (const d of [-1, 1]) c.fillRect(d * 78 - 3, -1, 6, 2);
}
