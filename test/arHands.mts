import assert from 'node:assert/strict';
import test from 'node:test';
import { HandFilter, type Reading } from '../src/arHandFilter.js';

const empty: Reading = { landmarks: [], gestures: [] };

function reading(categoryName: string, score = 0.85): Reading {
  const hand = Array.from({ length: 21 }, () => ({ x: 0.4, y: 0.4 }));
  hand[0] = { x: 0.4, y: 0.7 };
  hand[4] = { x: 0.15, y: 0.45 };
  hand[5].x = 0.3;
  hand[17].x = 0.5;
  for (const i of [8, 12, 16, 20]) hand[i].y = 0.2;
  return { landmarks: [hand], gestures: [[{ categoryName, score }]] };
}

function hold(filter: HandFilter, data: Reading, start = 0) {
  return [0, 100, 200, 300, 400, 500].map((age) => filter.observe(data, start + age, 512, 384));
}

test('hand controls fire once after a 300 ms hold and require release before repeating', () => {
  for (const [name, action] of [
    ['Open_Palm', 'hello'],
    ['Victory', 'dance'],
    ['Pointing_Up', 'jump'],
    ['Thumb_Up', 'spin'],
    ['Closed_Fist', 'stop'],
  ]) {
    const f = new HandFilter();
    const pose = reading(name);
    const events = [null, null, null, { type: 'action', action }, null, null];
    assert.deepEqual(hold(f, pose), events);
    assert.equal(f.observe(empty, 600, 512, 384), null);
    assert.equal(f.observe(pose, 700, 512, 384), null);
    assert.equal(f.observe(empty, 800, 512, 384), null);
    assert.deepEqual(f.observe(empty, 960, 512, 384), { type: 'empty' });
    assert.deepEqual(hold(f, pose, 1060), events);
  }
});

test('rejects weak, brief, stale, ambiguous and malformed predictions', () => {
  const ambiguous = reading('Thumb_Up');
  ambiguous.landmarks.push(ambiguous.landmarks[0]);
  const malformed = reading('Pointing_Up');
  malformed.landmarks[0][4].x = NaN;
  const folded = reading('Open_Palm');
  folded.landmarks[0][16].y = 0.55;
  for (const pose of [empty, reading('Victory', 0.53), reading('Thumb_Down'), malformed, ambiguous, folded])
    assert.deepEqual(hold(new HandFilter(), pose), Array(6).fill(null));
  const f = new HandFilter();
  for (const time of [0, 100, 200, 1000, 1000, 900, 1100, 1200])
    assert.equal(f.observe(reading('Victory'), time, 512, 384), null);
  assert.equal(f.observe(reading('Thumb_Up'), 1300, 512, 384), null);
  assert.equal(f.observe(reading('Victory'), 1400, 512, 384), null);
});

test('pinch uses raw unmirrored coordinates and pixel distances, smooths motion, and releases on rotation', () => {
  const f = new HandFilter();
  const pinch = reading('None');
  pinch.landmarks[0][4] = { x: 0.36, y: 0.2 };
  const events = hold(f, pinch);
  assert.deepEqual(events[3], { type: 'pinch', x: 0.38, y: 0.2 });
  pinch.landmarks[0][4].x = 0.5;
  pinch.landmarks[0][8].x = 0.57;
  // 0.07 of a 512 px frame is above the initial threshold, within the hold tolerance.
  const moved = f.observe(pinch, 600, 512, 384);
  assert.ok(moved?.type === 'pinch' && moved.x > 0.38 && moved.x < 0.535);
  assert.deepEqual(f.observe(pinch, 700, 384, 512), { type: 'empty' });
  assert.deepEqual(hold(new HandFilter(), pinch), Array(6).fill(null));
  // A closed fist can also bring the thumb and index finger into contact.
  const fist = reading('Closed_Fist');
  fist.landmarks[0][4] = fist.landmarks[0][8];
  assert.deepEqual(hold(new HandFilter(), fist)[3], { type: 'action', action: 'stop' });
});
