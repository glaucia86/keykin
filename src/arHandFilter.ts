// Keep the model and its landmarks in the worker. A recognized action fires
// once per hold. Pinches stay live and return unmirrored full-frame coordinates.
type Action = 'hello' | 'dance' | 'jump' | 'spin' | 'stop';
type Point = { x: number; y: number };
type Pose = { type: 'action'; action: Action } | ({ type: 'pinch' } & Point);
export type HandEvent = Pose | { type: 'ready' | 'failed' | 'empty' };
export type Reading = {
  landmarks: Point[][];
  gestures: { categoryName: string; score: number }[][];
};

const gestures = new Map<string, Action>([
  ['Open_Palm', 'hello'],
  ['Victory', 'dance'],
  ['Pointing_Up', 'jump'],
  ['Thumb_Up', 'spin'],
  ['Closed_Fist', 'stop'],
]);

function identify(data: Reading, width: number, height: number, pinching: boolean): Pose | undefined {
  if (data.landmarks.length !== 1) return;
  const hand = data.landmarks[0];
  if (hand.length !== 21 || !hand.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))) return;
  const distance = (a: number, b: number) =>
    Math.hypot((hand[a].x - hand[b].x) * width, (hand[a].y - hand[b].y) * height);
  const palm = Math.max(distance(0, 9), distance(5, 17));
  if (palm < 18) return;
  const best = data.gestures[0]?.[0];
  const action = gestures.get(best?.categoryName);
  // A fist can bring both fingertips together. Require the index to extend
  // beyond the palm. Use a wider release threshold to avoid chattering.
  const separation = distance(4, 8) / palm;
  if (action !== 'stop' && distance(0, 8) > 1.13 * palm && separation < (pinching ? 0.36 : 0.23)) {
    const x = (hand[4].x + hand[8].x) / 2,
      y = (hand[4].y + hand[8].y) / 2;
    if (x >= 0 && y >= 0 && x <= 1 && y <= 1) return { type: 'pinch', x, y };
  }
  if (!action) return;
  // Validate the palm against the four extended fingers as well as the
  // classifier. Back-of-hand views often have lower palm confidence.
  if (action === 'hello' && ![8, 12, 16, 20].every((tip) => distance(0, tip) > distance(0, tip - 2) * 1.08))
    return;
  if (best.score >= (action === 'hello' ? 0.58 : 0.65)) return { type: 'action', action };
}

export class HandFilter {
  private active?: Action | 'pinch';
  private candidate?: Action | 'pinch';
  private since = 0;
  private samples = 0;
  private quiet?: number;
  private last = -Infinity;
  private cooldown = 0;
  private width = 0;
  private height = 0;
  private point?: Point;

  observe(data: Reading, time: number, width: number, height: number): HandEvent | null {
    if (!Number.isFinite(time) || time <= this.last) return null;
    const changed = width !== this.width || height !== this.height;
    if (changed || time - this.last > 320) {
      this.candidate = this.quiet = this.point = undefined;
    }
    this.last = time;
    this.width = width;
    this.height = height;
    if (changed && this.active) {
      this.active = undefined;
      return { type: 'empty' };
    }
    const pose = identify(data, width, height, this.active === 'pinch');
    const kind = pose?.type === 'action' ? pose.action : pose?.type;
    if (this.active && kind !== this.active) {
      this.quiet ??= time;
      if (time - this.quiet < 160) return null;
      this.active = this.point = undefined;
      return { type: 'empty' };
    }
    this.quiet = undefined;
    if (!pose) {
      this.candidate = undefined;
      return null;
    }
    if (!this.active) {
      if (this.candidate !== kind) {
        this.candidate = kind;
        this.since = time;
        this.samples = 0;
      }
      if (++this.samples < 3 || time - this.since < 300 || time < this.cooldown) return null;
      this.active = kind;
      this.candidate = undefined;
      this.cooldown = time + 600;
      if (pose.type === 'pinch') this.point = pose;
      return pose;
    }
    if (pose.type === 'action') return null;
    const previous = this.point ?? pose;
    const x = previous.x + (pose.x - previous.x) * 0.65;
    const y = previous.y + (pose.y - previous.y) * 0.65;
    this.point = { x, y };
    return { type: 'pinch', x, y };
  }
}
