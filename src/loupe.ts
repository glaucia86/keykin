// The source is an offscreen exposure of the live rig. All sampling points
// arrive from the same model/camera matrices as that exposure. A stationary
// pointer stays latched to its chosen joint, including during a spin.
const blueprint = document.createElement('canvas');
const scanParts: BodyRegion[] = ['head', 'eyes', 'chest', 'belly', 'arms', 'legs', 'usb'];
const scanLabels = [
  'Processor',
  'Optical sensor',
  'Pulse core',
  'Power cell',
  'Servo',
  'Suspension',
  'USB signal',
];
const hiddenParts = [
  'Heart battery',
  'Nova star',
  'Pocket reef',
  'Hot processor',
  'Tiny terminal',
  'Loose screw',
];
const secretAt: BodyRegion[] = ['chest', 'chest', 'belly', 'head', 'head', 'arms'];
let lensLocked = false,
  spaceHeld = false;
let lensX = 0.43,
  lensY = 0.4,
  lensDirty = true;
const inspecting = () => lensLocked || spaceHeld;
let samples: BodyPoint[] = [];
let region: BodyRegion | undefined;
let limb = 0,
  enteredAt = 0,
  pulsePhase = 0,
  repeated = false;
let scannerOn = false;
const readout = document.createElement('div');
const sweep = document.createElement('div');
const hint = document.createElement('span');
let hudWidth = 0;

function scanOptions(): KinViewOptions {
  if (!inspecting()) return {};
  return {
    scan: {
      part: region,
      side: limb,
      age:
        region === 'chest' && !frozen
          ? (tactileSynth.heartbeat() ?? max(0, artTime - enteredAt))
          : max(0, artTime - enteredAt),
      repeat: repeated,
      economy: quality >= 2 || slowFrames >= 6,
    },
    anatomy(points, phase) {
      pulsePhase = phase;
      samples = points;
      followJoint();
    },
  };
}
function followJoint() {
  if (!region) return;
  const sample =
    samples.find((p) => p.part === region && p.side === limb) ?? samples.find((p) => p.part === region);
  if (!sample) return;
  lensX = sample.x;
  lensY = sample.y;
}
function chooseJoint(part?: BodyRegion, side = 0, audible = true) {
  if (region !== part || limb !== side) {
    changed = true;
    if (region === 'chest') tactileSynth.silence('scan');
    enteredAt = artTime;
    if (part && audible)
      labSound('scan-' + part, 2 * (samples.find((p) => p.part === part && p.side === side)?.x ?? lensX) - 1);
  }
  region = part;
  limb = side;
  followJoint();
  lensDirty = true;
}
function sampleAt(x: number, y: number) {
  lensX = clamp01(x);
  lensY = clamp01(y);
  let closest: BodyPoint | undefined;
  let cost = 0.145;
  for (const point of samples) {
    const distance = Math.hypot(point.x - x, point.y - y);
    // Sub-pixel ties favor the point closer to the camera.
    const score = distance + point.z * 0.004;
    if (score < cost) {
      cost = score;
      closest = point;
    }
  }
  chooseJoint(closest?.part, closest?.side);
}

