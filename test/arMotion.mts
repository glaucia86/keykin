import assert from 'node:assert/strict';
import test from 'node:test';
import type {} from '../src/kin.js';
import { PlayMotion, onScreen, type Trick } from '../src/arMotion.js';

function controls(random = 0) {
  const events: Trick[] = [];
  const play = new PlayMotion(
    (action) => events.push(action),
    () => random,
  );
  return { play, events, sample: (ms: number) => play.sample(ms, false) };
}

test('spontaneous actions respect the 8–15 second delay, avoid repeats, and eventually yawn', () => {
  const { events, sample } = controls();
  assert.equal(sample(0).play?.entry, 0);
  assert.equal(sample(2600).act, 'hello');
  assert.equal(sample(7999).act, undefined);
  assert.equal(events.at(-1), 'idle');
  sample(8000);
  assert.equal(events.at(-1), 'curious');
  sample(16000);
  assert.equal(events.at(-1), 'jump');
  sample(24000);
  assert.equal(events.at(-1), 'curious');
  assert.equal(sample(32000).act, 'sleepy');
  assert.equal(sample(33700).act, 'wake');
  const later = controls(0.999);
  later.sample(0);
  later.sample(14990);
  assert.equal(later.events.at(-1), 'idle');
  later.sample(15000);
  assert.equal(later.events.at(-1), 'spin');
});

test('touch interrupts a trick, tracking loss pauses a jump and moving starts a fresh entrance', () => {
  const { play, events, sample } = controls();
  sample(1000);
  play.perform('dance');
  assert.equal(sample(1500).mode, 3);
  play.perform('jump');
  assert.equal(sample(1900).play?.jump, 0.4);
  play.pause();
  assert.equal(sample(15000).play?.jump, 0.4);
  assert.equal(sample(15600).play?.jump, -1);
  play.perform('spin');
  assert.equal(sample(15900).mode, 2);
  play.perform('idle');
  assert.equal(sample(16000).mode, 0);
  play.reset();
  assert.equal(sample(17300).play?.entry, 0);
  assert.equal(events.at(-1), 'hello');
});

test('reduced motion holds poses, disables automatic moves, and leaves direct manipulation responsive', () => {
  const { play, events } = controls();
  const first = play.sample(0, true);
  assert.equal(first.play?.entry, 2);
  assert.deepEqual(play.sample(94000, true), first);
  assert.equal(events.at(-1), 'idle');
  play.perform('dance');
  assert.deepEqual(play.sample(94100, true), play.sample(95100, true));
  play.yaw = 1;
  play.scale = 1.5;
  const view = play.sample(95200, true);
  assert.equal(view.play?.yaw, 1);
  assert.equal(view.play?.scale, 1.5);
  assert.equal(view.mode, 3);
  play.perform('jump');
  assert.equal(play.sample(95300, true).play?.jump, -1);
  assert.equal(play.sample(95500, false).mode, 0);
});

test('hand placement compensates for centered video crops in both orientations', () => {
  assert.deepEqual(onScreen(0.5, 0.5, 400, 800, 640, 480), { x: 0.5, y: 0.5 });
  const p = onScreen(0.55, 0.45, 400, 800, 640, 480);
  assert.ok(Math.abs(p.x - 19 / 30) < 1e-10 && Math.abs(p.y - 0.45) < 1e-10);
  const landscape = onScreen(0.6, 0.4, 800, 400, 400, 600);
  assert.ok(Math.abs(landscape.x - 0.6) < 1e-10 && Math.abs(landscape.y - 0.2) < 1e-10);
  assert.deepEqual(onScreen(0.96, 0.13, 400, 800, 640, 480), { x: 0.88, y: 0.19 });
});
