// Playback runs in toy space. Moving a phone or adjusting the model never
// changes its action clock. Only the XR placement owns the world transform.
export type Trick = 'hello' | 'boop' | 'spin' | 'dance' | 'jump' | 'curious' | 'sleepy' | 'idle';
const duration: Record<Trick, number> = {
  hello: 3,
  boop: 1.62,
  spin: 1.62,
  dance: 3,
  jump: 0.9,
  curious: 2.6,
  sleepy: 4,
  idle: Infinity,
};
const spontaneous: Trick[] = ['curious', 'jump', 'dance', 'hello', 'spin'];
const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));

export class PlayMotion {
  private clock = 0;
  private previous?: number;
  private action: Trick = 'hello';
  private last: Trick = 'hello';
  private began = 0.95;
  private lastInput = 0;
  private next = 0;
  private entry = 0;
  private calm = false;
  yaw = 0;
  scale = 1;
  x = 0.5;
  y = 0.48;

  constructor(
    private readonly announce: (name: Trick) => void,
    private readonly random = Math.random,
  ) {
    this.reset();
  }

  reset() {
    this.previous = undefined;
    this.entry = this.clock;
    this.action = this.last = 'hello';
    this.began = this.clock + 0.95;
    this.announce(this.action);
    this.interact();
  }

  get elapsed() {
    return this.clock - this.began;
  }

  pause() {
    this.previous = undefined;
  }

  interact() {
    this.lastInput = this.clock;
    this.next = this.clock + 8 + this.random() * 7;
  }

  perform(action: Trick, automatic = false) {
    if (!automatic) this.interact();
    this.began = this.clock;
    this.action = action;
    if (action !== 'idle') this.last = action;
    this.announce(action);
  }

  sample(now: number, calm: boolean): KinViewOptions {
    if (this.previous !== undefined) this.clock += Math.max(0, now - this.previous) / 1000;
    this.previous = now;
    if (calm !== this.calm) {
      this.calm = calm;
      this.perform('idle');
      this.entry = -Infinity;
    }
    if (this.clock - this.began >= duration[this.action]) this.perform('idle', true);
    if (!calm && this.action === 'idle' && this.clock >= this.next) {
      const choices = spontaneous.filter((item) => item !== this.last);
      const yawn = this.clock - this.lastInput > 30 && this.last !== 'sleepy';
      this.perform(yawn ? 'sleepy' : choices[Math.floor(this.random() * choices.length)], true);
      this.next = this.clock + 8 + this.random() * 7;
    }
    const action = this.action;
    // Reduced motion keeps a single expressive pose for requested actions
    // while the XR camera continues to update at the device's frame rate.
    const age = calm ? (action === 'hello' ? 2.1 : 0.28) : Math.max(0, this.clock - this.began);
    const mode = action === 'boop' ? 1 : action === 'spin' ? 2 : action === 'dance' ? 3 : 0;
    const options: KinViewOptions = {
      live: true,
      mode,
      age,
      t: calm ? 1.5 : this.clock,
      play: {
        x: this.x,
        y: this.y,
        scale: this.scale,
        yaw: this.yaw,
        entry: calm ? 2 : Math.min(2, this.clock - this.entry),
        jump: action === 'jump' && !calm ? age : -1,
      },
    };
    if (action === 'hello') {
      options.act = 'hello';
      options.actAge = age;
    }
    if (action === 'sleepy') {
      options.act = age < 1.45 ? 'sleepy' : 'wake';
      options.actAge = age < 1.45 ? age : age - 1.45;
    }
    if (action === 'curious') {
      const sweep = Math.sin((Math.PI * age) / duration.curious);
      options.look = 1.8 * sweep * Math.sin(4.3 * age);
      options.tilt = 0.9 * sweep;
      options.yaw = 0.32 * sweep * Math.sin(3.5 * age);
    }
    if (action === 'jump' && calm) options.mode = 1;
    return options;
  }
}

// Hand landmarks are normalized against the full sensor, before object-fit:cover.
export function onScreen(x: number, y: number, w: number, h: number, vw: number, vh: number) {
  const scale = Math.max(w / vw, h / vh);
  return {
    x: clamp(0.5 + ((x - 0.5) * vw * scale) / w, 0.12, 0.88),
    y: clamp(0.5 + ((y - 0.5) * vh * scale) / h, 0.19, 0.74),
  };
}

export function touchPlay(surface: HTMLElement, motion: PlayMotion, tap: () => void, signal: AbortSignal) {
  type Point = { x: number; y: number };
  const touches = new Map<number, Point>();
  let start: Point | undefined;
  let dragged = false;
  const span = () => {
    const [a, b] = [...touches.values()];
    return Math.hypot(b.x - a.x, b.y - a.y);
  };
  surface.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0 || touches.size >= 2) return;
      const p = { x: e.clientX, y: e.clientY };
      surface.setPointerCapture(e.pointerId);
      dragged = touches.size > 0;
      touches.set(e.pointerId, p);
      start = p;
      motion.interact();
    },
    { signal },
  );
  surface.addEventListener(
    'pointermove',
    (e) => {
      const p = touches.get(e.pointerId);
      if (!p || !start) return;
      const point = { x: e.clientX, y: e.clientY };
      const old = touches.size === 2 ? span() : 0;
      touches.set(e.pointerId, point);
      if (touches.size === 2) {
        if (old > 4) motion.scale = clamp((motion.scale * span()) / old, 0.5, 2);
      } else {
        if (!dragged && Math.hypot(point.x - start.x, point.y - start.y) < 7) return;
        dragged = true;
        motion.yaw += (point.x - p.x) / 90;
      }
      motion.interact();
    },
    { signal },
  );
  const finish = (e: PointerEvent) => {
    if (!touches.delete(e.pointerId)) return;
    if (!touches.size && !dragged && e.type === 'pointerup') tap();
    if (!touches.size) start = undefined;
  };
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    surface.addEventListener(type, finish, { signal });
  }
}
