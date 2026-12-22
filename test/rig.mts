// Render-independent regression tests. Uses the production Three.js matrices,
// including the parent transform, without a GPU or a wall clock.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import { runInNewContext } from 'node:vm';
import * as T from 'three';

type Contact = { hand: number; x: number; y: number; z: number; weight: number; screen: boolean };
type Pose = {
  roll: number;
  press: number;
  mood: number;
  contacts: Contact[];
  shake: number;
  hang: number;
  sit: number;
  stride: number;
  stretch: number;
  cap: number;
};
const binding = {
  exports: {} as {
    expression(kin: Partial<Kin>, options: Record<string, unknown>, time: number, phase: number): Pose;
    reachFor(
      target: Contact,
      camera: T.Camera,
      arm: T.Group,
      wrist: T.Group,
      rod: T.Mesh,
      glove: T.Group,
      elbow: T.Group,
    ): void;
  },
};
const code = buildSync({
  entryPoints: ['src/expression.ts'],
  bundle: true,
  format: 'cjs',
  write: false,
  external: ['three'],
});
runInNewContext(code.outputFiles[0].text, { module: binding, require: () => T });
const { expression, reachFor } = binding.exports;
const pose = (act: string, actAge: number, variant = 0) =>
  expression(
    { name: 'Piko' },
    {
      live: true,
      act,
      actAge,
      variant,
      dome: 0.665,
    },
    actAge,
    actAge * 4 * Math.PI,
  );

function joint(target: Contact) {
  const torso = new T.Group();
  torso.position.set(-0.31, 1.18, 0.35);
  torso.rotation.set(0.16, -0.24, 0.05);
  torso.scale.set(1.07, 0.84, 1.07);
  const arm = new T.Group(),
    wrist = new T.Group(),
    glove = new T.Group(),
    elbow = new T.Group(),
    rod = new T.Mesh();
  torso.add(arm);
  arm.add(wrist, elbow, rod);
  elbow.add(new T.Mesh());
  wrist.add(glove);
  arm.position.set(0.745 * target.hand, 0.135, 0.347);
  wrist.position.set(0.095 * target.hand, -0.436, 0.055);
  wrist.rotation.x = -0.52;
  glove.position.set(0, -0.355, 0.01);
  const camera = new T.PerspectiveCamera(35, 1, 0.5, 100);
  camera.position.set(0, 3.2, 10.6);
  camera.lookAt(0, 2, 0);
  camera.updateMatrixWorld();
  reachFor(target, camera, arm, wrist, rod, glove, elbow);
  const hand = glove.getWorldPosition(new T.Vector3());
  if (!target.screen) return hand;
  hand.project(camera);
  return new T.Vector3((1 + hand.x) / 2, (1 - hand.y) / 2, 0);
}

test('two gloves follow the actual vibrating collar during the learned hold', () => {
  assert.equal(pose('glass', 0.92).contacts.length, 0);
  assert.equal(pose('glass', 0.92, 1).contacts.length, 0);
  for (let frame = 12; frame <= 35; frame++) {
    const p = pose('glass', frame / 24, 2);
    assert.equal(p.contacts.length, 2);
    for (const target of p.contacts) {
      const hand = joint(target);
      assert.ok(Math.abs(Math.hypot(hand.x, hand.z) - 2.39) < 0.01);
      assert.ok(Math.abs(hand.y + 0.09 - (6.8 * (1 - 0.665) + p.shake)) < 0.001);
    }
  }
  assert.equal(pose('release', 0.03).contacts.length, 0);
});

test('inversion anticipates a repeat, grabs both corners, swings, sits and rights the key', () => {
  assert.ok(pose('invert', 0.19, 1).hang > pose('invert', 0.19).hang);
  const p = pose('invert', 1.05);
  assert.notEqual(p.stride, pose('invert', 1.27).stride);
  assert.equal(p.contacts.length, 2);
  for (const target of p.contacts) assert.ok(Math.abs(joint(target).y - 0.049) < 0.001);
  assert.equal(pose('recover', 0.6).sit, 1);
  assert.ok(pose('recover', 0.6).cap < 0);
  assert.equal(Math.abs(pose('recover', 2.4).cap), 0);
});

test('pointer and hand coincide after a nonuniform scale and a camera projection', () => {
  for (const [x, y] of [
    [0.28, 0.18],
    [0.62, 0.32],
    [0.51, 0.79],
  ]) {
    const p = expression({ name: 'Mizu' }, { live: true, act: 'trace', touch: { x, y } }, 0, 0);
    assert.ok(joint(p.contacts[0]).distanceTo(new T.Vector3(x, y, 0)) < 0.001);
  }
});

test('six reactions and seven archetypes have distinct pose curves', () => {
  const curve = (kin: Partial<Kin>) =>
    JSON.stringify(
      [0.08, 0.23, 0.46, 0.82].map((t) =>
        expression(kin, { live: true, mode: 1, age: t }, t, t * 4 * Math.PI),
      ),
    );
  const names = ['Piko', 'Numa', 'Mizu', 'Texi', 'Zuro', 'Lubi'];
  assert.equal(new Set(names.map((name) => curve({ name }))).size, 6);
  const roles = [
    'Night Owl',
    'Early Builder',
    'Burst Coder',
    'Weekend Warrior',
    'The Consistent',
    'The Explorer',
    'Deep Diver',
  ];
  assert.equal(new Set(roles.map((archetype) => curve({ name: 'Piko', archetype }))).size, 7);
});

test('affection follows the touched side, anticipates a familiar hand and releases cleanly', () => {
  const styles = new Set<string>();
  for (const name of ['Piko', 'Numa', 'Mizu', 'Texi', 'Zuro', 'Lubi']) {
    const at = (act: string, actAge: number, variant = 0, x = 0.81) =>
      expression({ name }, { live: true, act, actAge, variant, touch: { x, y: 0.25 } }, 2, 0);
    assert.ok(at('pet', 0.49, 0, 0.2).roll > at('pet', 0.49).roll);
    assert.ok(at('pet', 0.42).press > 0.7);
    assert.equal(at('pet', 1.2).contacts.length, 0);
    assert.equal(at('pet', 1.31, 2).contacts[0].hand, 1);
    assert.equal(at('pet', 1.31, 2, 0.21).contacts[0].hand, -1);
    assert.equal(at('pet', 1.31, 2).mood, 3);
    styles.add(JSON.stringify([at('pet', 0.7).press, at('pet', 0.8).stretch]));
    for (const [action, span] of [
      ['hello', 3],
      ['reunion', 3.2],
      ['pet', 1.94],
      ['tickle', 1.34],
    ] as const)
      assert.deepEqual(at(action, span, 3), at('', span, 3), name + ' ' + action);
  }
  assert.equal(styles.size, 6);
});
