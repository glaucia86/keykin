const dateNames = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const short = (i: number) => dateNames[i].slice(0, 3);
const dayText = (s: string) => short(Number(s.slice(5, 7)) - 1) + ' ' + Number(s.slice(8, 10));
const fullDate = (s: string) => dayText(s) + ', ' + s.slice(0, 4);
const num = (n: number) => n.toLocaleString('en-US');
function brief(n: number): string {
  const [f, u]: [number, string] =
    n >= 1e12
      ? [1e12, 'T']
      : n >= 1e9
        ? [1e9, 'B']
        : n >= 1e6
          ? [1e6, 'M']
          : n >= 1000
            ? [1000, 'K']
            : [1, ''];
  return (n / f).toLocaleString('en-US', { maximumFractionDigits: 1 }) + u;
}
const zero = (n: number) => String(n).padStart(2, '0');
const date = (m: number, d: number, year = 2026) => year + '-' + zero(m) + '-' + zero(d);
const countDays = (m: number, year = 2026) => new Date(Date.UTC(year, m, 0)).getUTCDate();
const pr = (n: number) => num(n) + (n === 1 ? ' PR' : ' PRs');
function demo(): UsageData {
  const r = random(22);
  const months = [0.3, 0.44, 0.89, 0.57, 0.39, 0.73, 0.45, 0.57, 0.81, 1, 0.73, 0.62].map((weight, i) => {
    const days = countDays(i + 1),
      total = Math.round(weight * 138200000);
    const bands = Array.from({ length: 12 }, () => Math.round(18 + 82 * r()));
    return { days, expected: days, total, active: Math.round(days * (0.39 + 0.56 * weight)), bands };
  });
  return { kind: 'demo', end: '2026-12-31', months };
}
function snapshot(d: UsageData, index: number, showNumbers: boolean, gh: GitHubCredits | null): Snapshot {
  const demoMode = d.kind === 'demo';
  const all = index < 0,
    months = d.months || [],
    chosen = all ? months : [months[index]];
  const year = Number(d.end.slice(0, 4));
  const start = all ? year + '-01-01' : date(index + 1, 1, year);
  const cutoff = all ? d.end : [d.end, date(index + 1, countDays(index + 1, year), year)].sort()[0];
  const sum = (k: 'total' | 'active' | 'days') => chosen.reduce((s, m) => s + (m?.[k] || 0), 0);
  const total = sum('total'),
    active = sum('active'),
    days = sum('days');
  const partial =
    d.kind === 'device' || days !== Math.round((Date.parse(cutoff) - Date.parse(start)) / 86400000) + 1;
  const raw = all ? months.map((m) => m?.total || 0) : (chosen[0]?.bands ?? []);
  const biggest = max(1, ...raw),
    levels = raw.map((x) => sqrt(x / biggest));
  const seed = levels.reduce((s, x, i) => s + (i + 1) * Math.round(53 * x), 0) % 991;
  const peak = all && months.filter((m) => m?.days).length > 1 && total > 0 ? raw.indexOf(biggest) : -1;
  const scope = all ? String(year) : short(index).toUpperCase() + ' ' + year;
  const range = dayText(start) + ' – ' + fullDate(cutoff);
  const badge = demoMode
    ? 'SAMPLE DATA'
    : d.kind === 'device'
      ? 'LOCAL ESTIMATE'
      : d.kind === 'report'
        ? partial
          ? 'PARTIAL REPORT'
          : 'DAILY REPORT'
        : partial
          ? 'PARTIAL DATA'
          : 'CODEX ACTIVITY';
  const collected = chosen.filter((month): month is Month => !!month?.total);
  // Keep the meter neutral unless every contributing month has a full breakdown.
  let mix: TokenMix | null = collected.length ? [0, 0, 0] : null;
  for (const month of collected) {
    if (!month.mix || !mix) {
      mix = null;
      break;
    }
    for (let i = 0; i < 3; i++) mix[i] += month.mix[i];
  }
  const facts: Snapshot['facts'] = [];
  if (showNumbers) {
    facts.push([
      brief(total),
      d.kind === 'device' ? 'tokens on this device' : partial ? 'tokens recorded' : 'Codex tokens',
      range.toUpperCase(),
    ]);
    facts.push([
      num(active),
      active === 1 ? 'active day' : 'active days',
      num(days) + (days === 1 ? ' DAY REPORTED' : ' DAYS REPORTED'),
    ]);
    if (peak >= 0) {
      const tie = raw.filter((v) => v === biggest).length > 1;
      facts.push([
        dateNames[peak],
        tie ? 'tied for most tokens' : 'most tokens recorded',
        brief(biggest) + ' TOKENS',
      ]);
    }
    if (all && d.previous != null && !partial)
      facts.push([brief(d.previous) + ' → ' + brief(total), 'tokens, same dates', year - 1 + ' TO ' + year]);
  }
  if (gh) {
    if (gh.other == null)
      facts.push([
        num(gh.prs),
        gh.prs === 1 ? 'public PR merged' : 'public PRs merged',
        'GITHUB  /  ' + range.toUpperCase(),
      ]);
    else if (gh.mode === 'previous')
      facts.push([
        num(gh.other) + ' → ' + num(gh.prs),
        'public PRs merged',
        'GITHUB  /  ' + (year - 1) + ' TO ' + year,
      ]);
    else facts.push([num(gh.prs) + ' vs ' + num(gh.other), 'public PRs merged', 'GITHUB  /  ME VS A FRIEND']);
  }
  // Monthly portraits change their keycap and colorway while keeping the
  // identity and sound signature of this particular import.
  const companion =
    !all && d.companion
      ? { ...d.companion, key: (index + 2) % 6, tone: (d.companion.tone + index + 1) % 8 }
      : d.companion;
  return {
    companion,
    mix,
    sessions: all ? (d.kind === 'device' ? (d.files ?? null) : demoMode ? 450 : null) : null,
    index,
    all,
    demoMode,
    total,
    days,
    active,
    partial,
    levels,
    seed,
    start,
    cutoff,
    scope,
    badge,
    range,
    facts,
    gh,
    peak,
    showNumbers,
  };
}
function letter(
  c: CanvasRenderingContext2D,
  t: string,
  x: number,
  y: number,
  size: number,
  font: string,
  ink: string,
  width = 620,
  align: CanvasTextAlign = 'center',
): void {
  c.font = size + 'px ' + font + ',serif';
  c.fillStyle = ink;
  c.textAlign = align;
  c.fillText(t, x, y, width);
}
// A deterministic camera timeline. The player, portrait and H.264 export all use it.
const runTime = 18,
  chapters = [0, 2.5, 6, 9, 12, 14.5, 18];
