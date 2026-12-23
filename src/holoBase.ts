// The flat prints are shared by the classic Holo Card, AR export and the
// camera-free 3D viewer. Callers supply the stamp and badge, never a session.
const holoArt = (() => {
  const width = 1080,
    height = 1512;
  const ink = '#121942',
    paper = '#fffdf4';
  function box(
    c: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    color: string | CanvasGradient,
  ) {
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  }
  function spectrum(g: CanvasGradient, colors: string[]) {
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
    return g;
  }
  function glint(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
    c.save();
    c.translate(x, y);
    c.beginPath();
    c.moveTo(0, -r);
    for (let i = 0; i < 4; i++) {
      c.quadraticCurveTo(0.08 * r, -0.08 * r, r, 0);
      c.rotate(Math.PI / 2);
    }
    c.fillStyle = paper;
    c.fill();
    c.restore();
  }
  function background(c: CanvasRenderingContext2D, k: Kin, stamp: string, portrait = false) {
    c.save();
    const foil = spectrum(c.createLinearGradient(0, 0, width, 850), [
      '#c7e8ff',
      '#fcf4da',
      '#cb9eff',
      '#aafeff',
      '#fcffd5',
      '#ffc1e7',
      '#c8dfff',
      '#a8ffde',
      '#fff5be',
      '#d397ff',
    ]);
    box(c, 0, 0, width, height, 76, foil);
    box(c, 18, 18, 1044, 1476, 61, ink);
    box(c, 24, 24, 1032, 1464, 56, foil);
    box(
      c,
      30,
      30,
      1020,
      1452,
      51,
      spectrum(c.createLinearGradient(120, 0, 840, 1460), [
        '#101439',
        '#202f8a',
        '#4456b7',
        '#192664',
        '#0c1037',
      ]),
    );
    c.clip();
    const light = c.createRadialGradient(520, 712, 80, 510, 700, 620);
    light.addColorStop(0, swatch[k.tone]);
    light.addColorStop(0.62, '#9498ff');
    light.addColorStop(1, '#427bff00');
    c.fillStyle = light;
    c.fillRect(0, 0, width, height);
    for (let i = 0; i < 30; i++) {
      c.fillStyle = '#d7fffe28';
      c.fillRect(i * 54, 0, 2, height);
      c.fillRect(0, i * 54, width, 2);
    }
    c.lineWidth = 3;
    c.strokeStyle = foil;
    for (const [radius, scale, angle] of [
      [402, 1, 0],
      [420, 1, 0],
      [562, 0.44, -0.56],
    ]) {
      c.beginPath();
      c.ellipse(540, 748, radius, radius * scale, angle, 0, tau);
      if (radius === 402) {
        c.globalAlpha = 0.37;
        c.fillStyle = foil;
        c.fill();
      }
      c.globalAlpha = 0.75;
      c.stroke();
    }
    c.globalAlpha = 1;
    const rng = random(k.nameId + k.tone * 64);
    for (let i = 0; i < 240; i++) box(c, 64 + rng() * 955, 63 + rng() * 1384, 4, 4, 2, '#fffbe499');
    for (const [x, y, r] of [
      [134, 490, 65],
      [184, 417, 20],
      [958, 901, 49],
      [905, 975, 23],
      [161, 1061, 23],
      [883, 528, 29],
    ])
      glint(c, x, y, r);
    glint(c, 121, 119, 43);
    letter(c, 'keykin', 176, 143, 71, 'Display', paper, 220, 'left');
    letter(c, stamp, 445, 132, 31, 'Type', '#b9f8ff', 277, 'left');
    c.letterSpacing = '-6px';
    letter(c, k.name, 84, 336, 201, 'Display', paper, portrait ? 453 : 635, 'left');
    c.letterSpacing = '0px';
    letter(c, 'BY GLAUCIA LEMOS', 94, 1450, 27, 'Type', paper, 450, 'left');
    letter(c, hues[k.tone].toUpperCase(), 988, 1450, 27, 'Type', paper, 360, 'right');
    // Fine diffraction bands are baked into the PNG even without motion.
    c.globalCompositeOperation = 'screen';
    c.globalAlpha = 0.12;
    c.fillStyle = foil;
    for (let i = -height; i < width; i += 22) {
      c.beginPath();
      c.moveTo(i, height);
      c.lineTo(i + height * 0.55, 0);
      c.lineTo(i + height * 0.55 + 4, 0);
      c.lineTo(i + 4, height);
      c.fill();
    }
    c.restore();
  }
  function badge(badge: CanvasRenderingContext2D, k: Kin, peak = '') {
    badge.save();
    badge.translate(140, 142);
    badge.rotate(0.13);
    box(badge, -116, -112, 232, 231, 52, '#101336');
    box(badge, -109, -104, 218, 214, 46, swatch[k.tone]);
    box(badge, -107, -104, 214, 200, 44, '#ffffff55');
    box(badge, -99, -100, 198, 184, 40, paper);
    box(
      badge,
      -91,
      -93,
      182,
      170,
      34,
      spectrum(badge.createLinearGradient(-94, -87, 86, 84), [
        swatch[k.tone] + '66',
        paper,
        swatch[k.tone] + '77',
      ]),
    );
    letter(badge, window.kinSymbol(k.key), 0, 4, 91, 'Type', ink, 148);
    letter(badge, peak ? 'PEAK ' + peak : 'KEYCAP', 0, 49, 30, 'Type', ink, 152);
    badge.restore();
  }
  function label(label: CanvasRenderingContext2D, code: string) {
    box(label, 0, 8, 928, 192, 32, ink);
    box(
      label,
      0,
      0,
      928,
      192,
      32,
      spectrum(label.createLinearGradient(0, 0, 860, 190), ['#adf7ff', paper, '#e2cbff', '#abe3ff']),
    );
    letter(label, 'KIN CODE', 42, 62, 36, 'Type', ink, 365, 'left');
    letter(label, code, 36, 155, 104, 'Type', ink, 540, 'left');
    // Decorative registration bars derive only from the visible Kin Code.
    const bars = random(code.split('').reduce((seed, ch) => seed * 31 + ch.charCodeAt(0), 0));
    for (let x = 633; x < 881; x += 7 + Math.round(bars() * 5)) {
      label.fillStyle = ink;
      label.fillRect(x, 36, 3 + Math.round(bars() * 4), 118);
    }
  }

  function frame(c: CanvasRenderingContext2D, k: Kin, stamp = 'HOLO  /  AR') {
    const preview = stamp === '3D';
    background(c, k, preview ? 'HOLO  /  3D' : stamp, true);
    c.save();
    c.translate(734, 89);
    badge(c, k);
    c.restore();
    c.save();
    c.translate(76, 1195);
    label(c, kinCode(k));
    c.restore();

    const foil = spectrum(c.createLinearGradient(300, 410, 800, 1080), [
      '#b4ffff',
      '#fffbd9',
      '#c1b9ff',
      '#ffc9ec',
      '#a4faff',
    ]);
    c.save();
    box(c, 534, 154, 197, 197, 98, ink);
    box(c, 539, 159, 187, 187, 94, foil);
    box(c, 546, 166, 173, 173, 87, swatch[k.tone]);
    c.clip();
    const portrait = kinView(k, { w: 240, h: 240, t: 2.12, yaw: 0.08, avatar: true });
    c.drawImage(portrait, 538, 157, 190, 190);
    c.restore();

    // The center of the seal stays clear. The studio paints the matrix last.
    c.save();
    box(c, 231, 439, 618, 618, 59, ink);
    box(c, 237, 445, 606, 606, 53, foil);
    box(c, 246, 454, 588, 588, 44, ink);
    if (!preview) {
      box(c, 307, 1059, 466, 85, 43, ink);
      letter(c, 'Scan to release', 540, 1119, 55, 'Display', paper, 405);
    }
    c.restore();
  }
  return { width, height, spectrum, background, badge, label, frame };
})();
const drawArFrame = holoArt.frame;
