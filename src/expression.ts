// Pose samples are absolute so that scrubbing, hidden tabs and cancellation
// never leave a stretched joint, a sleepy face or a displaced accessory behind.
import * as T from 'three';

const { sin, cos, PI, min, max, abs, exp } = Math;
const clamp = (v: number) => min(1, max(0, v));
const ease = (v: number) => ((v = clamp(v)), v * v * (3 - 2 * v));
const pulse = (x: number, a: number, b: number, ramp = 0.27) => ease((x - a) / ramp) * ease((b - x) / ramp);
const names = ['Piko', 'Numa', 'Mizu', 'Texi', 'Zuro', 'Lubi'];
function personality(k: Kin) {
  const i = names.indexOf(k.name);
  return i < 0 ? k.nameId % 6 : i;
}
type Contact = {
  hand: number;
  x: number;
  y: number;
  z: number;
  weight: number;
  screen: boolean;
};

export function expression(k: Kin, opt: KinViewOptions, t: number, phase: number) {
  const id = personality(k);
  const a = opt.actAge ?? 0;
  const v = opt.variant ?? 0;
  const end = opt.mode === 3 ? 3 : 1.62;
  const fade =
    opt.live && opt.mode && opt.age !== undefined ? ease((end - opt.age) / 0.32) * ease(opt.age / 0.15) : 1;
  const idle = t * 2 * PI * (opt.bpm === undefined ? 2 * (k.tempo || 1) : opt.bpm / 60);
  function beatAt(frequency = 1, offset = 0) {
    const active = sin(phase * frequency + offset);
    if (!opt.live || opt.mode !== 3) return active;
    const base = sin(idle * frequency + offset);
    return base + (active - base) * fade;
  }
  const beat = beatAt();
  const p = {
    x: 0,
    y: 0,
    z: 0,
    spin: 0,
    roll: 0,
    bow: 0,
    nod: 0,
    tilt: 0,
    look: 0,
    cross: 0,
    stretch: 0,
    eyes: 1,
    mouth: 0,
    sit: 0,
    stride: 0,
    wave: 0,
    left: 0,
    smile: 1,
    mood: -1,
    awake: 1,
    press: 0,
    cap: 0,
    tail: 0,
    shake: 0,
    hang: 0,
    heart: 0,
    contacts: [] as Contact[],
  };
  const point = (hand: number, x: number, y: number, z: number, weight = 1, screen = false) => {
    if (weight > 0) p.contacts.push({ hand, x, y, z, weight, screen });
  };
  const both = (x: number, y: number, z: number, weight: number) => {
    for (const sign of [-1, 1]) point(sign, sign * x, y, z, weight);
  };
  if (!opt.live && !opt.act && !opt.scan) return p;
  // Personality changes the physical response on each beat without retiming
  // the reference BPM. The same boop travels through six distinct suspensions.
  const action = opt.mode && opt.age !== undefined && opt.age < end;
  const delay = [0, 0.21, 0.13, 0.035, 0.28, 0.08][id];
  const elapsed = max(0, (opt.age ?? 20) - delay);
  const spring = action ? fade * exp(-2.8 * elapsed) * sin(elapsed * [15, 9, 7, 23, 10, 18][id]) : 0;
  const energy = action ? 0.32 + 0.68 * fade : 0.32;
  const s = sin(t * [3, 1.65, 1.15, 6.4, 1, 4][id]);
  switch (id) {
    case 0: // Piko looks first and leans in.
      p.roll = 0.12 * s;
      p.left = 0.42 * energy * (1 + beat);
      p.y = 0.12 * energy * abs(beat) + 0.19 * spring;
      p.nod = -0.09 + 0.065 * s;
      break;
    case 1: // Numa tucks the arms in, then peeks back up.
      p.spin = -0.27 + 0.09 * s;
      p.roll = 0.16;
      p.wave = -0.51 + 0.13 * s;
      p.eyes = 0.82;
      p.nod = 0.09 + 0.16 * spring;
      if (action) both(0.52, 1.69, 0.99, pulse(elapsed, 0, 1.4));
      break;
    case 2: // Mizu glides through each beat.
      p.roll = -0.09 * s;
      p.spin = 0.23 * sin(t * 0.74);
      p.eyes = 0.7;
      p.left = 0.49 + 0.19 * s;
      p.nod = 0.19 * spring;
      break;
    case 3: // Texi has a sharp double take.
      p.nod = 0.09 + 0.06 * s;
      p.stretch = 0.065 * spring;
      p.left = 0.26 * energy * (1 + beatAt(2));
      p.wave = 0.19 * s;
      p.mouth = 3;
      p.smile = 0;
      break;
    case 4: // Zuro barely moves except for one slow, skeptical glance.
      p.spin = 0.43;
      p.roll = -0.12;
      p.look = -0.69 * s;
      p.eyes = 0.45;
      p.smile = 0;
      p.wave = -0.5;
      p.nod = -0.16 * spring;
      if (action && elapsed > 0.1 && elapsed < 0.94) p.mood = 1;
      break;
    case 5: // Lubi follows the motion a fraction late and overshoots.
      p.roll = 0.2 * s + 0.28 * spring;
      p.left = 0.52 + 0.37 * s;
      p.wave = -0.24 * s;
      p.cap = 0.11 * s + 0.55 * spring;
      p.stride = 0.28 * energy * beatAt(1, PI / 2 - 0.95);
      p.eyes = 0.89;
  }
  switch (k.archetype) {
    case 'Night Owl':
      p.eyes *= 0.71;
      p.nod += 0.11 * sin(t * 1.1);
      break;
    case 'Early Builder':
      p.stretch += 0.024;
      p.y += 0.073 * max(0, beat);
      p.nod -= 0.08;
      break;
    case 'Burst Coder':
      p.press += Math.pow(max(0, beatAt(0.25)), 6) * abs(beatAt(2));
      break;
    case 'Weekend Warrior':
      p.stride += 0.31 * beat;
      p.left += 0.27;
      break;
    case 'The Consistent':
      p.roll += 0.13 * beat;
      p.nod += 0.08 * cos(phase);
      break;
    case 'The Explorer':
      p.look += sin(t * 1.7);
      p.spin += 0.36 * sin(t * 1.5);
      break;
    case 'Deep Diver':
      p.bow += 0.082;
      p.eyes *= 0.83;
      p.tilt -= 0.49;
      break;
  }
  const b = opt.balance ?? 0;
  p.roll -= b * 0.42;
  p.left += clamp(-b) * 1.35;
  p.wave += clamp(b) * 1.22;
  p.x -= 0.25 * b;
  if (opt.calm) return p;
  switch (opt.act) {
    case 'hello': {
      const wave = pulse(a, 1.85, 3, 0.26);
      const turn = ease((3 - a) / 0.45);
      p.spin += 0.28 * turn;
      p.roll -= 0.23 * pulse(a, 0, 0.84, 0.22);
      p.eyes += (1 - p.eyes) * turn;
      point(1, 1.64 + 0.23 * cos(a * 17), 1.99 + 0.13 * sin(a * 17), 1.06, wave);
      if (a < 2.32) p.y += 0.14 * sin(PI * clamp((a - 1.7) / 0.62));
      if (a > 2.32 && a < 2.76) p.mood = 1;
      break;
    }
    case 'wake': {
      const yawn = pulse(a, 0.18, 2.36, 0.58);
      p.awake = a < 0.67 ? 0 : 1;
      p.mouth = yawn > 0.42 ? 1 : 0;
      p.eyes = 0.22 + 0.78 * ease((a - 1.62) / 0.79);
      p.left = 1.94 * yawn;
      p.wave = 1.32 * yawn;
      p.stretch = 0.067 * yawn;
      p.nod = -0.23 * yawn;
      break;
    }
    case 'coffee':
    case 'eat': {
      const sip = 0.5 + 0.5 * sin(4 * a);
      point(1, 0.72, 1.53 + 0.66 * sip, 1.52);
      p.nod = 0.13 - 0.23 * sip;
      p.eyes = 0.52;
      p.mouth = sip > 0.44 ? 1 : 0;
      break;
    }
    case 'type':
    case 'sort':
    case 'terminal': {
      const pace = opt.act === 'sort' ? 5 : id === 3 ? 21 : 15;
      p.nod = 0.12 + 0.045 * sin(a * pace);
      p.look = 0.86 * sin(a * 4);
      p.tilt = -1;
      for (const hand of [-1, 1])
        point(hand, hand * (0.65 + 0.24 * sin(5 * a)), 1.13 + 0.19 * hand * sin(a * pace), 1.23);
      break;
    }
    case 'relax':
      p.nod = -0.19;
      p.left = 0.81 + 0.37 * beat;
      p.roll = 0.12 * beat;
      p.stride = 0.53 * beat;
      break;
    case 'sleepy':
    case 'sleep': {
      const deep = opt.act === 'sleep';
      p.awake = deep ? 0 : 1;
      p.eyes = 0.28 + 0.15 * sin(a * 2.5);
      p.wave = -0.61;
      p.nod = 0.22 + 0.075 * sin(a * 1.77);
      p.roll = 0.18;
      p.sit = deep ? 0.93 : 0.26;
      break;
    }
    case 'reunion': {
      const run = pulse(a, 0.15, 1.86, 0.32);
      const approach = pulse(a, 0, 3.2, 0.45);
      const hug = pulse(a, 0.91, 3.16, 0.62);
      const squeeze = pulse(a, 1.69, 2.74, 0.4);
      p.z = approach * (-0.78 + 1.39 * ease((a - 0.37) / 1.43));
      p.stride += run * sin(a * 16);
      p.y += run * 0.18 * abs(sin(a * 16));
      p.stretch -= 0.057 * squeeze;
      p.roll += 0.105 * squeeze;
      p.nod -= 0.11 * hug;
      p.smile += (1 - p.smile) * hug;
      if (hug > 0.52) {
        p.mood = a > 1.97 && a < 2.54 ? 2 : 3;
        p.mouth = 0;
      }
      both(1.78 - 1.24 * squeeze, 1.61, 1.13 + 0.4 * squeeze, hug);
      p.heart = 0.57 * hug;
      p.spin += (0.29 - p.spin) * approach;
      break;
    }
    case 'pant':
      p.nod += 0.14 * sin(a * 9);
      p.stretch = 0.056 * sin(a * 9);
      p.mouth = 1;
      break;
    case 'hide':
      p.roll = 0.38;
      p.eyes = 0.68;
      p.nod = 0.08;
      break;
    case 'steal':
      p.look = -0.87;
      p.roll = 0.18;
      point(-1, 0.24, 0.53, 1.39, pulse(a, 0.25, opt.live ? 4 : 2.75), true);
      break;
    case 'rage':
      p.mouth = 3;
      p.stretch = 0.041 * sin(a * 23);
      p.left = 1.26 + 0.43 * sin(a * 16);
      p.y = 0.19 * abs(sin(a * 8));
      p.look = -0.85;
      p.mood = 0;
      break;
    case 'slip': {
      const stumble = opt.live ? a - 0.63 : a;
      p.sit = ease((stumble - 0.61) / 0.43) * (1 - ease((stumble - 1.7) / 0.55));
      p.cap = -0.42 * p.sit;
      p.roll = -0.41 * p.sit;
      p.wave = 0.91 * p.sit;
      p.left = 1.25 * p.sit;
      p.mouth = stumble < 1.85 ? 1 : 0;
      p.y = 0.19 * sin(PI * clamp((stumble - 0.4) / 0.55));
      break;
    }
    case 'pet': {
      // First feel the key depress, lean into the touch, then answer it.
      const side = opt.touch ? 2 * clamp(opt.touch.x) - 1 : 0;
      const dir = abs(side) < 0.12 ? (v % 2 ? 1 : -1) : Math.sign(side);
      const pressure = pulse(a, 0, 0.65 + delay, 0.16);
      const nuzzle = pulse(a, delay * 0.67, 1.34, 0.37);
      const reply = v >= 2 ? pulse(a, 0.7 + delay, 1.94, 0.32) : 0;
      const rebound = max(0, a - 0.57 - delay);
      const spring = sin(rebound * [15, 9, 7, 23, 10, 18][id]) * exp(-6 * rebound) * nuzzle;
      p.press += (1 - p.press) * 0.84 * pressure;
      p.cap -= dir * (0.084 * pressure - 0.18 * spring);
      p.stretch += 0.095 * spring - 0.064 * pressure;
      p.nod -= 0.23 * nuzzle + 0.08 * reply;
      p.roll -= dir * (0.12 + 0.26 * abs(side)) * nuzzle;
      p.spin += (0.31 + side * 0.21 - p.spin) * nuzzle;
      p.look += side * (pressure - reply * 0.3);
      p.eyes *= 1 - 0.8 * pressure;
      p.smile += (1 - p.smile) * max(nuzzle, reply);
      if (nuzzle > 0.52 || reply > 0.32) {
        p.mood = reply > 0.58 ? 3 : v === 1 && a > 0.76 ? 1 : 2;
        p.mouth = 0;
      }
      // The familiar Kin reaches toward the same hand, then lets it go.
      point(dir, dir * (0.94 + 0.69 * abs(side)), 1.95 + 0.065 * sin(12 * a), 2.23, reply);
      p.z += 0.33 * reply;
      break;
    }
    case 'tickle': {
      const giggle = pulse(a, 0, 1.34, 0.24);
      const laugh = sin((18 - 9 * delay) * a);
      p.roll += 0.27 * laugh * giggle;
      p.y += 0.13 * abs(laugh) * giggle;
      p.left += (1.29 + 0.23 * laugh) * giggle;
      p.wave += (1.12 - 0.21 * laugh) * giggle;
      if (giggle > 0.32) {
        p.mood = 2;
        p.mouth = laugh > -0.62 ? 2 : 0;
      }
      break;
    }
    case 'lift':
      p.stride = 0.59 * sin(a * 8);
      p.left = 1.42;
      p.mouth = 1;
      p.y = 0.28;
      p.roll = 0.16 * sin(a * 4);
      break;
    case 'land':
      p.stretch = -0.18 * cos(21 * a) * exp(-5 * a);
      p.y = 0.28 * abs(sin(a * 13)) * exp(-5 * a);
      break;
    case 'dizzy': {
      const shake = pulse(a, 0, 1.34, 0.24);
      p.look += shake * sin(14 * a);
      p.tilt += shake * cos(14 * a);
      p.roll += shake * 0.26 * sin(9 * a);
      if (shake > 0.28) p.mouth = 4;
      break;
    }
    case 'invert':
    case 'recover': {
      const falling = opt.act === 'invert';
      const drop = clamp((a - (v ? 0.29 : 0.12)) / 0.42);
      const catchTime = v ? 0.71 : 0.54;
      const swing = falling ? max(0, a - catchTime) : (opt.handoffSwing ?? 0) + a;
      const hanging = falling ? ease((a - (v ? 0.07 : 0.24)) / 0.3) : 1 - ease(a / 0.29);
      p.hang = hanging;
      p.y = falling
        ? 0.6 * sin(PI * drop) + 0.3 * exp(-3 * swing) * abs(sin(10 * swing))
        : 0.17 * abs(sin(a * 11)) * hanging;
      const settle = falling ? 1 : ease((2.76 - a) / 0.36);
      p.spin += (0.3 - p.spin) * settle;
      p.roll += (0.18 * sin(5 * swing) * hanging - p.roll) * settle;
      p.stride += (0.99 * sin(swing * 8) * hanging - p.stride) * settle;
      p.x = 0.31 * sin(5 * swing) * hanging;
      if (settle > 0.35) p.mouth = 1;
      p.stretch +=
        settle *
        ((v && falling ? -0.18 * pulse(a, 0, 0.34, 0.13) : 0) + 0.079 * sin(14 * swing) * exp(-3 * swing));
      for (const hand of [-1, 1]) point(hand, 0.5 + hand * 0.32, 0.049, 1.31, hanging, true);
      if (!falling) {
        p.sit = ease(a / 0.34) * (1 - ease((a - 0.84) / 0.61));
        p.stretch -= 0.2 * exp(-6 * abs(a - 0.34)) * cos(19 * (a - 0.34));
        p.cap += -0.35 * ease(a / 0.28) * (1 - ease((a - 1.64) / 0.37));
        point(1, 0.75, 4.07, 1.28, pulse(a, 1.29, 2.17));
        const glare = pulse(a, 0.93, 2.76, 0.28);
        if (glare > 0.38) p.mouth = 3;
        p.eyes += (0.62 - p.eyes) * glare;
        p.look += (-0.61 - p.look) * glare;
        p.roll += (-0.16 - p.roll) * glare;
      }
      break;
    }
    case 'glass': {
      p.spin = 0.21;
      if (a < 1.85) {
        const notice = pulse(a, 0, 1.85);
        p.tilt = 1;
        p.nod = -0.21 * notice;
        p.mouth = 1;
        if (v === 0) {
          p.y = 0.28 * sin(PI * clamp(a / 0.69));
          p.left = 1.34 * notice;
          p.wave = 0.85 * notice;
        } else if (v === 1) {
          p.eyes = 0.46;
          p.look = -1;
          p.roll = -0.17;
          p.smile = 0;
          p.mouth = 0;
        } else {
          const grip = ease((a - 0.04) / 0.44) * (1 - ease((a - 1.53) / 0.21));
          p.shake = pulse(a, 0.42, 1.58, 0.12) * (0.038 * sin(a * 53) + 0.02 * sin(a * 31));
          p.stretch = -0.11 * grip + 0.022 * sin(a * 26) * grip;
          p.eyes = 0.54;
          p.mouth = 3;
          p.cap = p.shake * 2;
          const rim = 6.8 * (1 - (opt.dome ?? 0)) + p.shake;
          both(1.58, min(2.58, rim - 0.09), 1.79, grip);
        }
      } else {
        const loop = (a - 1.85) % 10;
        const attempt = (v + Math.floor((a - 1.85) / 10)) % 3;
        const press = pulse(loop, 1, 2.75, 0.42);
        const search = pulse(loop, 2.5, 4.16);
        const escape = pulse(loop, 4, 6, 0.41);
        const slump = pulse(loop, 6, 7.72, 0.41);
        p.look = sin(4 * loop);
        p.nod = -0.19 * pulse(loop, 0, 1) + 0.24 * search;
        p.roll = 0.24 * search * cos(loop * 6);
        p.z = 0.86 * press;
        // This knock lands on the glass in card coordinates. The normal
        // touch-driven knock below targets the screen and would drift in AR.
        if (opt.card) {
          const a = opt.card.knockAge;
          const recoil = a < 0 ? sin(PI * clamp(-a / 0.25)) : exp(-8 * a) * sin(21 * a);
          point(-1, -1.32, 1.84, 1.95, press);
          point(1, 1.32, 1.84, 2.02 - 0.72 * recoil, press);
          p.press = a < 0 ? 0 : 0.72 * exp(-10 * a);
          p.look *= 0.28;
        } else both(1.32, 1.84, 1.95, press);
        p.eyes = 1 - 0.61 * (escape + slump);
        p.smile = 0;
        p.spin += 0.59 * cos(3 * loop) * search;
        if (attempt === 0) {
          // Hunch, grip the bottom rim, then pull. The latch never moves.
          p.stretch = -0.14 * escape + 0.036 * escape * sin(loop * 31);
          p.bow = 0.17 * escape;
          both(1.67, 0.19 + 0.075 * sin(loop * 26), 1.51, escape);
        } else if (attempt === 1) {
          p.tail = escape;
          point(1, 0.78, 1.1, 1.51, escape);
          p.mouth = escape > 0.45 ? 3 : 0;
        } else {
          p.z += -0.88 * pulse(loop, 4, 5.28) + 0.95 * pulse(loop, 5, 6, 0.41);
          p.stride = 0.92 * sin(19 * loop) * escape;
          p.y = 0.21 * abs(sin(19 * loop)) * escape;
          p.mouth = escape > 0.5 ? 1 : 0;
        }
        p.sit = slump;
        p.cap = -0.19 * slump;
        p.wave = -0.61 * slump;
        both(0.75, 1.53, 1.14, pulse(loop, 7.5, 10));
      }
      break;
    }
    case 'release': {
      const open = pulse(a, 0, 2.48, 0.31);
      switch (v % 4) {
        case 0:
          p.nod = -0.16 * open;
          p.eyes = 0.27;
          p.left = 1.3 * open;
          p.wave = 0.97 * open;
          break;
        case 1:
          p.y = 0.42 * abs(sin(a * 7)) * open;
          p.mood = 2;
          p.left = 1.6;
          p.wave = 1.2;
          break;
        case 2:
          p.tail = open;
          both(0.56, 1.31, 1.61, open);
          p.mood = 3;
          break;
        case 3:
          p.eyes = 0.42;
          p.look = -1;
          p.mouth = 3;
          p.roll = -0.17;
      }
      break;
    }
    case 'trace':
    case 'knock': {
      const x = opt.touch?.x ?? 0.5,
        y = opt.touch?.y ?? 0.5;
      const weight = opt.act === 'trace' ? 1 : 1 - ease((a - 0.1) / 0.28);
      const hand = x > 0.5 ? 1 : -1;
      p.look = 2 * x - 1;
      p.tilt = 1 - 2 * y;
      p.spin = 0.26 + 0.65 * p.look;
      p.z = 0.54;
      point(hand, x, y, 2.13, weight, true);
      break;
    }
    case 'birth':
      p.awake = ease(a / 0.71);
      p.left = 0.67;
      point(1, 0.72, 1.84, 1.4, ease((a - 0.59) / 0.38));
      break;
    case 'shield':
      both(0.28, 1.29, 1.07, 1);
      p.mood = 3;
      break;
    case 'brace':
      both(1.38, 2.32, 0.83, 1);
      p.eyes = 0.38;
      break;
  }
  if (opt.scan) {
    const { part, side, age, repeat } = opt.scan;
    const seen = ease(age / 0.17);
    if (repeat && age < 0.6) both(0.27, 1.35, 1.07, pulse(age, 0, 0.59, 0.15));
    switch (part) {
      case 'head':
        p.tilt = 1;
        p.nod = -0.15 * seen;
        p.roll = 0.15 * sin(4 * age);
        break;
      case 'eyes':
        p.cross = 0.24 * seen;
        p.eyes = 1;
        break;
      case 'chest':
        p.mood = 3;
        p.heart = 0.35 * exp(-age * 0.56);
        both(0.27, 1.35, 1.07, seen);
        break;
      case 'belly':
        p.mouth = 2;
        p.mood = 2;
        p.roll = 0.16 * sin(14 * age);
        p.wave = 0.81;
        p.left = 1.14;
        break;
      case 'arms':
        point(side, side * 1.51, 1.91 + 0.09 * sin(age * 7), 1.07, seen);
        break;
      case 'legs':
        p.y = 0.22 * abs(sin(age * 9)) * exp(-age);
        p.stretch = -0.13 * sin(age * 18) * exp(-age * 1.4);
        p.stride = 0.69 * side * seen;
        break;
      case 'usb':
        p.mouth = 1;
        p.y = 0.34 * sin(PI * clamp(age / 0.5));
        p.spin = 0.18 * sin(age * 5);
        break;
    }
  }
  if (p.mood === 3 || (p.mood === 2 && p.mouth === 3)) p.mouth = 0;
  return p;
}