const clamp01 = (x: number) => min(1, max(0, x));
const smooth = (x: number) => ((x = clamp01(x)), x * x * (3 - 2 * x));
const rise = (x: number) => 1 - (1 - clamp01(x)) ** 4;
// Only the four public counters inform this wardrobe. A missing search has
// a separate seed from a verified zero. The login never enters the design.
type TwinSource = KinSource & { gh?: { activity: PublicActivity } | null };
function gitTwin(s: KinSource & { gh: { activity: PublicActivity } }): Kin;
function gitTwin(s: TwinSource): Kin | null;
function gitTwin(s: TwinSource): Kin | null {
  const a = s?.gh?.activity;
  if (!a) return null;
  const seed = [a.prs, a.opened, a.issues, a.reviews].reduce<number>(
    (n, v) => Math.imul(n ^ (v ?? -1), 16777619),
    0x4b494e,
  );
  const r = random(seed),
    pick = (n: number) => Math.floor(r() * n);
  const tone = [0, 2, 4, 6][pick(4)],
    name = pick(64),
    first = traits(s);
  return unfold([
    tone === first.tone ? (tone + 2) % 8 : tone,
    pick(3),
    pick(3),
    pick(6),
    (a.prs ?? 0) % 6,
    pick(4),
    pick(2),
    pick(4),
    pick(7),
    name === first.nameId ? (name + 1) % 64 : name,
  ]);
}
// Shared stage, 720 design units wide, centered at (360, 0). The toys
// spring in from opposite edges, meet eyes and turn back to the camera.
function twinStage(
  c: CanvasRenderingContext2D,
  first: Kin,
  second: Kin,
  pixels: number,
  u = 3.16,
  pose = true,
): void {
  const blue = '#3049eb',
    ink = '#1c1b28',
    gold = '#ffbd19',
    shell = '#fff8e8';
  const size = 360,
    res = Math.round(pixels * 0.5),
    look = pose ? 0.66 : 1 - 0.83 * smooth((u - 1.42) / 0.72);
  const centers = [196, 524];
  for (const [i, x] of centers.entries()) {
    const radius = 178 * rise((u - i * 0.07) / 0.55);
    c.beginPath();
    c.arc(x, 0, radius, 0, tau);
    c.fillStyle = i ? '#ffdb77' : '#bec9ff';
    c.fill();
  }
  for (const [i, k] of [first, second].entries()) {
    const age = max(0, u - 0.28 - i * 0.1),
      dir = i ? -1 : 1;
    const entry = rise((u - i * 0.08) / 0.7),
      x = centers[i] - dir * 390 * (1 - entry);
    if (x + size / 2 < 0 || x - size / 2 > 720) continue;
    const yaw = 0.33 + dir * (0.19 + 0.22 * look);
    // Each draw consumes the same WebGL canvas before the other actor renders.
    const toy = kinView(k, {
      w: res,
      h: res,
      t: u + 0.32 * i,
      look: dir * look,
      yaw,
      mode: 1,
      age: pose ? 0.66 - i * 0.1 : age,
    });
    c.drawImage(toy, x - size / 2, -size / 2 + 54 * (1 - entry), size, size);
  }
  const pop = rise((u - 0.43) / 0.34);
  c.save();
  c.translate(360, -143);
  c.rotate(-0.12);
  const pulse = pop * (1 + 0.1 * sin(4 * tau * u) * Math.exp(-max(0, u - 0.43) * 2));
  c.scale(pulse, pulse);
  c.fillStyle = '#ff4d63';
  c.beginPath();
  c.moveTo(0, 27);
  c.bezierCurveTo(-54, -12, -15, -43, 0, -16);
  c.bezierCurveTo(15, -43, 54, -12, 0, 27);
  c.fill();
  c.restore();
  for (const [x, y, r, col] of [
    [57, -154, 19, blue],
    [669, -120, 15, ink],
    [379, -193, 10, gold],
    [302, -176, 8, blue],
  ] as const) {
    c.save();
    c.translate(x, y);
    c.rotate(0.24 * sin(3 * u + x));
    c.scale(pop, pop);
    c.fillStyle = col;
    c.beginPath();
    for (let i = 0; i < 4; i++) {
      c.lineTo(0, -r);
      c.quadraticCurveTo(0, 0, r, 0);
      c.rotate(tau / 4);
    }
    c.fill();
    c.restore();
  }
  for (const [i, x] of centers.entries()) {
    c.save();
    c.translate(x, 187);
    c.rotate(i ? 0.052 : -0.052);
    c.scale(pop, pop);
    c.fillStyle = i ? ink : blue;
    c.beginPath();
    c.roundRect(-77, -21, 154, 42, 21);
    c.fill();
    c.letterSpacing = '1.5px';
    letter(c, i ? 'GITHUB' : 'CODEX', 0, 7, 19, 'Type', shell, 133);
    c.restore();
  }
}
function drawTwinPortrait(
  canvas: HTMLCanvasElement,
  first: Kin,
  second: Kin,
  report: PublicActivity,
  scope: string,
  showHandle = false,
  showTotals = true,
): void {
  canvas.width = 1080;
  canvas.height = 1350;
  const c = canvas.getContext('2d', { alpha: false }),
    ink = '#1c1b28',
    shell = '#fff8e8',
    blue = '#3049eb';
  if (!c) throw Error('A 2D canvas is required to draw the portrait.');
  c.save();
  c.fillStyle = shell;
  c.fillRect(0, 0, 1080, 1350);
  letter(c, 'keykin', 58, 95, 60, 'Display', ink, 270, 'left');
  letter(c, scope.toUpperCase(), 1022, 86, 28, 'Type', ink, 656, 'right');
  c.save();
  c.letterSpacing = '-4px';
  letter(c, first.name + ' + ' + second.name, 540, showTotals ? 231 : 295, 141, 'Display', blue, 980);
  c.restore();
  c.save();
  c.translate(0, showTotals ? 556 : 686);
  c.scale(1.5, 1.5);
  twinStage(c, first, second, 1080);
  c.restore();
  const login = showHandle && report.handle ? '@' + report.handle : '';
  if (showTotals) {
    c.fillStyle = blue;
    c.beginPath();
    c.roundRect(44, 898, 992, 338, 42);
    c.fill();
    letter(c, 'PUBLIC GITHUB', 80, 955, 27, 'Type', shell, 303, 'left');
    if (login) letter(c, login, 1000, 955, 26, 'Type', shell, 590, 'right');
    const stats = [
      ['prs', 'PRs merged'],
      ['opened', 'PRs opened'],
      ['issues', 'Issues opened'],
      ['reviews', 'PRs reviewed*'],
    ] as const;
    for (const [i, [key, label]] of stats.entries()) {
      const x = 189 + 234 * i,
        n = report[key];
      letter(c, n == null ? 'n/a' : num(n), x, 1052, 75, 'Display', shell, 215);
      letter(c, label, x, 1095, 25, 'Type', shell, 213);
    }
    c.fillStyle = '#ffffff60';
    c.fillRect(80, 1124, 920, 2);
    letter(c, '* Other authors’ non-draft PRs opened in this period', 540, 1169, 24, 'Type', shell, 920);
    letter(c, 'and reviewed by you at any time.', 540, 1201, 24, 'Type', shell, 920);
  } else {
    letter(c, 'Better together.', 540, 1158, 83, 'Display', ink, 973);
    if (login) letter(c, login, 540, 1219, 32, 'Type', blue, 950);
  }
  letter(c, 'BY GLAUCIA LEMOS', 59, 1305, 23, 'Type', ink, 440, 'left');
  letter(c, 'CODEX  +  GITHUB', 1021, 1305, 23, 'Type', ink, 440, 'right');
  c.restore();
}
function drawFilm(
  canvas: HTMLCanvasElement,
  s: Snapshot,
  t = -1,
  pal = 0,
  angle = 0,
  tilt = 0,
  quality = 1,
): void {
  const poster = t < 0;
  if (poster) t = 17.66;
  const k = traits(s, pal),
    W = canvas.width,
    H = canvas.height,
    c = canvas.getContext('2d', { alpha: false });
  if (!c) throw Error('A 2D canvas is required to draw the film.');
  const n = chapters.slice(1, -1).filter((x) => t >= x).length,
    u = t - chapters[n],
    span = chapters[n + 1] - chapters[n],
    v = u / span;
  const show = s.showNumbers,
    gh = s.gh ? s.facts.at(-1) : null,
    twin = n === 5 ? gitTwin(s) : null;
  const ink = '#1c1b28',
    paper = '#fff8e8',
    blue = '#3049ee',
    gold = '#ffbd19',
    red = '#ff5740';
  const bg = [ink, blue, paper, blue, '#ff6749', paper][n],
    text = [paper, paper, ink, paper, ink, ink][n];
  c.save();
  c.scale(W / 720, H / 1280);
  const rect = (x: number, y: number, w: number, h: number, color: CanvasRenderingContext2D['fillStyle']) => {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  };
  const tag = (
    word: string,
    y: number,
    color = text,
    size = 21,
    x = 360,
    align: CanvasTextAlign = 'center',
    w = 624,
  ) => {
    c.save();
    c.letterSpacing = '1.7px';
    letter(c, word, x, y, size, 'Type', color, w, align);
    c.restore();
  };
  const heavy = (str: string, y: number, size = 130, color = text, w = 620) => {
    c.save();
    c.letterSpacing = -size * 0.017 + 'px';
    letter(c, str, 360, y, size, 'Display', color, w);
    c.restore();
  };
  const sticker = (txt: string, y: number, col: string, fg: string, rot = 0, wide = 0) => {
    c.save();
    c.translate(360, y);
    c.rotate(rot);
    c.font = '24px Type';
    c.letterSpacing = '1.2px';
    const l = wide || min(621, c.measureText(txt).width + 48);
    c.beginPath();
    c.roundRect(-l * 0.5, -28, l, 56, 28);
    c.fillStyle = col;
    c.fill();
    letter(c, txt, 0, 9, 24, 'Type', fg, l - 27);
    c.restore();
  };
  rect(0, 0, 720, 1280, bg);
  if (n !== 0 && !twin) {
    c.save();
    if (n === 2 || n === 5) {
      const r = n === 5 ? 315 : 392;
      c.fillStyle = n === 5 ? (k.tone === 1 ? '#ffb7aa' : '#c4d2ff') : '#ffca38';
      c.beginPath();
      c.arc(360, n === 5 ? 635 : 552, r * rise(u / 0.49), 0, tau);
      c.fill();
      c.translate(360, 616);
      c.rotate(0.093 * t);
      for (let i = 0; i < 40; i++) {
        c.rotate(tau / 40);
        c.fillStyle = n === 2 ? ink : blue;
        c.fillRect(-1.4, r + 16, 2.8, i % 5 === 0 ? 20 : 7);
      }
    } else if (n === 4) {
      c.translate(360, 608);
      c.rotate(0.19 * t);
      for (let j = 0; j < 32; j++) {
        c.rotate(tau / 32);
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(-50, 955);
        c.lineTo(50, 955);
        c.fillStyle = '#ff8c58';
        c.fill();
      }
    } else {
      c.globalAlpha = n === 3 ? 0.169 : 0.111;
      c.translate(0, (22 * t) % 89);
      for (let i = -2; i < 17; i++) rect(0, i * 89, 720, 1.5, paper);
      for (let i = 0; i < 9; i++) rect(i * 89, 0, 1.4, 1280, paper);
    }
    c.restore();
  }
  if (twin) {
    c.save();
    c.translate(0, 623);
    twinStage(c, k, twin, W, u, poster);
    c.restore();
  } else {
    const scene = kinView(k, { w: W, h: H, t, film: true, pose: poster });
    c.drawImage(scene, 0, 0, 720, 1280);
  }
  const shade = (from: number, to: number, col: string, a: number) => {
    const g = c.createLinearGradient(0, from, 0, to);
    g.addColorStop(0, col);
    g.addColorStop(1, col + '00');
    c.globalAlpha = a;
    rect(0, 0, 720, 1280, g);
    c.globalAlpha = 1;
  };
  if (n < 2) {
    shade(0, 407, ink, 0.82);
    shade(1280, 727, ink, 0.99);
  }
  const ease = rise(u / 0.44),
    leave = n === 5 ? 0 : smooth((v - 0.87) / 0.13);
  c.save();
  c.globalAlpha = 1 - leave;
  c.translate(0, (1 - ease) * 28);
  if (n === 0) {
    tag('> PRESS ANY KEY', 411, '#a0fff4', 22);
    const prompt = 'Hello, ' + (s.all ? s.scope : short(s.index)) + '.';
    heavy(
      prompt.slice(0, min(prompt.length, 1 + Math.floor(9.1 * t))) + (Math.floor(t * 4) % 2 ? '' : '_'),
      1075,
      103,
      paper,
      616,
    );
  } else if (n === 1) {
    const total = show && u < 0.88 ? brief(Math.round(s.total * rise(u / 0.88))) : brief(s.total);
    heavy(show ? total : 'POWER ON', 1014, 165, paper);
    sticker(show ? 'CODEX TOKENS LATER…' : 'SOMETHING MOVED.', 1095, gold, ink, -0.039);
  } else if (n === 2) {
    heavy(show ? num(s.active) : 'YES!', 1065, 173, ink);
    sticker(show ? (s.active === 1 ? 'ACTIVE DAY' : 'ACTIVE DAYS') : 'WE WOKE UP', 1144, blue, paper, -0.045);
  } else if (n === 3) {
    heavy(show && s.sessions ? num(s.sessions) : 'GROOVE', 1055, 171, paper);
    sticker(
      show && s.sessions ? (s.sessions === 1 ? 'LOCAL SESSION' : 'LOCAL SESSIONS') : 'FOUND MY RHYTHM',
      1134,
      gold,
      ink,
      0.045,
    );
  } else if (n === 4) {
    const peak = s.peak >= 0 && show;
    heavy(
      gh ? gh[0] : peak ? dateNames[s.peak] : s.all ? 'Takeoff!' : dateNames[s.index],
      1050,
      128,
      ink,
      610,
    );
    sticker(gh ? gh[1].toUpperCase() : peak ? 'PEAK MONTH' : 'IN FULL FLIGHT', 1134, ink, paper, -0.043);
    if (gh) tag(gh[2], 225, ink, 20);
  } else {
    heavy(twin ? k.name + ' + ' + twin.name : 'Meet ' + k.name + '.', 260, 111, ink, 606);
    const summary = show
      ? brief(s.total) + ' tokens  /  ' + num(s.active) + (s.active === 1 ? ' active day' : ' active days')
      : twin
        ? 'BETTER TOGETHER'
        : 'MY CODEX COMPANION';
    sticker(summary, 1026, blue, paper, -0.025, 0);
    if (s.gh?.identity) {
      if (s.gh.avatar) {
        c.save();
        c.beginPath();
        c.arc(168, 1105, 23, 0, tau);
        c.clip();
        c.drawImage(s.gh.avatar, 145, 1082, 46, 46);
        c.restore();
      }
      tag('@' + s.gh.handle, 1111, ink, 22, 401, 'center', 387);
    } else
      tag(
        twin ? 'KIN CODES  /  ' + kinCode(k) + ' + ' + kinCode(twin) : 'KIN CODE  /  ' + kinCode(k),
        1108,
        ink,
        22,
      );
  }
  c.restore();
  c.save();
  c.letterSpacing = '-1px';
  letter(c, 'keykin', 50, 102, 45, 'Display', text, 260, 'left');
  tag(s.scope + '  /  ' + s.badge, 98, text, 16, 670, 'right', 382);
  tag('BY GLAUCIA LEMOS', 1210, text, 16, 52, 'left', 337);
  for (let i = 0; i < 6; i++) rect(507 + i * 28, 1198, 21, 6, i <= n ? text : text + '44');
  c.restore();
  if (!poster && n !== 5 && v > 0.961) {
    c.beginPath();
    c.arc(360, 640, smooth((v - 0.961) / 0.039) * 807, 0, tau);
    c.fillStyle = [blue, paper, blue, red, paper][n];
    c.fill();
  }
  c.restore();
}
declare const keykinAudio: string;
function addSoundtrack(mux: import('mp4-muxer').Muxer<import('mp4-muxer').ArrayBufferTarget>): void {
  const a = Uint8Array.from(atob(keykinAudio), (x) => x.charCodeAt(0));
  let off = 0,
    i = -1;
  while (off + 7 <= a.length) {
    const len = ((a[off + 3] & 3) << 11) | (a[off + 4] << 3) | (a[off + 5] >> 5);
    if (len < 7 || off + len > a.length) throw Error('Invalid soundtrack');
    if (i >= 0 && i * 1024 < 864000)
      mux.addAudioChunkRaw(
        a.subarray(off + 7, off + len),
        'key',
        Math.round((i * 1024e6) / 48000),
        Math.round((Math.min(1024, 864000 - i * 1024) * 1e6) / 48000),
      );
    i++;
    off += len;
  }
}
// Probe the exact encoder settings used by the film. Some browsers expose
// WebCodecs but lack H.264 encoding, or reject the capability check.
const filmConfig = {
  codec: 'avc1.42001f',
  width: 720,
  height: 1280,
  framerate: 24,
  bitrate: 7600000,
  latencyMode: 'realtime',
  avc: { format: 'avc' },
} satisfies VideoEncoderConfig;

