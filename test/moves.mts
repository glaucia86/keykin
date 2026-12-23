import test from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';
import type {} from '../src/kin.js';

function moves() {
  const calls: string[] = [];
  const context = {
    zero: (m: number) => String(m).padStart(2, '0'),
    countDays: (month: number, year: number) => new Date(Date.UTC(year, month, 0)).getUTCDate(),
    sessionStorage: { setItem: (_: string, value: string) => calls.push(value) },
  };
  for (const file of ['moves', 'identity'])
    runInNewContext(readFileSync('.build/' + file + '.js', 'utf8'), context);
  return {
    calls,
    ...(context as typeof context & {
      earnMoves(year: number, month: number, days: number): void;
      unlockedMoves(year: number, month: number): number;
      finishMemoryLoad(): void;
      unpackCollection(text: string): { version: number; moves: Record<string, number> };
      sampleMove(m: number, l: number, t: number): KinViewOptions;
      moveDuration(m: number, l: number): number;
      moveTitle(m: number, l: number): string;
    }),
  };
}

test('all monthly moves rest at both ends, retain their poses on replay and remain finite through every step', () => {
  const { sampleMove, moveDuration, moveTitle } = moves();
  const monthPoses = new Set<string>();
  const named = new Set<string>();
  for (let month = 1; month <= 12; month++) {
    named.add(moveTitle(month, 4));
    monthPoses.add(JSON.stringify(sampleMove(month, 4, moveDuration(month, 4) * 0.29).routine));
    for (let level = 1; level <= 5; level++) {
      const end = moveDuration(month, level);
      assert.ok(end > 1 && end < 12);
      assert.ok((sampleMove(month, level, 0).routine?.energy ?? 1) < 1e-9);
      assert.ok((sampleMove(month, level, end).routine?.energy ?? 1) < 1e-9);
      const firstPass = sampleMove(month, level, 0.42);
      for (let t = 0; t < end; t += 1 / 24) {
        const frame = sampleMove(month, level, t).routine!;
        assert.ok(Object.values(frame).every(Number.isFinite));
        assert.ok(frame.stretch >= -0.2 && frame.y >= 0 && frame.y < 1);
      }
      assert.deepEqual(sampleMove(month, level, 0.42), firstPass);
    }
    const apex = sampleMove(month, 3, (moveDuration(month, 3) * 1.32) / 3).routine!;
    assert.ok(apex.y > 0.72 && Math.abs(apex.turn) > 3);
  }
  assert.equal(named.size, 12);
  assert.equal(monthPoses.size, 12);
});

test('monthly achievements survive decreases, repeated reads and identity restoration without setting up an edition', () => {
  const { calls, earnMoves, unlockedMoves, finishMemoryLoad } = moves();
  earnMoves(2026, 1, 7);
  assert.equal(unlockedMoves(2026, 1), 3);
  finishMemoryLoad();
  assert.equal(unlockedMoves(2026, 1), 3);
  const progress = [0, 1, 2, 3, 4, 7, 13, 14, 20, 21, 25, 1, 0].map((days) => {
    earnMoves(2026, 2, days);
    return unlockedMoves(2026, 2);
  });
  assert.deepEqual(progress, [0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 5, 5]);
  assert.equal(calls.length, 5);
  // A malformed source cannot mint a movement.
  earnMoves(2027, 2, 29);
  assert.equal(unlockedMoves(2027, 2), 0);
  earnMoves(2028, 2, 29);
  const stored = JSON.parse(calls.at(-1)!);
  assert.equal(stored.editions.length, 0);
  assert.deepEqual(stored.moves, { '2026-01': 3, '2026-02': 5, '2028-02': 5 });
  assert.doesNotMatch(calls.at(-1)!, /date|tokens|29|active|response/i);
});

test('private v1 backups migrate in memory and reject unexpected move IDs or counts', () => {
  const { unpackCollection } = moves();
  const v1 = { kind: 'keykin.private', version: 1, current: 0, editions: [], bonds: {} };
  const v2 = unpackCollection(JSON.stringify(v1));
  assert.equal(v2.version, 2);
  assert.equal(Object.keys(v2.moves).length, 0);
  for (const invalid of [
    { '2026-13': 1 },
    { '2026-01': -1 },
    { '2026-02': 6 },
    { '2026-01': 4.5 },
    { tokens: 1 },
    null,
    [],
  ])
    assert.throws(() => unpackCollection(JSON.stringify({ ...v2, moves: invalid })));
  assert.throws(() => unpackCollection(JSON.stringify({ ...v1, moves: {} })));
  assert.equal(unpackCollection(JSON.stringify({ ...v2, moves: { '2026-03': 4 } })).moves['2026-03'], 4);
});
