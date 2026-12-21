// Only the live Studio uses these settings. Films and stills use their own lighting.
function benchDial(duration: number) {
  let position = 0;
  return {
    on: false,
    advance(elapsed: number) {
      const target = Number(this.on);
      if (position !== target) {
        const step = min(64, elapsed) / duration;
        position = reduceMotion.matches ? target : clamp01(position + (this.on ? step : -step));
        changed = true;
      }
      return position * position * (3 - 2 * position);
    },
  };
}
const explodedView = benchDial(650),
  benchLamp = benchDial(450);

// Resolve the CSS palette once per lighting change, outside the steady-state draw loop.
let calloutPalette: { ink: string; text: string; paper: string } | undefined;
function readCalloutPalette() {
  const style = getComputedStyle($('exhibit'));
  return {
    ink: style.getPropertyValue('--callout-ink').trim(),
    text: style.getPropertyValue('--callout-text').trim(),
    paper: style.getPropertyValue('--callout-surface').trim(),
  };
}

function setupBench() {
  const stage = $('exhibit');
  $('explode').onclick = () => {
    explodedView.on = !explodedView.on;
    stage.classList.toggle('exploded', explodedView.on);
    $('explode').setAttribute('aria-pressed', String(explodedView.on));
    changed = true;
  };
  function illuminate(night: boolean) {
    benchLamp.on = night;
    stage.dataset.lighting = night ? '3am' : 'daylight';
    calloutPalette = undefined;
    $('daylight').setAttribute('aria-pressed', String(!night));
    $('night').setAttribute('aria-pressed', String(night));
    changed = true;
  }
  $('daylight').onclick = () => illuminate(false);
  $('night').onclick = () => illuminate(true);
}

// Use projected joint positions from the same exposure as the visible rig.
// The overlay has its own backing store so it never leaks into an export.
function drawCallouts(k: Kin, points: KinCallouts, width: number, amount: number) {
  const sheet = $('callouts'),
    size = Math.round(width * min(window.devicePixelRatio || 1, 2));
  if (sheet.width !== size || sheet.height !== size) sheet.width = sheet.height = size;
  sheet.hidden = false;
  const ctx = canvasContext(sheet);
  const scale = size / width;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, width, width);
  ctx.globalAlpha = clamp01((amount - 0.5) * 2);
  const symbol = window.kinSymbol(k.key);
  const peak = s.peak >= 0 && s.showNumbers ? short(s.peak) + ' → ' : 'Keycap ';
  // The widths encode rank, never raw token percentages.
  const widest = k.mix.indexOf(max(...k.mix));
  const ledLabel = k.meter ? ['Input leads', 'Cache leads', 'Output leads'][widest] : 'Equal LEDs';
  const labels: [keyof KinCallouts, boolean, number, string, string][] = [
    ['key', false, 0.105, s.peak >= 0 ? 'Peak month' : 'Key symbol', peak + symbol],
    ['visor', false, 0.275, 'Visor eyes', ['Slim', 'Rounded', 'Square'][k.eye]],
    ['leds', false, 0.835, 'Token mix', ledLabel],
    ['tail', true, 0.245, 'Palette', k.tone === 1 ? 'Red USB-C' : 'Blue USB-C'],
    ['foot', true, 0.855, s.pocket ? 'Dance' : 'Avg / day', Math.round(k.tempo * 120) + ' BPM'],
  ];
  const description = labels.map(([, , , source, trait]) => source + ' → ' + trait).join('. ');
  if (sheet.ariaLabel !== description) sheet.ariaLabel = description;

  const { ink, text, paper } = (calloutPalette ??= readCalloutPalette());
  const font = min(14, max(11, width * 0.027)),
    pad = Math.max(6, width * 0.022),
    w = font * 7.2,
    h = font * 3.46;
  ctx.lineJoin = 'round';
  for (const [part, right, level, source, trait] of labels) {
    const x = right ? width - pad - w : pad,
      y = Math.round(width * level),
      jointX = points[part].x * width,
      jointY = points[part].y * width,
      edge = right ? x : x + w;
    ctx.beginPath();
    ctx.moveTo(edge, y);
    ctx.lineTo(edge + (jointX - edge) * 0.42, y);
    ctx.lineTo(jointX, jointY);
    ctx.lineWidth = 3;
    ctx.strokeStyle = paper;
    ctx.stroke();
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = ink;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(jointX, jointY, 3.3, 0, tau);
    ctx.fillStyle = ink;
    ctx.fill();
    ctx.strokeStyle = paper;
    ctx.stroke();

    ctx.beginPath();
    ctx.roundRect(x, y - h / 2, w, h, 6);
    ctx.fillStyle = paper;
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    ctx.font = font * 0.9 + 'px Type, monospace';
    ctx.fillText(source.toUpperCase(), x + w / 2, y - font * 0.25);
    ctx.fillStyle = text;
    ctx.font = 'bold ' + font + 'px DM, sans-serif';
    ctx.fillText(trait, x + w / 2, y + font);
  }
}