async function canEncodeFilm(): Promise<boolean> {
  try {
    return (
      typeof window.VideoEncoder === 'function' &&
      typeof window.VideoFrame === 'function' &&
      (await VideoEncoder.isConfigSupported(filmConfig)).supported === true
    );
  } catch {
    return false;
  }
}

async function movieBytes(
  d: Snapshot,
  palette: number,
  angle: number,
  tilt: number,
  progress: (percent: number) => void = () => {},
  sound = true,
  signal?: AbortSignal,
): Promise<Uint8Array<ArrayBuffer>> {
  signal?.throwIfAborted();
  const supported = await canEncodeFilm();
  signal?.throwIfAborted();
  if (!supported)
    throw Error(
      'For local MP4 export, use recent desktop Chrome or Edge over HTTPS. PNG is still available.',
    );
  const { width, height, framerate: fps } = filmConfig;
  const target = new Mp4Muxer.ArrayBufferTarget(),
    mux = new Mp4Muxer.Muxer({
      target,
      ...(sound ? { audio: { codec: 'aac', numberOfChannels: 1, sampleRate: 48000 } } : {}),
      video: { codec: 'avc', width, height, frameRate: fps },
      fastStart: 'in-memory',
    });
  const cv = document.createElement('canvas');
  cv.width = width;
  cv.height = height;
  let issue: DOMException | undefined;
  const encoder = new VideoEncoder({
    output: (part, meta) => mux.addVideoChunk(part, meta),
    error: (e) => (issue = e),
  });
  const interrupt = () => {
    issue = new DOMException('Graphics interrupted. Try saving the film again.');
  };
  // Closing also rejects any pending flush, so cancellation never waits for a slow encoder.
  const closeEncoder = () => {
    if (encoder.state !== 'closed') encoder.close();
  };
  signal?.addEventListener('abort', closeEncoder, { once: true });
  window.addEventListener('kin:contextlost', interrupt);
  try {
    if (noGpu) interrupt();
    encoder.configure(filmConfig);
    for (let i = 0; i < fps * runTime; i++) {
      signal?.throwIfAborted();
      if (issue) throw issue;
      drawFilm(cv, d, i / fps, palette, angle, tilt, 0.75);
      const frame = new VideoFrame(cv, {
        timestamp: Math.round((i * 1e6) / fps),
        duration: Math.round(((i + 1) * 1e6) / fps) - Math.round((i * 1e6) / fps),
      });
      try {
        encoder.encode(frame, { keyFrame: i % 48 === 0 });
      } finally {
        frame.close();
      }
      if (i % 10 === 0) {
        progress(Math.floor((100 * i) / (fps * runTime)));
        await new Promise((done) => setTimeout(done, 1));
        signal?.throwIfAborted();
      }
      if (encoder.encodeQueueSize > 7) await encoder.flush();
    }
    await encoder.flush();
    signal?.throwIfAborted();
    if (issue) throw issue;
    if (sound) addSoundtrack(mux);
    mux.finalize();
    return new Uint8Array(target.buffer);
  } finally {
    signal?.removeEventListener('abort', closeEncoder);
    window.removeEventListener('kin:contextlost', interrupt);
    closeEncoder();
    cv.width = cv.height = 1;
  }
}
