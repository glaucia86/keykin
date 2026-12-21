interface KinImpact {
  kind: 'boop' | 'spin' | 'dance' | 'tap';
  beat: number;
  /** Projected coordinates in the displayed figure, measured from its top left. */
  x: number;
  y: number;
}
interface HTMLElementEventMap {
  'kin:impact': CustomEvent<KinImpact>;
  'kin:pause': Event;
}

function setupImpacts() {
  // One short-lived layer above the live stage. It never enters kinView or the film.
  const figure = $('figure3d');
  const { signal } = pageLife;
  const layer = document.createElement('canvas');
  layer.className = 'kin-burst';
  layer.setAttribute('aria-hidden', 'true');
  const ctx = canvasContext(layer);
  let frame: number | undefined;

  const caps = ['{', '=>', '}', '/ /', '>_', '+', '2026', '*'];
  const paints = ['#ffcb44', '#fffdf4', '#acedd6', '#ffadbb', '#d1c1ff', '#a6caff'];
  function keycaps(t: number, span: number) {
    caps.forEach((glyph, i) => {
      const u = clamp01(t * 1.1 - (i % 3) * 0.047);
      if (u === 0 || u === 1) return;
      const a = (tau * (i + 0.43)) / caps.length;
      const flight = 1 - (1 - u) ** 3;
      const r = span * (0.41 + (i % 2) * 0.05) * flight;
      const size = min(1.22, max(0.78, span / 445)) * min(1, 5 * u, 4 * (1 - u));
      const w = 26 + 9 * (glyph.length - 1);
      ctx.save();
      ctx.translate(cos(a) * r, sin(a) * r * 0.84 + span * (0.28 * u * u - 0.11 * flight));
      ctx.rotate((i % 2 ? 1 : -1) * (1.5 * flight - 1.04) + 0.2 * sin(i));
      ctx.scale(size, size * (0.92 + 0.08 * cos(8 * u + i)));
      ctx.strokeStyle = '#252637';
      ctx.lineWidth = 1.4;
      function shell(y: number, color: string) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.roundRect(-w / 2, y, w, 24, 6);
        ctx.fill();
        ctx.stroke();
      }
      shell(-8, '#706f88');
      shell(-13, paints[i % paints.length]);
      ctx.fillStyle = '#191a23';
      ctx.textAlign = 'center';
      ctx.font = 'bold 14px Type, monospace';
      ctx.fillText(glyph, 0, 4, w - 6);
      ctx.restore();
    });
  }
  function streaks(t: number, span: number) {
    ctx.lineCap = 'round';
    for (let i = 0; i < 32; i++) {
      const u = clamp01(t * 1.4 - 0.1 * (i % 5));
      const a = (i * tau) / 32 + 0.86 * u;
      const tail = span * (0.2 + u * 0.26);
      const tip = tail + span * (0.08 + (i % 3) * 0.025) * sin(Math.PI * u);
      ctx.lineWidth = i % 3 === 0 ? 2.6 : 1.4;
      ctx.strokeStyle = i % 4 === 0 ? '#ff9f00' : i % 2 ? '#ffffff' : '#3047ee';
      ctx.globalAlpha = sin(Math.PI * u) * 0.76;
      ctx.beginPath();
      ctx.moveTo(cos(a) * tail, sin(a) * tail);
      ctx.lineTo(cos(a + 0.09) * tip, sin(a + 0.09) * tip);
      ctx.stroke();
    }
  }
  function ripple(t: number, span: number) {
    for (let i = 0; i < 2; i++) {
      const u = clamp01(t * 1.22 - i * 0.22);
      if (!u) continue;
      ctx.globalAlpha = 0.84 * (1 - u);
      ctx.strokeStyle = i ? '#ffffff' : '#79eaff';
      ctx.lineWidth = 2.6 - 2 * u;
      ctx.beginPath();
      ctx.arc(0, 0, span * 0.14 * (1 - (1 - u) ** 2), 0, tau);
      ctx.stroke();
    }
  }
  function clearLayer() {
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
    layer.remove();
    layer.width = layer.height = 0;
  }
  function stop() {
    if (frame !== undefined) clearLayer();
    for (const el of document.querySelectorAll('.kin-pulse')) el.classList.remove('kin-pulse');
  }
  signal.addEventListener('abort', stop, { once: true });
  figure.addEventListener('kin:pause', stop, { signal });
  reduceMotion.addEventListener('change', stop, { signal });
  document.addEventListener(
    'animationend',
    (event) => {
      if (event.target instanceof HTMLElement && event.animationName.startsWith('kin-'))
        event.target.classList.remove('kin-pulse');
    },
    { signal },
  );
  function pulse(el: HTMLElement) {
    if (el.classList.contains('kin-pulse')) {
      el.classList.remove('kin-pulse');
      // Re-arm the CSS spring even when a second hit interrupts the first.
      void el.offsetWidth;
    }
    el.classList.add('kin-pulse');
  }
  figure.addEventListener(
    'kin:impact',
    ({ detail }) => {
      if (
        !inView ||
        noGpu ||
        reduceMotion.matches ||
        document.hidden ||
        document.querySelector('dialog[open]')
      )
        return;
      const { kind, x, y, beat } = detail;
      const home = landing();
      const stage = home ? $('stage') : $('exhibit');
      if (kind === 'dance') {
        stage.style.setProperty('--beat-ink', beat % 2 ? '#3047ee' : '#ed7908');
        pulse(home ? $('pressD') : $('dance'));
        const grid = home ? $('halo') : stage.querySelector<HTMLElement>('.orbit');
        if (grid) pulse(grid);
        return;
      }
      if (kind === 'boop') {
        const title = document.querySelector<HTMLElement>(home ? '#lead h1 span' : '#story h1');
        if (title) pulse(title);
      }
      if (frame !== undefined) cancelAnimationFrame(frame);
      stage.append(layer);
      const box = layer.getBoundingClientRect();
      const toy = figure.getBoundingClientRect();
      const scale = min(devicePixelRatio || 1, 2, 1240 / max(box.width, box.height));
      layer.width = Math.round(box.width * scale);
      layer.height = Math.round(box.height * scale);
      const ox = toy.left - box.left + x * toy.width;
      const oy = toy.top - box.top + y * toy.height;
      const paint = { boop: keycaps, spin: streaks, tap: ripple }[kind];
      const duration = { boop: 925, spin: 690, tap: 650 }[kind];
      const start = performance.now();
      function draw(now: number) {
        const t = max(0, (now - start) / duration);
        if (t >= 1 || home !== landing()) return clearLayer();
        ctx.clearRect(0, 0, layer.width, layer.height);
        ctx.save();
        ctx.setTransform(scale, 0, 0, scale, ox * scale, oy * scale);
        paint(t, toy.width);
        ctx.restore();
        frame = requestAnimationFrame(draw);
      }
      frame = requestAnimationFrame(draw);
    },
    { signal },
  );
}
