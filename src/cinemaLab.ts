// The preview, GIF and MP4 all sample this same clock. Only derived, public
// fields are painted. The renderer has no network or storage dependencies.
type LabStyle = 'Cinematic' | 'Unboxing' | 'Funny' | 'Signature' | 'Evolution' | 'Birth' | 'Passport' | 'Box';
type LabCut = {
  style: LabStyle;
  edition: Edition;
  history: Edition[];
  width: number;
  height: number;
  credit: string;
};
function editionStart(index: number) {
  return index <= 0 ? 0 : 5.5 + (index - 1) * 3;
}
function labMusicTime(cut: LabCut, time: number) {
  if (cut.style === 'Evolution') {
    // A collector may return to a previous edition. Its object identity
    // cannot distinguish two appearances of the same model on the timeline.
    const index =
      time < editionStart(1) ? 0 : min(cut.history.length - 1, 1 + Math.floor((time - editionStart(1)) / 3));
    return max(0, time - editionStart(index));
  }
  if (cut.style === 'Birth' && time >= 10) return time - 10;
  return time;
}
function labDuration(cut: LabCut) {
  switch (cut.style) {
    case 'Evolution':
      return 7 + max(0, cut.history.length - 1) * 3;
    case 'Birth':
      return 12;
    case 'Box':
    case 'Passport':
      return 4;
    default:
      return 18;
  }
}
function labTraits(ed: Edition) {
  const k = ed.kin,
    id = personality(k);
  return {
    id,
    shell: hues[k.tone] + ' / ' + ['Satin', 'Dotted', 'Ribbed', 'Woven'][k.texture ?? 0],
    eyes: ['Slim', 'Round', 'Square'][k.eye] + (k.eyeColor ? ' ' + k.eyeColor.toUpperCase() : ' · neutral'),
    spirit: ['Curious', 'Affectionate', 'Serene', 'Impatient', 'Sardonic', 'Clumsy'][id],
    secret: ['Heart battery', 'Pulse star', 'Nano aquarium', 'Hot CPU', 'Secret terminal', 'Loose screw'][id],
    symbol: window.kinSymbol?.(k.key) ?? ['>_', '{ }', '/ /', '+ +', '< >', '*'][k.key],
    code: kinCode(k),
  };
}
function labAlt(ed: Edition) {
  const details = labTraits(ed);
  return [
    ed.demo ? 'Sample character.' : '',
    ed.kin.name,
    details.spirit,
    ed.archetype,
    ed.bpm + ' BPM',
    details.secret,
    'Shell ' + details.shell,
    'Eyes ' + details.eyes,
    'Born ' + ed.born,
    'Serial ' + ed.serial,
    'Edition ' + ed.edition,
    'Kin Code ' + details.code,
  ].join('. ');
}

