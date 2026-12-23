const tau = 2 * Math.PI,
  { sin, cos, abs, max, min, pow, sqrt } = Math;
const colors = [{ hot: '#3248eb' }, { hot: '#3248eb' }, { hot: '#3248eb' }];

function random(seed: number): () => number {
  let n = seed | 0;
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) | 0;
    return (n >>> 0) / 4294967296;
  };
}

const swatch = ['#ffb80e', '#5866ff', '#ff6b80', '#68d39f', '#ff6234', '#bd91ff', '#c1e84d', '#f0eee2'];
const hues = ['Butter', 'Indigo', 'Guava', 'Spearmint', 'Tangerine', 'Lilac', 'Lime', 'Chalk'];
const parts = [
  ['Pi', 'Zu', 'Mi', 'Bo', 'Nu', 'Te', 'Lu', 'Ye'],
  ['ko', 'ma', 'xi', 'zu', 'by', 'pu', 'ro', 'bi'],
];
const widths: Kin['mix'][] = [
  [0.34, 0.33, 0.33],
  [0.62, 0.26, 0.12],
  [0.62, 0.12, 0.26],
  [0.26, 0.62, 0.12],
  [0.12, 0.62, 0.26],
  [0.26, 0.12, 0.62],
  [0.12, 0.26, 0.62],
];
const strides = [1, 0.75, 1.25, 1.5];

// The order of these ten fields is part of the six-character Kin Code format.
type TraitVector = [
  tone: number,
  form: number,
  eye: number,
  led: number,
  key: number,
  ears: number,
  coat: number,
  pace: number,
  meter: number,
  nameId: number,
];

function unfold(traits: TraitVector): Kin {
  const [tone, form, eye, led, key, ears, coat, pace, meter, nameId] = traits;
  const name = parts[0][nameId >> 3] + parts[1][nameId % 8];
  return {
    tone,
    form,
    eye,
    led,
    key,
    ears,
    coat,
    pace,
    meter,
    nameId,
    name,
    tempo: strides[pace],
    mix: widths[meter],
  };
}

type KinSource =
  | Pick<Snapshot, 'seed' | 'total' | 'active' | 'sessions' | 'peak' | 'mix' | 'pocket' | 'companion'>
  | { pocket: Kin };

function hasPocketKin(s: KinSource): s is { pocket: Kin } {
  return !!s.pocket;
}

function traits(s: KinSource, palette = 0): Kin {
  if (hasPocketKin(s)) return { ...s.pocket, tone: (s.pocket.tone + 3 * palette) % 8 };

  if (s.companion) return { ...s.companion, tone: (s.companion.tone + 3 * palette) % 8 };

  const a =
    (s.seed || 0) * 13 + Math.ceil(Math.log2(1 + s.total) * 99) + s.active * 17 + (s.sessions || 0) * 31;
  const gen = random(a + 192096);
  const pick = (n: number) => Math.floor(gen() * n);
  const avg = s.total / max(1, s.active);
  const pace = (Math.floor(Math.log2(1 + avg)) + 3) % 4;
  const symbol = s.peak >= 0 ? (s.peak + 2) % 6 : pick(6);
  const order = s.mix
    ? s.mix
        .map((n, i) => [n, i])
        .sort((a, b) => b[0] - a[0])
        .map((x) => x[1])
        .join('')
    : '';
  const meter = 1 + ['012', '021', '102', '120', '201', '210'].indexOf(order);
  return unfold([
    (pick(8) + palette * 3) % 8,
    pick(3),
    pick(3),
    pick(6),
    symbol,
    (s.sessions || pick(4)) % 4,
    pick(2),
    pace,
    meter,
    pick(64),
  ]);
}

// Transfer a wardrobe, never a date, count, login, file path or account ID.
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const eyePalette = ['#f2f6ff', '#ffd773', '#79eaff', '#ff98bb', '#bca3ff'];
const bases: TraitVector = [8, 3, 3, 6, 6, 4, 2, 4, 7, 64];

const legacyRange = bases.reduce((size, radix) => size * radix, 1);
// Higher ranges preserve the visible eye, antenna and shell finishes. Range
// zero is unchanged. All 21 ranges fit inside the 30 bits of a Kin Code.
function kinCode(k: Kin): string {
  const values: TraitVector = [
    k.tone,
    k.form,
    k.eye,
    k.led,
    k.key,
    k.ears,
    k.coat,
    k.pace,
    k.meter,
    k.nameId,
  ];
  let n = values.reduce((acc, v, i) => acc * bases[i] + v, 0);
  const eye = eyePalette.indexOf(k.eyeColor ?? '');
  if (eye >= 0 && k.texture !== undefined && k.antenna === k.ears)
    n += legacyRange * (1 + eye + eyePalette.length * k.texture);
  let out = '';
  for (let j = 0; j < 6; j++) {
    out = alphabet[n % 32] + out;
    n = Math.floor(n / 32);
  }
  return out.slice(0, 3) + '-' + out.slice(3);
}

function decodeKin(code: string): Kin | undefined {
  const input = code.trim();
  if (!/^[a-z0-9]{3}[ -]?[a-z0-9]{3}$/i.test(input)) return;
  const text = input.toUpperCase().replace(/[ -]/, '');
  if (text.length !== 6 || [...text].some((ch) => !alphabet.includes(ch))) return;
  let n = 0;
  for (const ch of text) n = n * 32 + alphabet.indexOf(ch);
  const v: TraitVector = [...bases];
  for (let j = bases.length - 1; j >= 0; j--) {
    v[j] = n % bases[j];
    n = Math.floor(n / bases[j]);
  }
  if (!n) return unfold(v);
  if (n <= 4 * eyePalette.length)
    return {
      ...unfold(v),
      eyeColor: eyePalette[(n - 1) % eyePalette.length],
      texture: Math.floor((n - 1) / eyePalette.length),
      antenna: v[5],
    };
}

function companion(k: Kin): Kin {
  return unfold([
    (k.tone + 5) % 8,
    (k.form + 1) % 3,
    2,
    3,
    (k.key + 3) % 6,
    3,
    1,
    2,
    0,
    (k.nameId + 33) % 64,
  ]);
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
