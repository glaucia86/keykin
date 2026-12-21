/**
 * Keykin · "Little Switch" · 120 BPM, 18 seconds.
 * Original music and mechanical foley. Synthesis is offline and deterministic.
 * A single mono buffer works in a dedicated worker, the player and Node.
 */
function kinScore(rate = 48000): Float32Array<ArrayBuffer> {
  type Note = readonly [offset: number, key: number, duration: number, level: number, glide?: number];
  type ToneStyle = 0 | 1 | 2;
  if (!Number.isInteger(rate) || rate < 16000 || rate > 192000) throw RangeError('Unsupported audio rate.');
  const count = 18 * rate,
    dt = 1 / rate,
    pi2 = 2 * Math.PI;
  const track = () => new Float32Array(count);
  const groove = track(),
    front = track(),
    percussion = track(),
    room = track(),
    pump = track();
  const at = (t: number) => Math.min(count, Math.round(t * rate));
  const pitch = (k: number) => 440 * 2 ** ((k - 69) / 12);
  const smooth = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x));
  const decay = (t: number) => Math.exp(-dt / t);
  let seed = 0x764bae;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
  const noise = () => rnd() * 2 - 1;
  const N = 16384,
    mask = N - 1,
    step = N / rate;
  const sin = new Float32Array(N),
    reed = new Float32Array(N),
    round = new Float32Array(N);
  for (let i = 0; i < N; i++) sin[i] = Math.sin((pi2 * i) / N);
  // A hollow, almost wooden reed with a brighter front than sustain.
  for (let i = 0; i < N; i++) {
    round[i] = sin[i] + 0.29 * sin[(2 * i + 760) & mask] + 0.16 * sin[(3 * i) & mask];
    reed[i] =
      0.36 * sin[(2 * i) & mask] -
      0.29 * sin[(3 * i + 857) & mask] -
      0.165 * sin[(4 * i) & mask] +
      0.124 * sin[(5 * i + 213) & mask] +
      0.083 * sin[(6 * i) & mask] +
      0.054 * sin[(7 * i) & mask];
  }

  // A switch has three contacts: stem, case and spring return. Each hits
  // a different cluster of independently decaying keycap resonances.
  function contact(time: number, size: number, level: number, up: boolean) {
    const modes = up ? [790, 1566, 2350, 3300, 4907] : [286, 510, 766, 1324, 2706];
    const amplitude = up ? [0.36, 0.72, 0.56, 0.29, 0.18] : [0.66, 0.89, 0.65, 0.45, 0.24];
    const losses = up ? [0.019, 0.012, 0.009, 0.009, 0.006] : [0.035, 0.023, 0.019, 0.011, 0.007];
    const start = at(time);
    for (let j = 0; j < modes.length; j++) {
      const speed = modes[j] * size * step,
        loss = decay(losses[j]),
        last = at(time + losses[j] * 6);
      let p = 0,
        g = level * amplitude[j];
      for (let i = start; i < last; i++) {
        const v = g * sin[p & mask] * smooth((i - start) * dt * 1900);
        front[i] += v;
        room[i] += 0.36 * v;
        g *= loss;
        p += speed;
      }
    }
    const loss = decay(up ? 0.0028 : 0.0042);
    let amp = level * (up ? 0.91 : 1.2),
      f = 0,
      h = 0;
    for (let i = start, last = at(time + 0.028); i < last; i++) {
      f += 0.73 * (noise() - f);
      h += 0.132 * (f - h);
      front[i] += amp * (f - h) * smooth((i - start) * dt * 3400);
      amp *= loss;
    }
  }
  function tap(t: number, g = 0.12, hold = 0.085, size = 1) {
    contact(t, size * 1.23, g * 0.43, true);
    contact(t + 0.006, size, g, false);
    contact(t + 0.014, size * 0.93, g * 0.23, false);
    contact(t + hold, size * 1.056, g * 0.54, true);
  }

  // The pet's voice slides between pitches with a second resonator moving
  // in the opposite direction. Its small pitch wobble is independent of tempo.
  function chirp(t: number, k0: number, k1: number, len: number, gain: number, curl = 0) {
    const start = at(t),
      last = at(t + len);
    const speed = pitch(k0) * step,
      diff = (pitch(k1) - pitch(k0)) * step;
    let p = 0,
      v = 0;
    for (let i = start; i < last; i++) {
      const x = (i - start) / (last - start),
        curve = smooth(x * 1.29);
      const env = gain * smooth(x * 14) * smooth((1 - x) * 4.5);
      const w = sin[(p + N * (0.009 + 0.031 * (1 - curve)) * sin[(2 * p) & mask]) & mask];
      const y =
        env *
        (w +
          0.35 * sin[(2 * p) & mask] +
          (0.09 + 0.14 * curve) * sin[(3 * p) & mask] +
          0.055 * sin[(4 * p) & mask]);
      front[i] += y;
      room[i] += 0.5 * y;
      p += (speed + diff * curve) * (1 + curl * 4 * x * (1 - x) + 0.012 * sin[v & mask]);
      v += step * (8 + 13 * x);
    }
  }
  function bounce(t: number, transpose = 0, gain = 1) {
    chirp(t, 72 + transpose, 78 + transpose, 0.109, 0.128 * gain, 0.045);
    chirp(t + 0.143, 81 + transpose, 76 + transpose, 0.201, 0.119 * gain, 0.15);
  }

  // Thumbed bass: short pitch scoop, moving pickup harmonics and muted end.
  function bass(t: number, key: number, length: number, level = 0.21, slide = 0) {
    const a = at(t),
      b = at(t + length),
      freq = pitch(key) * step;
    let p = 0,
      stem = 1,
      hit = 1,
      amp = level,
      low = 0;
    const dark = decay(0.059),
      click = decay(0.008),
      release = decay(0.56);
    for (let i = a; i < b; i++) {
      const elapsed = (i - a) * dt,
        remaining = (b - i) * dt;
      const shape = smooth(elapsed * 390) * smooth(remaining * 42);
      const rise = smooth(1 - remaining / 0.079);
      low += 0.27 * (noise() - low);
      const tone =
        sin[p & mask] +
        0.46 * sin[(2 * p) & mask] +
        0.29 * sin[(3 * p + 350) & mask] +
        (0.06 + 0.39 * stem) * round[(4 * p) & mask] +
        stem * (0.21 * sin[(6 * p) & mask] + 0.16 * sin[(7 * p) & mask]);
      groove[i] += amp * shape * (tone + 0.46 * hit * low);
      p += freq * (1 + 0.142 * hit + slide * rise);
      hit *= click;
      stem *= dark;
      amp *= release;
    }
  }

  // Two layers of compact brass, or a longer felt electric piano voice.
  function tone(t: number, k: number, length: number, gain: number, style: ToneStyle = 0, bend = 0) {
    const a = at(t),
      b = at(t + length);
    const speed = step * pitch(k),
      split = 1.0028 + rnd() * 0.0024;
    const open = decay(style === 2 ? 0.066 : 0.105);
    const life = decay(style === 1 ? 0.55 : style === 2 ? 0.19 : 0.48);
    const attack = style === 1 ? 94 : style === 2 ? 410 : 211;
    const tail = Math.min(length * 0.42, style === 1 ? 0.19 : 0.072);
    const air = Math.min(1, rate / (16 * pitch(k)));
    let p = 0,
      q = 0,
      w = 0,
      level = gain,
      sharp = 1;
    for (let i = a; i < b; i++) {
      const u = (i - a) * dt;
      const env = level * smooth(u * attack) * smooth(((b - i) * dt) / tail);
      let value: number;
      if (style === 2) {
        const block = p + N * 0.039 * sharp * sin[(p * 3.017) & mask];
        value = sin[block & mask] + 0.31 * sin[(p * 2.004) & mask] + 0.155 * sharp * sin[(p * 4.037) & mask];
      } else {
        const bright = air * (style === 1 ? 0.3 : 0.76);
        value =
          0.82 * round[p & mask] + 0.41 * sin[q & mask] + bright * (0.29 + 0.86 * sharp) * reed[q & mask];
      }
      value *= env;
      if (style === 0) front[i] += value;
      else groove[i] += value;
      room[i] += value * (style === 2 ? 0.74 : 0.39);
      const glide = 1 + bend * sharp * sharp + 0.009 * sin[w & mask] * smooth(u * 8);
      p += speed * glide;
      q += speed * split * glide;
      w += 5.36 * step;
      level *= life;
      sharp *= open;
    }
  }
  function chord(t: number, notes: readonly number[], duration: number, level: number, style: ToneStyle = 1) {
    notes.forEach((k, i) => tone(t + 0.008 * i, k, duration, level * (i === 0 ? 0.83 : 1), style));
  }
  const A = [52, 57, 61, 66, 71],
    D = [50, 57, 60, 64, 66],
    G = [55, 59, 62, 66, 69];
  const Es = [52, 57, 62, 66, 71],
    E = [52, 56, 62, 66, 71];
  function melody(start: number, seq: readonly Note[]) {
    for (const [offset, k, duration, level, bend] of seq)
      tone(start + offset, k, duration, level, 0, bend || 0);
  }

  // The hook lights up, answers itself, and returns with a new last bar.
  function hook(start: number, variation: boolean) {
    melody(start, [
      [0, 76, 0.184, 0.137, -0.083],
      [0.257, 76, 0.106, 0.095],
      [0.4, 79, 0.213, 0.128, -0.045],
      [0.645, 78, 0.16, 0.128, 0.043],
      [0.82, 76, 0.152, 0.082],
      [1.006, 73, 0.29, 0.136, 0.047],
      [1.38, 69, 0.143, 0.078],
    ]);
    if (!variation) {
      chord(start + 1.515, D, 0.43, 0.064);
      bounce(start + 1.62, -2, 0.92);
      melody(start, [
        [2.009, 72, 0.188, 0.1],
        [2.254, 74, 0.24, 0.135, -0.058],
        [2.655, 76, 0.112, 0.101],
        [2.795, 78, 0.155, 0.115],
      ]);
    } else {
      chord(start + 1.515, G, 0.36, 0.062);
      melody(start, [
        [1.51, 74, 0.22, 0.142, -0.1],
        [1.88, 78, 0.113, 0.102],
        [2.005, 81, 0.271, 0.124, -0.079],
        [2.38, 83, 0.208, 0.117],
        [2.635, 81, 0.278, 0.1, 0.068],
      ]);
    }
  }

  function kick(t: number, gain: number, root = 54, len = 0.097) {
    const a = at(t),
      last = at(t + len * 6);
    const curve = decay(0.023),
      end = decay(len),
      snap = decay(0.0045);
    let p = 0,
      drop = 1,
      mul = gain,
      thwack = 1,
      noiseBand = 0;
    for (let i = a; i < last; i++) {
      const u = (i - a) * dt;
      const env = smooth(u * 750) * smooth((last - i) * dt * 60);
      noiseBand += 0.32 * (noise() - noiseBand);
      const v =
        env *
        mul *
        (sin[p & mask] + 0.24 * sin[(2 * p) & mask] + 0.087 * sin[(3 * p) & mask] + 0.4 * thwack * noiseBand);
      percussion[i] += v;
      room[i] += 0.138 * v;
      pump[i] = Math.max(pump[i], smooth(u * 360) * smooth(1 - u / 0.19) * Math.min(1, 2 * gain));
      p += root * step * (1 + 3.61 * drop);
      drop *= curve;
      mul *= end;
      thwack *= snap;
    }
  }
  // A brushed shaker when closed, a gated clap or a hand-drum when open.
  function brush(t: number, gain: number, length: number, mode: 0 | 1 | 2 = 0) {
    let hp = 0,
      mid = 0,
      lp = 0,
      level = gain,
      p = 0,
      hit = 1;
    const loss = decay(length),
      rattle = decay(0.018);
    const a = at(t),
      last = at(t + 5.3 * length);
    for (let i = a; i < last; i++) {
      const n = noise();
      hp += 0.8 * (n - hp);
      mid += 0.4 * (hp - mid);
      lp += 0.118 * (mid - lp);
      const env = smooth((i - a) * dt * 1350) * smooth((last - i) * dt * 55);
      const x =
        mode === 0 ? n - mid : mode === 1 ? 1.13 * (hp - lp) : 0.59 * hit * sin[p & mask] + 1.27 * (mid - lp);
      const v = level * env * x;
      percussion[i] += v;
      room[i] += (mode ? 0.75 : 0.27) * v;
      p += step * (199 + 127 * hit);
      hit *= rattle;
      level *= loss;
    }
  }
  function clap(t: number, level = 1) {
    brush(t, 0.297 * level, 0.058, 2);
    brush(t + 0.008, 0.238 * level, 0.011, 1);
    brush(t + 0.019, 0.212 * level, 0.014, 1);
    brush(t + 0.031, 0.157 * level, 0.063, 1);
  }
  function air(t0: number, peak: number, t1: number, level: number, top: number) {
    let y = 0,
      x = 0,
      z = 0;
    for (let i = at(t0), last = at(t1); i < last; i++) {
      const t = i * dt;
      const a = smooth(t < peak ? (t - t0) / (peak - t0) : (t1 - t) / (t1 - peak));
      const c = Math.min(0.9, (170 + top * a * a) * 4.4 * dt);
      x += c * (noise() - x);
      y += c * (x - y);
      z += 0.23 * c * (y - z);
      const v = level * a * a * (y - z);
      front[i] += v;
      room[i] += 0.66 * v;
    }
  }

  // 00.00  Sleep, a blinking cursor, and two key contacts.
  tone(0.023, 64, 0.31, 0.048, 2);
  chord(0.034, [45, 52, 59, 61], 0.54, 0.032);
  tap(0.62, 0.219, 0.134, 0.91);
  chirp(0.702, 64, 56, 0.36, 0.071, 0.095);
  tone(0.805, 69, 0.41, 0.04, 2);
  tap(1.28, 0.193, 0.096, 1.12);
  chirp(1.346, 69, 73, 0.15, 0.093, -0.072);
  chirp(1.548, 73, 78, 0.218, 0.087, 0.049);
  tap(1.86, 0.128, 0.067, 0.96);
  tap(2.018, 0.132, 0.059, 1.13);
  tap(2.16, 0.098, 0.066, 1.25);
  air(1.78, 2.446, 2.652, 0.205, 3200);

  // 02.50  A charging sequencer with a swing on the tiny sixteenths.
  kick(2.5, 0.45, 55, 0.147);
  chord(2.496, A, 0.59, 0.046);
  chord(3.26, A, 0.18, 0.043, 2);
  chord(3.88, A, 0.189, 0.04, 2);
  chord(4.49, D, 0.54, 0.05);
  chord(5.25, Es, 0.34, 0.052);
  for (const [t, k, length, gain] of [
    [2.5, 33, 0.422, 0.193],
    [3.012, 45, 0.159, 0.129],
    [3.375, 40, 0.23, 0.159],
    [3.756, 33, 0.249, 0.196],
    [4.134, 37, 0.173, 0.15],
    [4.5, 38, 0.36, 0.185],
    [5.007, 50, 0.153, 0.106],
    [5.25, 40, 0.323, 0.177],
    [5.645, 52, 0.137, 0.114],
  ] satisfies Note[])
    bass(t, k, length, gain);
  const ladder = [57, 64, 69, 73, 71, 76, 73, 76, 74, 78, 81, 84, 83, 86];
  ladder.forEach((k, n) => {
    const time = 2.51 + 0.245 * n;
    tone(time, k, 0.223, 0.076 + n * 0.002, 2);
    if (n % 2) tap(time, 0.051, 0.061, 1.026 + rnd() * 0.25);
    if (n % 2 === 0) brush(time + 0.115, 0.048, 0.019);
  });
  clap(3, 0.69);
  kick(3.49, 0.313);
  clap(4, 0.72);
  kick(4.51, 0.345);
  clap(5, 0.81);
  kick(5.37, 0.245);
  tap(5.64, 0.131, 0.067, 0.88);
  tap(5.79, 0.119, 0.052, 1.19);
  air(4.98, 5.85, 6.044, 0.28, 3910);

  // 06.00  Spring-loaded entrance. 09.00  Same feet, bigger dance.
  const lineA: Note[] = [
    [0, 33, 0.272, 0.23],
    [0.386, 45, 0.142, 0.169],
    [0.653, 40, 0.177, 0.184],
    [0.89, 43, 0.118, 0.122],
    [1.013, 45, 0.248, 0.188],
    [1.387, 37, 0.107, 0.128],
  ];
  const lineD: Note[] = [
    [1.5, 38, 0.339, 0.221],
    [1.887, 50, 0.154, 0.16],
    [2.16, 45, 0.098, 0.131],
    [2.26, 48, 0.147, 0.168],
    [2.52, 45, 0.157, 0.205],
    [2.76, 44, 0.186, 0.148, -0.22],
  ];
  const lineG: Note[] = [
    [1.5, 31, 0.301, 0.235],
    [1.891, 43, 0.157, 0.166],
    [2.138, 38, 0.111, 0.137],
    [2.26, 43, 0.14, 0.184],
    [2.52, 47, 0.167, 0.156],
    [2.756, 39, 0.184, 0.16, 0.067],
  ];
  for (const start of [6, 9]) {
    const dance = start === 9;
    for (const [offset, k, duration, level, slide] of lineA.concat(dance ? lineG : lineD))
      bass(start + offset, k, duration, level, slide);
    chord(start, A, 0.322, 0.057);
    chord(start + 0.632, A, 0.183, 0.05, 2);
    chord(start + 1.236, A, 0.169, 0.048);
    chord(start + 2.064, dance ? G : D, 0.222, 0.054, 2);
    chord(start + 2.6, dance ? G : D, 0.16, 0.046);
    kick(start, 0.548, 55, 0.146);
    kick(start + 0.755, 0.325);
    kick(start + 1.006, 0.406);
    kick(start + 1.515, 0.281);
    kick(start + 1.892, 0.389);
    kick(start + 2.254, 0.376);
    if (dance) {
      kick(9.505, 0.284);
      kick(11.013, 0.31);
      kick(11.752, 0.242, 83, 0.069);
    }
    for (const delay of [0.5, 1.5, 2.5]) clap(start + delay, dance ? 1 : 0.88);
    for (let j = 0; j < 12; j++) {
      const when = start + j * 0.25;
      brush(when, 0.052 + 0.054 * (j % 2), j % 4 === 3 ? 0.048 : 0.019);
      if (dance || j % 2 === 0) brush(when + 0.139, 0.051 + rnd() * 0.018, 0.011);
    }
    for (const j of [0.255, 1.264, 2.378, 2.758]) tap(start + j, 0.063, 0.06, 0.84 + 0.25 * rnd());
    hook(start, dance);
  }
  air(5.98, 6.046, 6.59, 0.239, 4180);
  chirp(6.185, 57, 84, 0.155, 0.058, 0.046);
  air(8.41, 8.977, 9.228, 0.209, 3700);
  bounce(10.1, 5, 0.57);
  air(11.344, 11.95, 12.262, 0.285, 3240);

  // 12.00  Takeoff. A pitched glide and accelerating sparks, then a breath.
  kick(12, 0.52, 42, 0.196);
  bass(12, 28, 0.626, 0.24);
  bass(12.74, 40, 0.261, 0.19);
  bass(13.019, 28, 0.489, 0.225);
  bass(13.61, 40, 0.371, 0.174, 0.48);
  chord(12, Es, 0.91, 0.068);
  chord(12.99, E, 0.966, 0.074);
  clap(12.5, 0.92);
  kick(13, 0.358);
  clap(13.503, 0.81);
  const ascent = [57, 59, 62, 64, 66, 69, 71, 74, 76, 80, 83, 86];
  ascent.forEach((k, i) => {
    const t = 12.01 + 0.249 * i - 0.0063 * i * i;
    tone(t, k, 0.22, 0.108 - 0.0025 * i, 2);
    if (i % 2) tap(t, 0.055, 0.055, 1 + 0.029 * i);
  });
  chirp(12.064, 42, 66, 0.83, 0.067, 0.079);
  chirp(13.316, 59, 88, 0.734, 0.046, 0.104);
  air(12.57, 14.019, 14.176, 0.345, 4450);
  tap(14.292, 0.13, 0.085, 1.14);

  // 14.50  A broad landing, a couple of little hops and a two-note badge.
  air(14.357, 14.548, 15.43, 0.288, 4160);
  kick(14.5, 0.595, 55, 0.234);
  bass(14.514, 33, 0.721, 0.244);
  bass(15.254, 45, 0.155, 0.16);
  bass(15.51, 40, 0.346, 0.186);
  bass(15.902, 43, 0.096, 0.124);
  bass(16.012, 45, 0.329, 0.166, -0.45);
  chord(14.506, A, 1.165, 0.091);
  chord(14.615, [69, 73, 76, 83], 1.05, 0.046);
  chord(15.772, [50, 57, 61, 66, 69], 0.641, 0.079);
  melody(14.5, [
    [0, 76, 0.174, 0.132, -0.08],
    [0.246, 76, 0.146, 0.089],
    [0.384, 79, 0.211, 0.132, -0.041],
    [0.64, 78, 0.194, 0.13, 0.037],
    [0.875, 76, 0.22, 0.099],
    [1.133, 73, 0.364, 0.139],
    [1.608, 69, 0.232, 0.079],
  ]);
  clap(15, 0.87);
  kick(15.518, 0.33);
  clap(16, 0.67);
  for (const t of [14.75, 15.25, 15.75, 16.25]) brush(t, 0.087, 0.035);
  tap(16.687, 0.154, 0.089, 0.91);
  bass(16.704, 40, 0.194, 0.156);
  tone(16.712, 76, 0.234, 0.123, 0, -0.098);
  chirp(16.755, 74, 79, 0.138, 0.091, 0.096);
  tap(17.045, 0.183, 0.116, 1.08);
  kick(17.055, 0.317, 55, 0.113);
  bass(17.068, 33, 0.514, 0.175);
  chord(17.055, [52, 57, 61, 66, 71, 76], 0.646, 0.078);
  tone(17.071, 81, 0.495, 0.137, 0, -0.129);
  bounce(17.26, 7, 0.71);

  // Small wooden room, three dispersed reflections, a short diffused plate.
  const [d1, d2, d3, d4] = [0.02453, 0.03229, 0.03989, 0.04493].map(at);
  const l1 = new Float32Array(d1),
    l2 = new Float32Array(d2);
  const l3 = new Float32Array(d3),
    l4 = new Float32Array(d4);
  const tapA = at(0.058),
    tapB = at(0.131),
    tapC = at(0.373);
  let a = 0,
    b = 0,
    c = 0,
    d = 0,
    mean = 0,
    peak = 0.01;
  const damp = 1 - Math.exp((-pi2 * 5200) / rate),
    highPass = 1 - Math.exp((-pi2 * 25) / rate);
  for (let i = 0; i < count; i++) {
    const j = i % d1,
      k = i % d2,
      l = i % d3,
      h = i % d4;
    const x = l1[j],
      y = l2[k],
      z = l3[l],
      w = l4[h];
    const echo =
      (i >= tapA ? 0.146 * room[i - tapA] : 0) +
      (i >= tapB ? 0.084 * room[i - tapB] : 0) +
      (i >= tapC ? 0.077 * front[i - tapC] : 0);
    const input = 0.25 * room[i] + echo * 0.36;
    a += damp * (input + 0.385 * (x + y + z + w) - a);
    b += damp * (input + 0.385 * (x - y + z - w) - b);
    c += damp * (input + 0.385 * (x + y - z - w) - c);
    d += damp * (input + 0.385 * (x - y - z + w) - d);
    l1[j] = a;
    l2[k] = b;
    l3[l] = c;
    l4[h] = d;
    const t = i * dt,
      breath = 1 - 0.85 * smooth((t - 14.04) / 0.11) * smooth((14.31 - t) / 0.058);
    const mix =
      breath * (groove[i] * (1 - 0.56 * pump[i]) + percussion[i] + front[i] + echo + 0.39 * (x - y + z + w));
    mean += highPass * (mix - mean);
    const v = (mix - mean) * smooth(t * 200) * smooth((18 - t) / 0.292);
    groove[i] = v;
    peak = Math.max(peak, Math.abs(v));
  }
  // Look-ahead gain shaping preserves switch and drum transients.
  const attack = decay(0.052),
    release = decay(0.29),
    ceiling = peak * 0.535;
  let level = 0;
  for (let i = count - 1; i >= 0; i--) {
    level = Math.max(Math.abs(groove[i]), level * attack);
    pump[i] = level;
  }
  level = 0;
  for (let i = 0; i < count; i++) {
    level = Math.max(pump[i], level * release);
    groove[i] *= 0.83 / Math.max(ceiling, level);
  }
  return groove;
}