// In slow software WebGL, reusing the last exposure lets the toy move on
// twos at 12 poses/sec while lights, lens and typography run at 24 frames/sec.
function labDirector(cv: HTMLCanvasElement, cut: LabCut) {
  const c = canvasContext(cv, { willReadFrequently: true });
  const frame = min(cv.width, cv.height) / 720,
    W = cv.width / frame,
    H = cv.height / frame;
  const tall = H > W,
    wide = W > H;
  const ed = cut.edition,
    k = ed.kin,
    details = labTraits(ed);
  const white = '#fffcf1',
    ink = '#121638',
    blue = '#3047ee',
    sun = '#ffce4e',
    ice = '#92f7eb';
  let last = '',
    frameClock = 0,
    t = 0;
  const exposure = document.createElement('canvas');
  const native = min(navigator.hardwareConcurrency <= 6 ? 480 : 768, max(360, min(cv.width, cv.height)));
  let px = native;
  exposure.width = exposure.height = px;
  const buffer = canvasContext(exposure, { willReadFrequently: true });
  function box(x: number, y: number, w: number, h: number, r: number, col: string | CanvasGradient) {
    c.fillStyle = col;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  }
  function type(
    str: string,
    x: number,
    y: number,
    size: number,
    color = ink,
    width = 620,
    face = 'Display',
    align: CanvasTextAlign = 'center',
  ) {
    c.textAlign = align;
    c.textBaseline = 'middle';
    c.fillStyle = color;
    c.font = size + 'px ' + face + ', sans-serif';
    c.fillText(str, x, y, width);
  }
  function rule(x: number, y: number, x2: number, y2: number, col: string, weight = 2) {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x2, y2);
    c.lineWidth = weight;
    c.strokeStyle = col;
    c.stroke();
  }
  function disk(x: number, y: number, r: number, col: string | CanvasGradient) {
    c.fillStyle = col;
    c.beginPath();
    c.arc(x, y, r, 0, tau);
    c.fill();
  }
  function blend(x: number, y: number, x2: number, y2: number, ...colors: string[]) {
    const g = c.createLinearGradient(x, y, x2, y2);
    colors.forEach((value, i) => g.addColorStop(i / (colors.length - 1), value));
    return g;
  }
  function beat(e = ed, time = labMusicTime(cut, frameClock)) {
    return pow(0.5 + 0.5 * cos((time * e.bpm * tau) / 60), 5);
  }
  function shadow(x: number, y: number, r: number) {
    c.save();
    c.translate(x, y);
    c.scale(1, 0.16);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, '#080b50a0');
    g.addColorStop(1, '#080b5000');
    disk(0, 0, r, g);
    c.restore();
  }
  function toy(x: number, y: number, size: number, opts: KinViewOptions = {}, e = ed) {
    const options = {
      w: px,
      h: px,
      t: Math.floor(t * 12) / 12,
      musicTime: labMusicTime(cut, t),
      bpm: e.bpm,
      ...opts,
    };
    const key = JSON.stringify([e.edition, e.serial, options]);
    if (key !== last) {
      buffer.clearRect(0, 0, px, px);
      if (!noGpu && typeof window.kinView === 'function') {
        buffer.drawImage(kinView(e.kin, options), 0, 0);
      } else {
        // Still let a device without a 3D context make and save its passport.
        buffer.fillStyle = swatch[e.kin.tone];
        buffer.beginPath();
        buffer.roundRect(px * 0.13, px * 0.2, px * 0.74, px * 0.6, px * 0.14);
        buffer.fill();
        buffer.fillRect(px * 0.36, px * 0.12, px * 0.28, px * 0.15);
        buffer.fillStyle = ink;
        buffer.beginPath();
        buffer.roundRect(px * 0.18, px * 0.29, px * 0.64, px * 0.37, px * 0.1);
        buffer.fill();
        buffer.fillStyle = e.kin.eyeColor || white;
        for (const a of [0.4, 0.6]) {
          const eye = px * 0.1 * (options.wake ?? 1);
          buffer.fillRect(px * a - px * 0.02, px * 0.47 - eye / 2, px * 0.04, max(4, eye));
        }
      }
      last = key;
    }
    c.drawImage(exposure, x - size / 2, y - size / 2, size, size);
  }
  function sign(x: number, y: number, r: number) {
    c.save();
    c.translate(x, y);
    c.rotate(0.12 * sin(t * 2));
    for (let i = 0; i < 24; i++) {
      c.rotate(tau / 24);
      box(-r * 0.17, -r, r * 0.34, r * 2, 5, i % 2 ? white : '#cdcce6');
    }
    const s = r * sin(t * 2);
    disk(
      0,
      0,
      0.93 * r,
      blend(-r + s, -r, r + s, r, '#94f6ff', '#aca4fa', '#fdd4fa', '#fffebe', '#a5fded', '#8499fc'),
    );
    c.strokeStyle = blue;
    c.lineWidth = 2;
    c.stroke();
    type(details.symbol, 0, -r * 0.12, r * 0.68, blue, r * 1.45, 'Type');
    type('KIN', 0, r * 0.43, r * 0.3, blue);
    c.restore();
  }
  function hologram(x: number, y: number, w: number, h: number, r: number) {
    c.save();
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.clip();
    const p = x + w * (1.8 * ((frameClock / 2) % 1) - 0.38);
    c.fillStyle = blend(
      p - 126,
      0,
      p + 94,
      -h * 0.12,
      '#ffffff00',
      '#92f8fd42',
      '#ffffff80',
      '#f7b0ee44',
      '#ffffff00',
    );
    c.fillRect(x, y, w, h);
    c.restore();
  }
  function passport() {
    const z = tall ? 1.04 : 1,
      h = tall ? 872 : 544;
    c.save();
    c.scale(z, z);
    c.translate(-302, -h / 2);
    const foil = blend(0, 0, 598, h, '#99f4ff', '#dad1ff', '#fff9bb', '#fdbfeb', '#8ae5ff', '#e5ffdd');
    box(0, 6, 604, h, 33, '#2e419d');
    box(0, 0, 604, h, 33, foil);
    box(9, 9, 586, h - 18, 26, ink);
    box(14, 14, 576, h - 28, 22, foil);
    type('KEYKIN  /  PASSPORT', 36, 49, 22, ink, 320, 'Type', 'left');
    type('ED. ' + String(ed.edition).padStart(2, '0'), 565, 49, 23, ink, 140, 'Type', 'right');
    rule(35, 77, 569, 77, ink);
    const y = tall ? 414 : 103;
    if (tall) {
      disk(302, 243, 143, '#fff8');
      toy(302, 245, 353, { yaw: 0.27 + 0.15 * sin(t * 1.6) });
      sign(501, 349, 48);
    } else {
      disk(455, 202, 102, '#fff9');
      toy(455, 200, 238, { yaw: 0.29 + 0.16 * sin(t * 1.6) });
      sign(542, 266, 40);
    }
    type(k.name, 34, y + 38, 78, ink, 310, 'Display', 'left');
    type(ed.archetype, 38, y + 95, 34, blue, 301, 'Display', 'left');
    type(details.spirit + '  /  ' + ed.bpm + ' BPM', 39, y + 141, 24, ink, 315, 'Type', 'left');
    const f = h - 235;
    box(29, f, 546, 155, 14, '#fffdf2dc');
    const info = [
      ['SHELL', details.shell],
      ['EYES', details.eyes],
      ['SECRET', details.secret],
      ['BORN', ed.born],
    ];
    info.forEach(([label, value], i) => {
      const a = 49 + (i % 2) * 271,
        b = f + 24 + Math.floor(i / 2) * 71;
      type(label, a, b, 17, '#363985', 235, 'Type', 'left');
      type(value, a, b + 28, 26, ink, 240, 'Display', 'left');
    });
    type('S/N ' + ed.serial, 38, h - 47, 20, ink, 288, 'Type', 'left');
    type('KIN ' + details.code, 565, h - 47, 21, ink, 227, 'Type', 'right');
    hologram(0, 0, 604, h, 33);
    c.restore();
  }
  function carton(open: number, sleep = false, zoom = 1) {
    // Two independently hinged flaps and a cutout let the toy pass in
    // front of the real window trim on its way out of the package.
    const lid = smooth(open * 3),
      fly = smooth((open - 0.25) / 0.65),
      tear = smooth(open * 5);
    const size = (tall ? 1.34 : 0.9) * zoom;
    c.save();
    c.translate(0, 24 * size + fly * H * 1.26);
    c.scale(size, size);
    const depth = 66 + 8 * sin(t * 1.55);
    shadow(-4, 288, 305);
    c.save();
    c.translate(183, -300);
    c.transform(1, -0.56, 0, 1, 0, 0);
    box(0, 0, depth, 570, 2, blend(0, 0, depth, 0, '#192693', '#293ec0', '#0f1f86'));
    for (let j = 0; j < 7; j++) box(13, 500 + j * 7, depth - 25, 3, 0, '#fff9');
    c.save();
    c.rotate(Math.PI / 2);
    type(
      'KEYKIN  /  ' + (ed.born === 'Unknown' ? '—' : ed.born.slice(0, 4)),
      144,
      -depth / 2,
      25,
      white,
      250,
      'Type',
    );
    c.restore();
    c.restore();
    c.save();
    c.translate(-243, -300);
    c.transform(1, 0, -1 + lid, 0.56 + lid * 1.4, 0, 0);
    box(0, -depth, 426, depth, 3, lid > 0.3 ? '#f2dea1' : sun);
    rule(180, -depth / 2, 304, -depth / 2, ink, 4);
    c.restore();
    c.save();
    c.translate(-243, -300);
    box(0, 0, 426, 570, 8, blend(0, 0, 426, 560, '#314efc', '#1824bb', '#1925ad'));
    box(18, 81, 390, 350, 29, blend(0, 80, 410, 431, '#798dff', '#fbf9ff', '#e5ce83'));
    box(24, 87, 378, 338, 25, blend(0, 100, 355, 370, '#aaa9da', '#dbdefc', '#fffce1'));
    if (fly < 0.12) {
      c.save();
      c.clip();
      toy(213, 260, 378, { t: 1.2, wake: sleep ? 0 : 1, yaw: 0.04 });
      c.restore();
    }
    type(k.name, 21, 41, 58, white, 248, 'Display', 'left');
    type(details.spirit, 402, 46, 24, sun, 145, 'Display', 'right');
    const fade = 1 - smooth(fly * 6);
    c.save();
    c.globalAlpha *= fade;
    c.beginPath();
    c.roundRect(24, 87, 378, 338, 25);
    c.clip();
    c.transform(1, 0, -0.45, 1, 135, 0);
    box(101, 44, 48, 500, 0, '#fff3');
    box(155, 44, 12, 500, 0, '#fff5');
    c.restore();
    sign(372, 392, 50);
    type(ed.archetype, 23, 465, 30, white, 266, 'Display', 'left');
    type(ed.bpm + ' BPM', 401, 465, 21, sun, 112, 'Type', 'right');
    type(hues[k.tone] + '  /  ' + details.secret, 23, 501, 21, white, 365, 'Type', 'left');
    type('S/N ' + ed.serial, 23, 540, 17, white, 219, 'Type', 'left');
    type('KIN ' + details.code, 401, 540, 18, white, 163, 'Type', 'right');
    c.save();
    c.translate(318, -19);
    c.rotate(0.45 - tear * 1.7);
    c.globalAlpha *= 1 - tear;
    box(-35, -11, 72, 49, 5, '#ffc441');
    type('SEAL', 0, 12, 17, ink, 66, 'Type');
    c.restore();
    c.restore();
    c.restore();
    if (fly >= 0.12) {
      const pop = sin(fly * Math.PI),
        v = smooth((open - 0.58) / 0.3);
      toy(-28 * (1 - fly), -pop * 120, (tall ? 530 : 340) + fly * 205, {
        wake: sleep ? v : 1,
        act: 'birth',
        actAge: open * 3,
        reach: v,
        look: 0.8 * pop,
      });
    }
  }
  function pulse(x: number, y: number, scale: number) {
    c.save();
    c.translate(x, y);
    c.scale(scale, scale);
    c.fillStyle = '#ff4f76';
    c.beginPath();
    c.moveTo(0, 26);
    c.bezierCurveTo(-64, -12, -22, -39, 0, -16);
    c.bezierCurveTo(22, -39, 64, -12, 0, 26);
    c.fill();
    c.restore();
  }
  function code(v: number) {
    const gen = random(1404),
      u = smooth(v);
    for (let i = 0; i < 115; i++) {
      const a = (i * tau) / 115,
        x = (gen() - 0.5) * W,
        y = (gen() - 0.5) * H;
      const r = (11 + beat() * 1.5) * (0.38 + gen() * 0.72);
      const X = 16 * sin(a) ** 3 * r,
        Y = -(13 * cos(a) - 5 * cos(2 * a) - 2 * cos(3 * a) - cos(4 * a)) * r;
      type(
        ['<', '/>', '1', '0', '{', '}'][i % 6],
        x * (1 - u) + X * u,
        y * (1 - u) + Y * u,
        15 + gen() * 14,
        i % 5 ? ice : sun,
        45,
        'Type',
      );
    }
    pulse(0, 0, u * (1 + 0.5 * beat()));
  }
  function machine(v: number) {
    const scale = tall ? 1.19 : 1;
    c.save();
    c.scale(scale, scale);
    const fit = smooth((v - 0.14) / 0.66),
      travel = sin(fit * Math.PI);
    for (const side of [-1, 1]) {
      c.save();
      c.scale(side, 1);
      box(278, -235, 16, 477, 6, '#6576b9');
      const y = -166 + 311 * fit;
      box(258, y, 137, 47, 7, '#8196fa');
      box(274, y + 10, 20, 24, 5, sun);
      box(177 - 39 * travel, y + 12, 110, 20, 5, blend(0, y + 12, 0, y + 32, '#6773a6', white, '#7488ad'));
      box(168 - 39 * travel, y - 10, 18, 62, 6, '#d0dbff');
      c.restore();
    }
    shadow(0, 236, 251);
    const assembly = 1 - fit;
    toy(0, 0, 518 + assembly * 75, {
      live: true,
      exploded: assembly,
      wake: 0,
      yaw: 0.4 * fit + 0.05 * sin(t * 4),
    });
    const scan = -219 + 443 * ((v * 2) % 1);
    rule(-201, scan, 201, scan, ice, 3 + beat() * 5);
    for (let i = 0; i < 8; i++) {
      const h = 7 + ed.melody[i % ed.melody.length] * 4;
      box(-109 + i * 28, 255 - h, 21, h, 3, i / 8 < v ? sun : '#717cba');
    }
    c.restore();
  }
  function birth(v: number) {
    toy(0, 0, tall ? 791 : 606, {
      wake: smooth((v - 0.08) / 0.52),
      yaw: 0.28,
      reach: smooth((v - 0.6) / 0.33),
      look: 0.62 * sin(v * tau),
    });
    pulse(-4, tall ? 133 : 100, 0.94 + 0.53 * beat());
  }
  function joke(v: number) {
    const { id } = details;
    const act = ['steal', 'hide', 'sort', 'rage', 'terminal', 'slip'][id];
    const hold = smooth((v - 0.25) / 0.32),
      back = smooth((v - 0.63) / 0.31);
    const stage = wide ? 125 : 0;
    const size = tall ? 612 : 442;
    const x = stage - (id === 0 ? 100 : 61) * (hold - back);
    const y = tall ? 54 : 0;
    const options = { act, actAge: v * 3, yaw: 0.23, look: sin(v * tau) };
    if (id === 3) {
      c.save();
      c.globalAlpha = 0.4;
      for (let i = -3; i < 6; i++) type('scroll( )', 0, i * 88 - ((v * 1700) % 88), 82, blue, 599, 'Type');
      c.restore();
    }
    if (id === 0) {
      type('hello', -76, -H * 0.28, 95, blue, 341, 'Display');
      disk(50 + 90 * hold, -H * 0.28 + 33 + (H * 0.28 + 67) * hold, 15, blue);
    }
    if (id === 1) {
      toy(124 * (hold - back), y + 213 * (1 - hold), size, options);
      box(-325, 103, 650, 150, 16, blue);
      type('About me', 0, 174, 50, white);
    } else {
      toy(x, y + (id === 0 ? 61 : 0), size, options);
    }
    if (id === 2) {
      for (let j = 0; j < 3; j++) {
        c.save();
        c.translate((j - 1) * 111, 196 + sin(5 * j) * 49 * (1 - hold));
        c.rotate(0.42 * cos(j * 7) * (1 - hold));
        box(-43, -41, 86, 86, 12, '#2532a5');
        box(-43, -48, 86, 86, 12, blue);
        type(['C', 'M', 'D'][j], 0, -6, 38, white);
        c.restore();
      }
    }
    if (id === 4) {
      box(-237, 102, 474, 126, 18, ink);
      type(
        '$ sudo nap'.slice(0, Math.floor(v * 19)) + (v < 0.58 ? '_' : ''),
        -205,
        143,
        32,
        ice,
        400,
        'Type',
        'left',
      );
      if (v > 0.58) type('Permission denied.', -205, 187, 28, sun, 408, 'Type', 'left');
    }
    if (id === 5) {
      const fall = hold - back;
      c.save();
      c.translate(x + 105 + 117 * fall, y - size * 0.32 + fall * size * 0.73 - 58 * abs(sin(fall * tau)));
      c.rotate(21 * fall);
      disk(0, 0, 30, ink);
      disk(-1, -2, 26, blend(-25, -20, 25, 19, '#627195', white, '#a2aed7'));
      rule(-17, 0, 17, 0, ink, 7);
      rule(0, -16, 0, 16, ink, 7);
      c.restore();
    }
  }
  function finale() {
    const x = wide ? -280 : 0;
    toy(x, wide ? 0 : tall ? -102 : -52, wide ? 600 : tall ? 735 : 459, { mode: 4, age: t });
    const xx = wide ? 302 : 0,
      yy = wide ? -80 : tall ? 263 : 160;
    type(k.name, xx, yy, wide ? 134 : tall ? 110 : 86, sun, 502);
    type(
      'Every line of code has a heartbeat.',
      xx,
      yy + (wide ? 108 : 75),
      wide ? 34 : 32,
      white,
      wide ? 521 : 597,
      'DM',
    );
    type('Meet your Keykin.', xx, yy + (wide ? 161 : 114), wide ? 48 : 41, white, 490);
  }
  function evolution() {
    const first = cut.history[0] ?? ed;
    if (t < 4) {
      toy(
        0,
        0,
        594,
        {
          live: true,
          exploded: 1 - smooth(t / 1.8),
          wake: smooth((t - 1.5) / 0.83),
          reach: smooth((t - 2.6) / 0.7),
        },
        first,
      );
      return '01  /  FIRST HELLO';
    }
    const index = 1 + Math.floor((t - 4) / 3);
    if (index >= cut.history.length) {
      const current = cut.history.at(-1) ?? first;
      const age = t - (labDuration(cut) - 3);
      toy(0, 0, 470 + 132 * smooth(age / 1.4), { act: 'reunion', actAge: age }, current);
      return current.kin.name.toUpperCase() + '  /  WELCOME BACK';
    }
    const v = ((t - 4) % 3) / 3,
      morph = smooth(v * 2) * smooth(2 - v * 2);
    const selected = cut.history[index - (v < 0.5 ? 1 : 0)];
    toy(0, 0, 587, { live: true, exploded: morph, yaw: 0.26 + tau * smooth(v), wake: 1 - morph }, selected);
    c.save();
    c.globalAlpha = pow(morph, 10) * 0.45;
    box(-W / 2, -H / 2, W, H, 0, ice);
    c.restore();
    return 'ED. ' + selected.edition + '  /  ' + selected.archetype + '  /  ' + selected.bpm + ' BPM';
  }
  function paint(time: number, transparent = false, draft = false) {
    // Reduce only the live 3D layer on a slow machine. A seek, a still
    // image and the encoder always render at the original resolution.
    const pixels = draft ? min(336, native) : native;
    if (pixels !== px) {
      exposure.width = exposure.height = px = pixels;
      last = '';
    }
    frameClock = Math.floor((time + 0.00001) * 24) / 24;
    t = Math.floor(frameClock * 12) / 12;
    c.setTransform(frame, 0, 0, frame, cv.width / 2, cv.height / 2);
    c.clearRect(-W / 2, -H / 2, W, H);

    const sig = cut.style === 'Signature',
      funny = cut.style === 'Funny',
      make = cut.style === 'Unboxing' || cut.style === 'Birth';
    const light = (sig && t >= 10 && t < 13) || (funny && t < 16);
    const product = cut.style === 'Box' || cut.style === 'Passport';
    if (!transparent) {
      const g = c.createRadialGradient(0, -H * 0.12, 15, 0, -H * 0.12, H * 0.9);
      g.addColorStop(0, light ? '#fffdf3' : product ? '#849dff' : '#3445a4');
      g.addColorStop(1, light ? '#ffce4e' : product ? '#1f2692' : '#0e1030');
      box(-W / 2, -H / 2, W, H, 0, g);
      const color = light ? '#1a21481c' : '#d3fdff26';
      for (let i = -600; i <= 600; i += 56) {
        for (let j = -600; j <= 600; j += 56) disk(i, j - 7 * sin(frameClock * 2 + i * 0.007), 1.6, color);
      }
    }
    let label = '';
    if (transparent && !product) toy(0, 0, 699, { yaw: 0.05, mode: 4, age: t });
    else if (sig && t < 2) {
      code(frameClock / 2);
      label = '01  /  CODE TO PULSE';
    } else if ((sig && t < 5) || (make && t < 4)) {
      const v = sig ? (t - 2) / 3 : t / 4;
      machine(v);
      label =
        v < 0.33
          ? 'SELECT  /  ' + hues[k.tone] + ' ' + details.symbol
          : v < 0.76
            ? 'ASSEMBLE  /  ' + ed.archetype
            : 'TEST  /  ' + ed.bpm + ' BPM';
    } else if (sig && t < 7) {
      birth((t - 5) / 2);
      label = 'HEART ONLINE  /  ' + ed.bpm + ' BPM';
    } else if ((sig && t < 10) || (make && t < 12)) {
      const v = sig ? (t - 7) / 3 : (t - 4) / 8;
      carton(smooth((v - (sig ? 0.27 : 0.375)) / (sig ? 0.66 : 0.51)), make, 0.86 + 0.14 * rise(v * 6));
      label = v <= 0.375 ? 'FACTORY SEALED' : 'FIRST CONTACT';
    } else if ((sig && t < 13) || (funny && t < 16)) {
      const v = sig ? (t - 10) / 3 : t / 16;
      if (funny && v < 0.18) toy(0, 0, 542, { yaw: 0.3, look: v * 4 });
      else joke(funny ? (v - 0.18) / 0.82 : v);
      label = [
        ['PERIOD MISSING', 'FOUND IT!'],
        ['NOW YOU SEE ME', 'TOO SHY'],
        ['CHAOS DETECTED', 'SORTED.'],
        ['SCROLL SLOWLY', '429 TOO MANY REQUESTS'],
        ['WORKING HARD', 'HARDLY WORKING'],
        ['ONE LOOSE SCREW', 'FIXED. PROBABLY.'],
      ][details.id][Number(v > 0.67)];
    } else if ((sig && t < 16) || cut.style === 'Passport') passport();
    else if (cut.style === 'Box') carton(0);
    else if (cut.style === 'Evolution') label = evolution();
    else if (cut.style === 'Cinematic' && t < 16) {
      const v = t / 16;
      const angle =
        v < 0.31
          ? -1.3 + (0.82 * v) / 0.31
          : v < 0.61
            ? 0.6 - (0.75 * (v - 0.31)) / 0.3
            : tau * smooth((v - 0.61) / 0.32);
      toy(0, v < 0.31 ? 276 : v < 0.61 ? -97 : 0, v < 0.31 ? 1350 : v < 0.61 ? 1180 : 650, {
        yaw: angle,
        wake: smooth((v - 0.35) / 0.18),
        mode: v > 0.88 ? 3 : 0,
        age: (v - 0.88) * 16,
      });
      label =
        v < 0.31
          ? 'SHELL  /  ' + details.shell
          : v < 0.61
            ? 'POWER ON  /  ' + ed.bpm + ' BPM'
            : ed.archetype.toUpperCase();
    } else if (make && t < 16) {
      birth(1);
      label = 'HELLO, ' + k.name.toUpperCase();
    } else finale();
    if (label) {
      box(-283, H * 0.412 - 24, 566, 48, 24, light ? blue : ink);
      type(label, 0, H * 0.412, 24, white, 506, 'Type');
    }
    const info = [ed.demo ? 'DEMO' : '', cut.credit].filter(Boolean).join('  /  ');
    if (info) {
      const width = min(545, info.length * 13 + 31);
      box(-W / 2 + 24, -H / 2 + 19, width, 35, 10, ink);
      type(info, -W / 2 + 24 + width / 2, -H / 2 + 37, 19, white, width - 22, 'Type');
    }
  }
  return {
    paint,
    release() {
      exposure.width = exposure.height = 1;
      last = '';
    },
  };
}