// A retractable piston in each sleeve makes the physical contact unique.
// Resolve endpoints after the complete torso rotation, never in screen space
// for dome contact. For touch and the screen lip, unproject to a plane first.
export function reachFor(
  target: Contact,
  camera: T.Camera,
  arm: T.Group,
  wrist: T.Group,
  rod: T.Mesh,
  glove: T.Group,
  elbow: T.Group,
) {
  let goal = new T.Vector3(target.x, target.y, target.z);
  if (target.screen) {
    const ray = new T.Vector3(target.x * 2 - 1, 1 - target.y * 2, 0).unproject(camera).sub(camera.position);
    goal = camera.position.clone().addScaledVector(ray, (target.z - camera.position.z) / ray.z);
  }
  const parent = arm.parent!;
  parent.worldToLocal(goal);
  goal.sub(arm.position);
  const bend = ((target.screen && target.y < 0.29) || goal.y > 1.73) && target.weight > 0.07;
  // A swivel deploys outside the wide helmet when reaching overhead.
  const upper = bend ? new T.Vector3(target.hand * 1.19, 0.42, 0.62) : goal.clone();
  const amount = clamp(target.weight);
  const length = max(0.6, upper.length()) * (bend ? 0.47 + 0.53 * amount : 1);
  // Rotate the -Y sleeve axis towards the contact instead of stretching
  // the hand itself. The extra length belongs to the chrome rod.
  const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, -1, 0), upper.normalize());
  arm.quaternion.slerp(q, amount);
  wrist.rotation.x *= 1 - amount;
  wrist.position.x *= 1 - amount;
  wrist.position.z *= 1 - amount;
  glove.position.z *= 1 - amount;
  wrist.position.y += (-length + 0.355 - wrist.position.y) * amount;
  if (bend) {
    const hinge = new T.Vector3(0, -length, 0);
    const forearm = goal.applyQuaternion(arm.quaternion.clone().invert()).sub(hinge);
    const distance = forearm.length();
    const r = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, -1, 0), forearm.normalize());
    elbow.visible = true;
    elbow.position.copy(hinge);
    elbow.quaternion.copy(r);
    const cylinder = elbow.children[0];
    cylinder.scale.y = (distance - 0.29) * amount;
    cylinder.position.y = -cylinder.scale.y / 2;
    const grip = hinge.add(new T.Vector3(0, 0.355 - distance, 0).applyQuaternion(r));
    wrist.position.lerp(grip, amount);
    wrist.quaternion.slerp(r, amount);
  }
  const extension = bend ? length - 0.16 : -wrist.position.y - 0.16;
  rod.visible = extension > 0.31;
  rod.scale.y = extension;
  rod.position.y = -0.16 - extension * 0.5;
}
