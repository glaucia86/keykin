// The collection stores the highest unlocked level for each month. Animation
// is pure and shared by the Studio, the yearbook and the private AR player.
const moveMilestones = [1, 3, 7, 14, 21] as const;
const monthlySteps = [
  'Shuffle',
  'Heartbeat',
  'Twist',
  'Raindrops',
  'Disco',
  'Sunrise',
  'Moonwalk',
  'Stargazer',
  'Clockwork',
  'Ghost walk',
  'Comet',
  'Fireworks',
] as const;
function moveTitle(month: number, level: number) {
  return ['Double wave', 'Side step', 'Jump & spin', monthlySteps[month - 1], 'Full routine'][level - 1];
}

const moveBeats = [4, 4, 3, 8, 19];
function moveBeat(month: number) {
  // Twelve distinct tempos, independent of token counts and the Kin's own BPM.
  return 60 / (101 + ((month * 7) % 12) * 3);
}

function moveDuration(month: number, level: number) {
  return moveBeat(month) * moveBeats[level - 1];
}

function sampleMove(month: number, level: number, seconds: number): KinViewOptions {
  const beat = moveBeat(month);
  const t = Math.max(0, Math.min(seconds, moveDuration(month, level)));
  let at = t / beat;
  let part = level;
  // Each phrase returns to the same rest pose so the routine joins cleanly.
  if (part === 5) {
    for (const step of [1, 2, 4, 3]) {
      part = step;
      if (at <= moveBeats[step - 1]) break;
      at -= moveBeats[step - 1];
    }
  }
  const { sin, cos, PI, max, min, abs } = Math;
  const clamp = (v: number) => max(0, min(1, v));
  const ease = (v: number) => ((v = clamp(v)), v * v * (3 - 2 * v));
  const end = moveBeats[part - 1];
  const edge = ease(at * 2) * ease((end - at) * 2);
  const swing = sin(PI * at);
  const bounce = sin(PI * 2 * at);
  const side = month % 2 ? 1 : -1;
  const pose = {
    x: 0,
    y: 0,
    turn: 0,
    lean: 0,
    nod: 0,
    stretch: 0,
    stride: 0,
    right: 0,
    left: 0,
    lift: 0,
    stance: 0,
    energy: edge,
  };
  if (part === 1) {
    const first = 1 - ease((at - 1.6) / 0.8);
    pose.right = (1.58 + 0.39 * bounce) * first;
    pose.left = (2.04 - 0.42 * bounce) * (1 - first);
    pose.lean = (first - 0.5) * 0.42;
    pose.nod = 0.11 * bounce;
    pose.turn = 0.22 * swing;
  } else if (part === 2) {
    // Step out with the leading boot and bring the other one in. Offsetting
    // each foot by half the change in stance keeps the support foot planted.
    const step = Math.floor(at);
    const fraction = at - step;
    const direction = step < 2 ? side : -side;
    const reach = step % 2 === 0;
    const travel = ease(fraction);
    pose.x = direction * 0.27 * ((step % 2) + travel) + (step < 2 ? 0 : side * 0.54);
    pose.stance = 0.27 * (reach ? travel : 1 - travel);
    pose.lift = direction * (reach ? 1 : -1) * 0.24 * sin(PI * fraction);
    pose.lean = -direction * 0.19 * abs(swing);
    pose.right = 0.35 + 0.32 * swing;
    pose.left = 0.85 - 0.32 * swing;
    pose.nod = -0.08 * bounce;
  } else if (part === 3) {
    // Squat, take off, rotate only while airborne, then absorb the landing.
    const air = clamp((at - 0.64) / 1.36);
    const arc = 4 * air * (1 - air);
    const compress = sin(PI * clamp(at / 0.64)) + sin(PI * clamp((at - 2) / 0.74));
    pose.turn = side * PI * 2 * ease(air);
    pose.y = 0.78 * arc;
    pose.stretch = 0.05 * arc - 0.15 * compress;
    pose.left = 1.77 * arc;
    pose.right = 1.05 * arc;
    pose.stride = side * 0.53 * arc;
    pose.nod = 0.19 * compress;
  } else {
    const beat = at * PI;
    pose.stride = 0.51 * swing;
    pose.lean = 0.18 * cos(beat);
    pose.y = 0.14 * abs(swing);
    pose.right = 0.69 + 0.52 * cos(beat);
    pose.left = 1.26 - 0.52 * cos(beat);
    switch (month) {
      case 1:
        pose.x = 0.46 * sin(beat / 2);
        pose.turn = -0.38 * swing;
        break;
      case 2:
        pose.left = 1.42 + 0.7 * bounce;
        pose.right = pose.left - 0.5;
        pose.stretch = 0.12 * bounce;
        break;
      case 3:
        pose.turn = 0.85 * swing;
        pose.lean *= 1.62;
        break;
      case 4:
        pose.y = 0.36 * abs(swing);
        pose.stretch = -0.11 * (1 - abs(swing));
        pose.nod = -0.19 * bounce;
        break;
      case 5:
        pose.right = 0.81 + 0.92 * swing;
        pose.left = 1.39 - 0.95 * swing;
        pose.x = 0.34 * cos(beat);
        break;
      case 6:
        pose.nod = 0.23 * cos(beat / 2);
        pose.right = 0.65 - 0.9 * cos(beat / 2);
        pose.left = pose.right + 0.58;
        break;
      case 7:
        pose.turn = 1.08 * cos(beat / 4);
        pose.x = -0.56 * sin(beat / 4);
        pose.stride = 0.71 * bounce;
        break;
      case 8:
        pose.nod = -0.29;
        pose.right += 0.59;
        pose.left += 0.59;
        pose.turn = 0.64 * sin(beat / 2);
        break;
      case 9:
        pose.turn = 0.51 * Math.tanh(4.5 * swing);
        pose.nod = 0.18 * Math.tanh(5 * bounce);
        pose.stride = 0;
        break;
      case 10:
        pose.x = 0.34 * sin(beat / 2);
        pose.y = 0.22 * (1 - cos(beat / 2));
        pose.stride = 0;
        pose.lean = 0.39 * swing;
        break;
      case 11:
        pose.turn = 0.62 * cos(beat / 2);
        pose.lean = -0.29 * cos(beat / 2);
        pose.x = 0.47 * swing;
        break;
      case 12:
        pose.y = 0.44 * abs(swing);
        pose.right = 1.45 * abs(swing);
        pose.left = 2.13 * abs(swing);
        pose.turn = 0.58 * sin(beat / 2);
        break;
    }
  }
  return { t, live: true, routine: pose };
}