// Audio is rendered once from the same signature generator as the live desk.
// For replay, crossfade at the mechanical swap, without changing either BPM.
function labTrack(cut: LabCut) {
  const n = labDuration(cut);
  if (cut.style !== 'Evolution' || cut.history.length < 2) return signaturePCM(cut.edition, n);
  const track = new Float32Array(n * 48000);
  cut.history.forEach((ed, i) => {
    const start = editionStart(i);
    const end = i === cut.history.length - 1 ? n : editionStart(i + 1);
    const length = Math.round((end - start) * 48000);
    const source = signaturePCM(ed, Math.ceil(end - start) + 1);
    for (let j = 0; j < length + 9600 && start * 48000 + j < track.length; j++) {
      const gain = (i ? min(j / 9600, 1) : 1) * min((length + 9600 - j) / 9600, 1);
      track[start * 48000 + j] += source[j] * gain;
    }
  });
  return track;
}
type LabAudioCodec = 'aac' | 'opus';
function labAudioConfig(codec: LabAudioCodec) {
  return {
    codec: codec === 'aac' ? 'mp4a.40.2' : 'opus',
    numberOfChannels: 1,
    sampleRate: 48000,
    bitrate: 128000,
  };
}
async function labCodecs(cut: LabCut) {
  let audio: LabAudioCodec | undefined;
  let video = false;
  try {
    video =
      (await exportReady) &&
      !!(await VideoEncoder.isConfigSupported({ ...filmConfig, width: cut.width, height: cut.height }))
        .supported;
  } catch {
    /* Still offer local PNG and GIF. */
  }
  for (const codec of ['aac', 'opus'] as const) {
    try {
      if ((await AudioEncoder.isConfigSupported(labAudioConfig(codec))).supported) {
        audio = codec;
        break;
      }
    } catch {
      /* A browser can support just one audio encoder. */
    }
  }
  return { video, audio };
}
declare const gifenc: {
  GIFEncoder(): {
    writeFrame(
      index: Uint8Array,
      w: number,
      h: number,
      opts: { palette: number[][]; delay: number; repeat: number },
    ): void;
    finish(): void;
    bytes(): Uint8Array;
  };
  quantize(data: Uint8ClampedArray, n: number): number[][];
  applyPalette(data: Uint8ClampedArray, palette: number[][]): Uint8Array;
};
type LabFormat = 'mp4' | 'gif' | 'png';
type LabProgress = (percent: number) => void;
async function labExport(
  cut: LabCut,
  format: LabFormat,
  audio: LabAudioCodec | undefined,
  signal: AbortSignal,
  progress: LabProgress,
  position = 0,
) {
  const cv = document.createElement('canvas');
  const size = format === 'gif' ? 0.5 : 1;
  const width = (cv.width = cut.width * size),
    height = (cv.height = cut.height * size);
  const director = labDirector(cv, cut);
  const frames = labDuration(cut);
  const fps = format === 'gif' ? 10 : 24;
  const count = frames * fps;
  let issue: DOMException | undefined;
  let vid: VideoEncoder | undefined, sound: AudioEncoder | undefined;
  const close = () => {
    if (vid && vid.state !== 'closed') vid.close();
    if (sound && sound.state !== 'closed') sound.close();
  };
  const lost = () => {
    issue = new DOMException('Graphics paused. Reopen the studio and try again.');
  };
  const check = () => {
    signal.throwIfAborted();
    if (issue) throw issue;
  };
  signal.addEventListener('abort', close, { once: true });
  window.addEventListener('kin:contextlost', lost);
  const wait = async (i: number) => {
    progress(Math.round((i * 100) / count));
    await new Promise((done) => setTimeout(done, 0));
    check();
  };
  try {
    check();
    if (format === 'png') {
      director.paint(position, true);
      const blob = await new Promise<Blob | null>((done) => cv.toBlob(done, 'image/png'));
      check();
      if (!blob) throw Error('PNG export is unavailable.');
      return blob;
    }
    if (format === 'gif') {
      const gif = gifenc.GIFEncoder(),
        ctx = canvasContext(cv);
      for (let i = 0; i < count; i++) {
        if (i % 2 === 0) await wait(i);
        director.paint(i / fps);
        const { data } = ctx.getImageData(0, 0, width, height);
        const palette = gifenc.quantize(data, 256);
        gif.writeFrame(gifenc.applyPalette(data, palette), width, height, {
          palette,
          delay: 1000 / fps,
          repeat: 0,
        });
      }
      gif.finish();
      return new Blob([new Uint8Array(gif.bytes())], { type: 'image/gif' });
    }
    const target = new Mp4Muxer.ArrayBufferTarget();
    const mux = new Mp4Muxer.Muxer({
      target,
      video: { codec: 'avc', width, height, frameRate: fps },
      ...(audio ? { audio: { codec: audio, sampleRate: 48000, numberOfChannels: 1 } } : {}),
      firstTimestampBehavior: 'offset',
      fastStart: 'in-memory',
    });
    vid = new VideoEncoder({
      output: (chunk, meta) => mux.addVideoChunk(chunk, meta),
      error: (e) => (issue = e),
    });
    vid.configure({ ...filmConfig, width, height, latencyMode: 'quality' });
    for (let i = 0; i < count; i++) {
      check();
      director.paint(i / fps);
      const timestamp = Math.round((i * 1e6) / fps);
      const frame = new VideoFrame(cv, {
        timestamp,
        duration: Math.round(((i + 1) * 1e6) / fps) - timestamp,
      });
      try {
        vid.encode(frame, { keyFrame: i % 48 === 0 });
      } finally {
        frame.close();
      }
      if (i % 4 === 0) await wait(i);
      if (vid.encodeQueueSize > 12) await vid.flush();
    }
    await vid.flush();
    check();
    if (audio) {
      const track = labTrack(cut);
      let cursor = 0;
      sound = new AudioEncoder({
        output: (chunk, meta) => {
          const duration = min(chunk.duration ?? 20000, frames * 1e6 - cursor);
          if (duration <= 0) return;
          const bytes = new Uint8Array(chunk.byteLength);
          chunk.copyTo(bytes);
          mux.addAudioChunkRaw(bytes, chunk.type, cursor, duration, meta);
          cursor += duration;
        },
        error: (e) => (issue = e),
      });
      sound.configure(labAudioConfig(audio));
      for (let i = 0; i < track.length; i += 4800) {
        const data = track.slice(i, i + 4800);
        const samples = new AudioData({
          format: 'f32',
          sampleRate: 48000,
          numberOfChannels: 1,
          numberOfFrames: data.length,
          timestamp: Math.round((i * 1e6) / 48000),
          data,
        });
        try {
          sound.encode(samples);
        } finally {
          samples.close();
        }
        check();
      }
      await sound.flush();
      check();
    }
    mux.finalize();
    return new Blob([target.buffer], { type: 'video/mp4' });
  } finally {
    signal.removeEventListener('abort', close);
    window.removeEventListener('kin:contextlost', lost);
    close();
    director.release();
    cv.width = cv.height = 1;
  }
}