function updateLens(immediate = false) {
  const active = inspecting();
  const glass = $('loupe');
  const f = $('figure3d');
  $('xray').setAttribute('aria-pressed', String(active));
  f.classList.toggle('inspecting', active);
  if (active !== scannerOn) {
    scannerOn = active;
    if (active) stopPerformance();
    for (const a of glass.getAnimations()) a.cancel();
    labSound(active ? 'scan-on' : 'scan-off');
    if (active) {
      repeated = rememberKin('scan') > 1;
      f.after(sweep);
      sweep.hidden = false;
      chooseJoint('eyes', -1, false);
    } else {
      sweep.hidden = true;
      readout.hidden = true;
      const shut = () => {
        if (inspecting()) return;
        glass.hidden = true;
        glass.width = 360;
      };
      if (immediate || reduceMotion.matches || frozen || glass.hidden) shut();
      else {
        const drain = glass.animate(
          [
            { opacity: 1, scale: '1' },
            { opacity: 0.9, scale: '1 .07', offset: 0.57 },
            { opacity: 0, scale: '.1 .02' },
          ],
          { duration: 245, easing: 'ease-out' },
        );
        drain.onfinish = shut;
      }
      region = undefined;
      samples = [];
      blueprint.width = blueprint.height = 0;
      window.releaseKinInspection?.();
    }
  }
  changed = lensDirty = true;
}
function resetLens() {
  spaceHeld = lensLocked = false;
  lensX = 0.43;
  lensY = 0.4;
  updateLens(true);
}
function positionLens(e: PointerEvent) {
  const r = $('figure3d').getBoundingClientRect();
  if (!r.width || !inspecting()) return;
  sampleAt((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
}
function setupLoupe() {
  const { signal } = pageLife;
  const key = $('xray'),
    f = $('figure3d');
  readout.id = 'scannerReadout';
  readout.hidden = true;
  readout.setAttribute('role', 'status');
  readout.setAttribute('aria-atomic', 'true');
  $('loupe').after(readout);
  hint.id = 'scannerHint';
  hint.textContent =
    'Drag across the toy or use 1 through 7 to scan. Up and Down cycle parts. Left and Right turn the toy. Escape closes X-Ray.';
  hint.className = 'srOnly';
  document.body.append(hint);
  key.setAttribute('aria-describedby', hint.id);
  f.setAttribute('aria-describedby', hint.id);
  sweep.className = 'scanSweep';
  sweep.setAttribute('aria-hidden', 'true');
  key.onclick = () => {
    lensLocked = !lensLocked;
    updateLens();
  };
  window.addEventListener(
    'keydown',
    (e) => {
      if (
        e.defaultPrevented ||
        e.isComposing ||
        document.querySelector('dialog[open]') ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        noGpu
      )
        return;
      if (e.key === 'Escape' && inspecting()) return resetLens();
      if (!inView) return;
      if (inspecting() && (e.target === f || e.target === key)) {
        const delta = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp');
        const move = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft');
        if (e.shiftKey && (delta || move)) {
          e.preventDefault();
          sampleAt(lensX + 0.09 * move, lensY + 0.09 * delta);
          return;
        }
        if (move && e.target === key) {
          e.preventDefault();
          az += 0.21 * move;
          changed = true;
          return;
        }
        if (delta || /^[1-7]$/.test(e.key)) {
          e.preventDefault();
          const i = delta ? ((region ? scanParts.indexOf(region) : 0) + delta + 7) % 7 : Number(e.key) - 1;
          const part = scanParts[i];
          const side = ['arms', 'legs', 'eyes'].includes(part) ? (region === part ? -limb : -1) : 0;
          chooseJoint(part, side);
          return;
        }
      }
      if (
        e.code !== 'Space' ||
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
    { signal, capture: true },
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
  f.addEventListener(
    'kin:pause',
    () => {
      release();
      sweep.hidden = true;
    },
    { signal },
  );
  window.addEventListener(
    'scroll',
    () => {
      lensDirty = true;
    },
    { passive: true, signal },
  );
  f.addEventListener(
    'pointermove',
    (e) => {
      if (e.isPrimary && inspecting()) positionLens(e);
    },
    { signal },
  );
}

// Animated schematics are clipped to the bezel. They use the same projected
// center as the live component. Only the highlighted joint is enlarged.
function component(c: CanvasRenderingContext2D, part: BodyRegion, id: number) {
  const t = motionClock(artTime),
    special = part === secretAt[id];
  const ice = '#8bffed',
    red = '#ff7398',
    gold = '#ffcf6b',
    ink = '#0b1735';
  const beat = pow(max(0, cos(pulsePhase * tau)), 5);
  c.save();
  c.lineWidth = 2;
  c.lineCap = c.lineJoin = 'round';
  const line = (pts: number[], color = ice, width = 2) => {
    c.beginPath();
    for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  };
  const block = (x: number, y: number, w: number, h: number, fill: string, r = 2, stroke = '') => {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fillStyle = fill;
    c.fill();
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = 1.7;
      c.stroke();
    }
  };
  const dot = (x: number, y: number, r: number, color: string) => {
    c.beginPath();
    c.arc(x, y, r, 0, tau);
    c.fillStyle = color;
    c.fill();
  };
  const ring = (x: number, y: number, r: number, color: string, width: number) => {
    c.beginPath();
    c.arc(x, y, r, 0, tau);
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
  };
  const heart = () => {
    c.save();
    const scale = 0.88 + 0.2 * beat;
    c.scale(scale, scale);
    c.beginPath();
    c.moveTo(0, 19);
    c.bezierCurveTo(-5, 13, -30, -3, -18, -16);
    c.bezierCurveTo(-12, -22, -4, -19, 0, -12);
    c.bezierCurveTo(4, -19, 12, -22, 18, -16);
    c.bezierCurveTo(30, -3, 5, 13, 0, 19);
    c.fillStyle = red;
    c.fill();
    c.restore();
  };
  c.shadowColor = '#54deeb';
  c.shadowBlur = 5;
  dot(0, 0, 34, '#091938f7');
  ring(0, 0, 32, '#325388', 1.6);
  c.shadowBlur = 0;
  switch (part) {
    case 'head': {
      const hot = special && id === 3;
      const color = hot ? '#ff9143' : ice;
      for (let j = 0; j < 4; j++) {
        for (let i = -2; i < 3; i++) {
          const x = i * 7;
          line([x, -16, x, -25], gold);
          dot(x, -26 + ((t * 2 + i + 3) % 1) * 8, 1.3, '#fff');
        }
        c.rotate(tau / 4);
      }
      block(-20, -20, 40, 40, ink, 5, color);
      if (special && id === 4) {
        c.font = 'bold 9px Type, monospace';
        c.fillStyle = ice;
        const lines = ['> KIN', '> RUN', '> OK_'];
        let cursor = 5 + (Math.floor(t * 8) % 15);
        for (let i = 0; i < 3; i++) c.fillText(lines[i].slice(0, max(0, cursor - i * 5)), -14, -8 + 11 * i);
      } else {
        block(-14, -14, 28, 28, hot ? '#ac274b' : '#1d4377', 3);
        for (let j = 0; j < 3; j++)
          for (let i = 0; i < 3; i++) {
            const pulse = sin(j + i * 2 + t * 7);
            dot(i * 8 - 8, j * 8 - 8, 1.62 + 0.65 * pulse, pulse > 0.16 ? '#fff' : color);
          }
        if (hot)
          for (let i = -1; i <= 1; i++) {
            const x = i * 9;
            line([x, -17, x + 3 * sin(11 * t + i), -25, x, -31, x + 3 * cos(9 * t), -37], gold, 2.6);
          }
      }
      break;
    }
    case 'eyes': {
      ring(0, 0, 25, '#58cffe', 2);
      c.rotate(0.42 * sin(t * 4));
      for (let i = 0; i < 6; i++) {
        line([18, 0, 12, 14, -3, 10], ice, 2.7);
        c.rotate(tau / 6);
      }
      dot(0, 0, 10 + 3 * sin(t * 4), '#1a68a2');
      ring(0, 0, 10 + 3 * sin(t * 4), gold, 1.6);
      dot(3, -3, 3.4, '#fff');
      break;
    }
    case 'chest': {
      for (const sign of [-1, 1]) {
        line([sign * 30, 0, sign * 24, 0, sign * 18, -8, sign * 11, -8], ice);
        dot(sign * 28, 0, 2.7, ice);
      }
      if (special && id === 1) {
        c.save();
        c.rotate(0.17 * sin(t * 4));
        c.beginPath();
        for (let i = 0; i < 10; i++) {
          const a = (tau * i) / 10,
            r = i % 2 ? 11 : 21 + 5 * beat;
          c.lineTo(r * sin(a), -r * cos(a));
        }
        c.closePath();
        c.fillStyle = gold;
        c.fill();
        c.restore();
        dot(-4, -2, 1.6, ink);
        dot(4, -2, 1.6, ink);
      } else {
        heart();
        if (special) {
          block(-10, -6, 20, 11, ink, 2, '#fff');
          block(10, -4, 3, 6, '#fff', 1);
          for (let i = 0; i < 3; i++) block(-8 + i * 5.7, -3.5, 4, 6, beat > i * 0.26 ? gold : ice, 0.7);
        } else line([-19, 1, -7, 1, -4, -5, 0, 6, 4, -2, 8, 1, 18, 1], '#fff');
      }
      break;
    }
    case 'belly': {
      block(-24, -15, 48, 30, ink, 6, ice);
      if (special) {
        block(-21, -8, 42, 20, '#124695', 3);
        for (let i = 0; i < 4; i++) dot(-16 + 11 * i, 10 - ((t * 12 + i * 7) % 19), 1.2, ice);
        c.save();
        c.translate(10 * sin(t * 2), 4 * cos(t * 4));
        if (cos(t * 2) < 0) c.scale(-1, 1);
        line([-3, 0, -8, -4, -8, 4, -3, 0], gold);
        c.beginPath();
        c.ellipse(1, 0, 7, 4, 0, 0, tau);
        c.fillStyle = gold;
        c.fill();
        dot(4, -1, 1.3, ink);
        c.restore();
      } else {
        block(24, -6, 4, 12, ice);
        for (let j = 0; j < 5; j++) block(-20 + 8 * j, -11, 6, 22, j < (t * 4) % 6 ? ice : '#294d79');
        line([2, -10, -4, 0, 4, 0, -2, 11], gold, 3);
      }
      break;
    }
    case 'arms': {
      c.save();
      c.rotate(t * 1.59);
      ring(0, 0, 17, ice, 5);
      for (let i = 0; i < 10; i++) {
        block(-3, 18, 6, 7, ice, 1);
        c.rotate(tau / 10);
      }
      c.restore();
      if (special) {
        c.translate(5 * sin(17 * t), 3 * cos(23 * t));
        c.rotate(0.44 * sin(17 * t));
        block(-4, -6, 8, 20, gold, 1);
        for (let j = 0; j < 4; j++) line([-5, j * 4, 5, j * 4 - 3], ink, 1.2);
        block(-9, -12, 18, 8, gold, 2);
      } else {
        c.rotate(t * 1.59);
        ring(0, 0, 8, gold, 3);
        line([-5, 0, 5, 0], ice);
      }
      break;
    }
    case 'legs': {
      const h = 18 + 5 * sin(6 * t);
      block(-13, -h - 4, 26, 5, gold);
      block(-13, h, 26, 5, gold);
      for (let i = 0; i < 5; i++) {
        const y = -h + (i * 2 * h) / 5;
        line([-11, y, 11, y + (2 * h) / 5], ice, 3.6);
        if (i < 4) line([11, y + (2 * h) / 5, -11, y + (2 * h) / 5], '#35659b', 2.9);
      }
      break;
    }
    case 'usb': {
      block(-12, -22, 24, 17, '#355681', 3, ice);
      block(-16, -8, 32, 18, ice, 5);
      for (let i = -1; i <= 1; i++) {
        block(i * 7 - 1.5, -20, 3, 8, gold);
        line([i * 7, 8, i * 7, 24], '#5d96cb');
        dot(i * 7, 24 - ((t * 27 + i * 4 + 14) % 14), 2, gold);
      }
      break;
    }
  }
  c.restore();
}

function drawLoupe(k: Kin, rect: DOMRect) {
  const glass = $('loupe');
  if (!inspecting() || !blueprint.width || rect.bottom < 0 || rect.top > innerHeight) {
    glass.hidden = true;
    return;
  }
  if (!lensDirty && !glass.hidden) return;
  lensDirty = false;
  // On narrow screens the lens may be closer to the edge than its radius.
  // Slide the aperture inward. Preserve the exact sampled point and keep
  // its schematic visible inside the ring, clear of the adjacent controls.
  const scale = min(1, max(0.69, rect.width / 350));
  const radius = 90 * scale;
  const sx = rect.left + lensX * rect.width,
    sy = rect.top + lensY * rect.height;
  const x = max(radius + 2, min(innerWidth - radius - 2, sx));
  const y = max(
    radius + 2,
    min(innerHeight - radius - 2, max(rect.top + radius + 6, min(rect.bottom - radius - 11, sy))),
  );
  const dx = max(-23, min(23, (sx - x) / scale)),
    dy = max(-23, min(23, (sy - y) / scale));
  glass.hidden = false;
  readout.hidden = false;
  glass.style.transform = 'translate3d(' + (x - 90) + 'px,' + (y - 90) + 'px,0) scale(' + scale + ')';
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
  c.drawImage(
    blueprint,
    dx - (lensX * rect.width) / scale,
    dy - (lensY * rect.height) / scale,
    rect.width / scale,
    rect.height / scale,
  );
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
  const id = personality(k);
  const ed = currentEdition();
  const label = region ? scanLabels[scanParts.indexOf(region)] : 'Move to a joint';
  const secret = region === secretAt[id];
  if (region) {
    c.translate(dx, dy);
    component(c, region, id);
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
  engrave(k.name.toUpperCase() + ' • ' + label.toUpperCase(), true);
  engrave(secret ? hiddenParts[id].toUpperCase() : ed.bpm + ' BPM • ' + hues[k.tone].toUpperCase(), false);
  c.fillStyle = swatch[k.tone];
  for (const d of [-1, 1]) c.fillRect(d * 78 - 3, -1, 6, 2);

  const info =
    region === 'head'
      ? ed.serial + ' · Ed. ' + ed.edition
      : region === 'eyes'
        ? (k.eyeColor ? eyeNames[eyePalette.indexOf(k.eyeColor)] : 'Visor') +
          ' · ' +
          ['Slim', 'Round', 'Square'][k.eye]
        : region === 'chest'
          ? ed.bpm + ' BPM · ' + ed.archetype
          : region === 'belly'
            ? hues[k.tone] + ' · ' + ['Satin', 'Dotted', 'Ribbed', 'Woven'][k.texture ?? 0]
            : region === 'usb'
              ? 'Kin Code ' + kinCode(k)
              : region === 'legs'
                ? 'Born ' + ed.born
                : ed.archetype;
  const text = (secret ? label + ' • ' + hiddenParts[id] : label) + '\n' + info + '\nDrag or press 1–7';
  if (readout.textContent !== text) {
    readout.textContent = text;
    hudWidth = readout.offsetWidth;
  }
  readout.dataset.region = region ?? '';
  readout.dataset.secret = secret ? hiddenParts[id] : '';

  // Keep the aperture clear and the face visible. Prefer the horizontal
  // space beside the selected component, then the far end of the bench.
  const left = x - radius - 6 - hudWidth / 2;
  const right = x + radius + 6 + hudWidth / 2;
  const fitsLeft = left - hudWidth / 2 > max(4, rect.left - 56);
  const fitsRight = right + hudWidth / 2 < min(innerWidth - 4, rect.right + 56);
  const beside = fitsLeft || fitsRight;
  const above = y >= rect.top + rect.height * 0.5 && y > 180;
  const xHud = beside ? (fitsLeft && (x >= rect.left + rect.width * 0.42 || !fitsRight) ? left : right) : x;
  const yHud = beside
    ? y - 34
    : above
      ? min(y - radius - 78, rect.top + 8)
      : max(y + radius + 6, rect.bottom - 112);
  readout.style.left = max(6 + hudWidth / 2, min(innerWidth - 6 - hudWidth / 2, xHud)) + 'px';
  readout.style.top = max(6, min(innerHeight - 74, yHud)) + 'px';
}
