// Signature v1. A single, deterministic 48 kHz transport for the toy and the muxer.
// Only quantized pitch, beat and voice information reaches the synthesizer.
function personality(k: Kin): number {
  const slot = ['Piko', 'Numa', 'Mizu', 'Texi', 'Zuro', 'Lubi'].indexOf(k.name);
  return slot < 0 ? k.nameId % 6 : slot;
}
function signaturePCM(ed: Edition, duration: number): Float32Array {
  const pcm = new Float32Array(Math.round(48000 * duration));
  const scale = [0, 2, 4, 7, 9, 12, 14],
    beat = 60 / ed.bpm,
    id = personality(ed.kin);
  const instrument = [
    'Night Owl',
    'Early Builder',
    'Burst Coder',
    'Weekend Warrior',
    'The Consistent',
    'The Explorer',
    'Deep Diver',
  ].indexOf(ed.archetype);
  const harmonics = [
    [0, 0.24, 0.06],
    [0.45, 0, 0.16],
    [0.54, 0.26, 0.19],
    [0.13, 0.37, 0.08],
    [0.29, 0.08, 0],
    [0.18, 0.12, 0.36],
    [0.09, 0.13, 0.02],
  ][max(0, instrument)];
  const swing = [0.065, 0.12, 0.015, 0, 0.095, 0.145][id],
    sustain = [0.58, 0.96, 1.45, 0.32, 0.65, 0.5][id];
  const root = [261.6256, 293.6648, 246.9417, 220, 164.8138, 196][id];
  const rng = random(87241);
  for (let i = 0; (i * beat) / 2 < duration; i++) {
    const off = !!(i % 2),
      at = (i / 2 + (off ? swing : 0)) * beat;
    const start = Math.round(at * 48000);
    const pitch = ed.melody[i % ed.melody.length] ?? 0;
    const note = root * 2 ** ((scale[pitch % 7] + [0, 5, -3, 0][(i >> 3) % 4]) / 12);
    const size = beat * sustain,
      bass = (root / 2) * 2 ** ([0, 5, -3, 0][(i >> 3) % 4] / 12);
    for (let j = 0; j < 48000 * max(size, beat) && start + j < pcm.length; j++) {
      const t = j / 48000;
      const u = tau * note * t + (id === 5 ? 0.36 * sin(t * 42) : id === 2 ? 0.13 * sin(t * 25) : 0);
      const e = min(1, t * 140) * Math.exp((-5 * t) / size) * clamp01((size - t) * 50);
      const chord =
        sin(u) + harmonics[0] * sin(2 * u) + harmonics[1] * sin(3 * u) + harmonics[2] * sin(4 * u);
      let value = e * chord * (off ? 0.076 : 0.19);
      if (!off) {
        value +=
          0.18 * sin(tau * bass * t) * min(1, t * 95) * Math.exp((-3 * t) / beat) * clamp01((beat - t) * 28);
        value += 0.22 * sin(tau * (49 * t + 2.2 * (1 - Math.exp(-49 * t)))) * Math.exp(-19 * t);
      }
      value += (rng() - 0.5) * Math.exp(-(i % 4 === 2 ? 39 : 108) * t) * (i % 4 === 2 ? 0.17 : 0.055);
      pcm[start + j] += value;
    }
  }
  const echo = Math.round(48000 * beat * 0.75);
  for (let i = 0; i < pcm.length; i++)
    pcm[i] = (pcm[i] + (i > echo ? 0.15 * pcm[i - echo] : 0)) * min(1, (pcm.length - i) / 2400);
  return pcm;
}

const mix = { fx: true, voice: true, music: true };
function labSound(action: string, pan = 0, ed?: Edition) {
  tactileSynth.event(action, pan, ed);
}