function openLab(initial: LabStyle = 'Signature', edition = currentEdition(), chooseStyle = false) {
  const dialog = $('cinemaLab');
  if (dialog.open) return;
  graphicsReady();
  openDialog(dialog);
  const signal = dialogSignal(dialog);
  const screen = $('labScreen'),
    style = $('labStyle'),
    ratio = $('labFormat'),
    audio = $('labAudio'),
    seek = $('labSeek'),
    playButton = $('labPlay'),
    replay = $('labReplay'),
    credit = $('labCredit');
  const ownHistory = shelfEditions().filter((e) => e.serial === edition.serial);
  const history = ownHistory.length ? ownHistory : [edition];
  const handle = gh?.identity ? '@' + gh.handle : '';
  const sample = edition.demo ? 'DEMO  /  ' : '';
  const descriptions: Record<LabStyle, string> = {
    Signature: 'Code, assembly, a little mischief and a holographic passport.',
    Cinematic: 'An orbit around the finish, the first flicker of light and the big reveal.',
    Funny: 'A tiny adventure starring ' + edition.kin.name + '.',
    Unboxing: 'From the assembly line to the first hello.',
    Birth: 'Break the seal and meet your Keykin.',
    Evolution:
      history.length > 1
        ? 'From your first build to today, with each edition’s own sound.'
        : 'Replay the first hello. Import a changed profile to see editions evolve.',
    Passport: 'A holographic keepsake. Press play to watch the light move.',
    Box: 'Your window box, symbol, serial and foil seal.',
  };
  style.value = chooseStyle ? '' : initial;
  ratio.value = initial === 'Passport' || initial === 'Signature' ? 'portrait' : 'square';
  audio.checked = credit.checked = false;
  $('labAttribution').hidden = !handle;
  say('labHandle', 'Credit ' + handle);
  let cut: LabCut,
    director: ReturnType<typeof labDirector>,
    duration = 0,
    position = 0,
    frame: number | undefined;
  let source: AudioBufferSourceNode | undefined, context: AudioContext | undefined;
  let audioStart = 0,
    previewOffset = 0;
  let birthClock: (() => number) | undefined;
  let start = 0,
    playing = false,
    sealed = true,
    poster = true;
  let controller: AbortController | undefined, file: File | undefined;
  let codecs: Awaited<ReturnType<typeof labCodecs>> = { video: false, audio: undefined };
  const birth = () => cut.style === 'Birth';
  const status = (message: string) => say('labStatus', message);
  const invalidate = () => {
    file = undefined;
    $('labDelivery').hidden = true;
    status('');
  };
  let slowPreview = false;
  function paint() {
    screen.ariaLabel = descriptions[cut.style] + ' ' + labAlt(edition);
    const before = performance.now();
    director.paint(min(position, duration - 1 / 24), false, playing && slowPreview);
    if (performance.now() - before > 48) slowPreview = true;
    seek.value = String(position);
    const time = (sec: number) => Math.floor(sec / 60) + ':' + String(Math.floor(sec) % 60).padStart(2, '0');
    say('labTime', time(position) + ' / ' + time(duration));
    if (birth()) {
      const phase = position >= duration ? 3 : sealed && position >= 7 ? 1 : position < 7 ? 0 : 2;
      const button = $('breakSeal');
      button.hidden = !(phase === 1 || phase === 3);
      const title = [
        'Assembling ' + edition.kin.name + '…',
        'A delivery for you.',
        'First contact.',
        'Hello, ' + edition.kin.name + '.',
      ][phase];
      if ($('birthPrompt').textContent !== title) {
        say('birthPrompt', title);
        say(
          'birthSub',
          [
            'Testing the ' +
              hues[edition.kin.tone] +
              ' shell, fitting the ' +
              labTraits(edition).symbol +
              ' key and checking the ' +
              edition.bpm +
              ' BPM pulse.',
            'The seal is yours to break.',
            'Wait for the eyes to open. Someone is looking back.',
            labTraits(edition).spirit + ' by nature. ' + edition.archetype + ' by design.',
          ][phase],
        );
        button.textContent = phase === 3 ? 'See passport' : 'Break the seal';
        $('skipBirth').textContent = phase === 3 ? 'Done' : 'Skip';
        if (phase === 1 || phase === 3) button.focus({ preventScroll: true });
      }
    }
  }
  function pause() {
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
    const restore = playing && slowPreview;
    if (playing && birth()) tactileSynth.silence('control', 'voice', 'music');
    birthClock = undefined;
    playing = false;
    source?.stop();
    source?.disconnect();
    source = undefined;
    if (context?.state === 'running') void context.suspend().catch(() => {});
    if (restore && !signal.aborted && dialog.open && !poster) paint();
    setIcon(playButton, 'filled/player-play');
    playButton.ariaLabel = 'Play preview';
  }
  function tick(now: number) {
    if (!playing || signal.aborted) return;
    const old = position;
    let elapsed = (now - start) / 1000;
    if (source && context) {
      if (context.state === 'running') {
        elapsed = previewOffset + context.currentTime - audioStart;
        start = now - elapsed * 1000;
      } else if (elapsed - previewOffset < 0.42) {
        elapsed = previewOffset;
      } else {
        source.stop();
        source.disconnect();
        source = undefined;
        status('Audio is unavailable. Continuing silently.');
      }
    }
    position = min(duration, max(old, birthClock ? 10 + birthClock() : elapsed));
    if (birth()) {
      if (sealed && position >= 7) position = 7;
      if (old < 2.2 && position >= 2.2) labSound('assemble');
      if (old < 3.5 && position >= 3.5) labSound('confirm');
      if (old < 10 && position >= 10) {
        labSound('birth', 0, edition);
        birthClock = tactileSynth.birthTrack(edition, position - 10);
      }
    }
    if (Math.floor(old * 24) !== Math.floor(position * 24)) paint();
    if (position >= duration || (birth() && sealed && position >= 7)) pause();
    else frame = requestAnimationFrame(tick);
  }
  function play(reset = false) {
    if (controller) return;
    pause();
    if (reset || poster || position >= duration) {
      position = 0;
      sealed = true;
    }
    poster = false;
    if (birth() && sealed && position >= 7) {
      $('breakSeal').focus();
      return;
    }
    if (birth() && position === 0) labSound('machine');
    if (birth() && position >= 10) birthClock = tactileSynth.birthTrack(edition, position - 10);
    if (birth()) playButton.focus({ preventScroll: true });
    if (audio.checked && !birth()) {
      try {
        context ??= new AudioContext();
        void context.resume().catch(() => status('Enable audio in your browser to hear the preview.'));
        const buffer = context.createBuffer(1, duration * 48000, 48000);
        buffer.getChannelData(0).set(labTrack(cut));
        source = context.createBufferSource();
        source.buffer = buffer;
        source.connect(context.destination);
        previewOffset = position;
        audioStart = context.currentTime;
        source.start(audioStart, previewOffset);
      } catch {
        source?.disconnect();
        source = undefined;
        status('The preview will play silently. Audio playback is unavailable.');
      }
    }
    playing = true;
    start = performance.now() - position * 1000;
    setIcon(playButton, 'filled/player-pause');
    playButton.ariaLabel = 'Pause preview';
    paint();
    frame = requestAnimationFrame(tick);
  }
  function capabilities() {
    const video = codecs.video && (!audio.checked || !!codecs.audio);
    $('labMovie').disabled = !style.value || !video;
    $('labGif').disabled = !style.value || typeof gifenc === 'undefined';
    $('labPng').disabled = !style.value;
    say(
      'labSupport',
      !style.value
        ? 'Choose a style before rendering.'
        : (video
            ? 'MP4 · 24 fps' + (audio.checked ? ' · ' + codecs.audio?.toUpperCase() : ' · silent') + '. '
            : codecs.video
              ? 'No audio encoder. Uncheck music for silent MP4. '
              : 'MP4 unavailable here. ') +
            'GIF loops silently. PNG saves a transparent ' +
            (['Box', 'Passport'].includes(cut.style) ? 'collectible.' : 'character.'),
    );
  }
  function setup() {
    pause();
    invalidate();
    director?.release();
    const next = (style.value as LabStyle) || 'Signature';
    const width = ratio.value === 'landscape' ? 1280 : 720;
    const height = ratio.value === 'portrait' ? 1280 : 720;
    const snapshot = (cut = {
      style: next,
      width,
      height,
      edition,
      history,
      credit: credit.checked ? handle : '',
    });
    duration = labDuration(cut);
    screen.width = width;
    screen.height = height;
    $('labTranscript').hidden = next !== 'Passport';
    $('labTranscript').open = false;
    say('labDetails', labAlt(edition));
    screen.ariaLabel = descriptions[next] + ' ' + labAlt(edition);
    director = labDirector(screen, cut);
    seek.max = String(duration);
    sealed = true;
    poster = true;
    position =
      next === 'Signature'
        ? 14.5
        : next === 'Cinematic'
          ? 12.35
          : next === 'Funny'
            ? 6
            : next === 'Unboxing'
              ? 5
              : 0;
    $('labEditor').hidden = birth();
    $('birthControls').hidden = !birth();
    seek.disabled = birth();
    say('labTag', sample + 'KEYKIN  /  ' + edition.kin.name + '  /  ' + edition.bpm + ' BPM');
    say('labHeading', birth() ? 'The first hello' : 'Film studio');
    say(
      'labDescription',
      style.value ? descriptions[next] : 'Previewing Signature. Try a film, a box or a passport.',
    );
    const identityFields = 'Name, traits, serial, birth date, edition and Kin Code.';
    const packageFields = 'Name, traits, serial, birth year and Kin Code.';
    const fields: Record<LabStyle, string> = {
      Signature: identityFields,
      Passport: identityFields,
      Unboxing: packageFields,
      Box: packageFields,
      Birth: packageFields,
      Cinematic: 'Name, appearance, archetype and BPM.',
      Funny: 'Name, appearance and personality.',
      Evolution: 'Name, edition changes, appearance, archetypes and rhythms.',
    };
    say(
      'labPublic',
      'Public · ' + fields[next] + (credit.checked ? ' ' + handle + '.' : '') + ' No activity totals.',
    );
    codecs = { video: false, audio: undefined };
    capabilities();
    void labCodecs(snapshot).then((found) => {
      if (signal.aborted || cut !== snapshot) return;
      codecs = found;
      capabilities();
    });
    paint();
    if (birth() && !reduceMotion.matches && !frozen) play();
  }
  function change() {
    if (style.value === 'Birth') {
      credit.checked = audio.checked = false;
      ratio.value = 'square';
    }
    setup();
  }
  function lock(busy: boolean) {
    $('labEditor').disabled = busy;
    seek.disabled = busy || cut?.style === 'Birth';
    playButton.disabled = replay.disabled = busy;
    $('labCancel').hidden = !busy;
    if (busy) $('labCancel').focus();
  }
  async function render(format: LabFormat) {
    if (!style.value || controller) return;
    pause();
    invalidate();
    lock(true);
    const task = (controller = new AbortController());
    labSound('export');
    try {
      const out = await labExport(
        cut,
        format,
        audio.checked ? codecs.audio : undefined,
        task.signal,
        (percent) => {
          if (percent % 5 === 0) status('Rendering ' + format.toUpperCase() + ' · ' + percent + '%');
        },
        position,
      );
      task.signal.throwIfAborted();
      file = new File(
        [out],
        'keykin-' + (edition.demo ? 'demo-' : '') + cut.style.toLowerCase() + '.' + format,
        { type: out.type },
      );
      if (format === 'png') {
        director.paint(position, true);
        screen.ariaLabel = 'PNG preview. ' + labAlt(edition);
      }
      let native = false;
      try {
        native = !!navigator.share && !!navigator.canShare?.({ files: [file] });
      } catch {
        /* The download remains available. */
      }
      $('labShare').hidden = !native;
      $('labDelivery').hidden = false;
      status(
        format.toUpperCase() +
          ' ready. ' +
          (native ? 'Share via your device or download' : 'Download') +
          ' to attach it on LinkedIn, X or another app.',
      );
      $('labDownload').focus();
      labSound('confirm');
    } catch {
      if (signal.aborted) return;
      status(
        task.signal.aborted
          ? 'Render canceled.'
          : 'Could not render that file. Try a PNG or a different browser.',
      );
      labSound(task.signal.aborted ? 'cancel' : 'error');
    } finally {
      controller = undefined;
      if (!signal.aborted) lock(false);
    }
  }
  function on(el: EventTarget, event: string, fn: () => void) {
    el.addEventListener(event, fn, { signal });
  }
  on(playButton, 'click', () => (playing ? pause() : play()));
  on(replay, 'click', () => play(true));
  on(seek, 'input', () => {
    // Restoring the full-resolution frame on pause also writes the slider.
    const requested = Number(seek.value);
    pause();
    poster = false;
    position = requested;
    paint();
  });
  on(style, 'change', change);
  on(ratio, 'change', setup);
  on(credit, 'change', setup);
  on(audio, 'change', () => {
    pause();
    invalidate();
    capabilities();
  });
  on($('breakSeal'), 'click', () => {
    if (position >= duration) {
      style.value = 'Passport';
      setup();
      style.focus();
      return;
    }
    sealed = false;
    labSound('seal');
    playButton.focus();
    play();
  });
  on($('skipBirth'), 'click', () => dialog.close());
  on($('labMovie'), 'click', () => void render('mp4'));
  on($('labGif'), 'click', () => void render('gif'));
  on($('labPng'), 'click', () => void render('png'));
  on($('labCancel'), 'click', () => controller?.abort());
  on($('labDownload'), 'click', () => {
    if (file) download(file, file.name);
  });
  on($('labShare'), 'click', async () => {
    if (!file) return;
    try {
      await navigator.share({
        files: [file],
        title: 'Keykin',
        text: (edition.demo ? 'Sample · ' : '') + 'Meet ' + edition.kin.name + '.',
      });
    } catch (e) {
      if (!signal.aborted)
        status(
          e instanceof Error && e.name === 'AbortError'
            ? 'Sharing canceled.'
            : 'Download the file and attach it in your app.',
        );
    }
  });
  on(document, 'visibilitychange', () => {
    if (document.hidden) {
      pause();
      controller?.abort();
    }
  });
  on(window, 'pagehide', () => {
    pause();
    controller?.abort();
  });
  signal.addEventListener(
    'abort',
    () => {
      controller?.abort();
      pause();
      director.release();
      file = undefined;
      void context?.close();
      screen.width = screen.height = 1;
      screen.ariaLabel = 'Your film preview';
      for (const key of [
        'labTag',
        'labHandle',
        'labDetails',
        'labPublic',
        'labDescription',
        'birthPrompt',
        'birthSub',
        'labStatus',
      ] as const)
        say(key, '');
    },
    { once: true },
  );
  lock(false);
  setup();
}
for (const trigger of document.querySelectorAll<HTMLButtonElement>('[data-lab]')) {
  trigger.addEventListener(
    'click',
    () => {
      const style = trigger.dataset.lab as LabStyle;
      if (trigger.closest('dialog') === $('export')) $('export').close();
      openLab(style, currentEdition(), style === 'Signature');
    },
    { signal: pageLife.signal },
  );
}
