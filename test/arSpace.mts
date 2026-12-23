import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { createPlacement, runSpace, METRES_PER_UNIT } from '../src/arSpace.js';

function room() {
  const placement = createPlacement();
  const pose = (matrix: T.Matrix4) => ({ transform: { matrix: matrix.toArray() } });
  const state = {
    eye: new T.Matrix4() as T.Matrix4 | null,
    hit: new T.Matrix4().makeTranslation(0, -0.1, -0.6) as T.Matrix4 | null,
    tracked: null as T.Matrix4 | null,
    anchor: undefined as undefined | Promise<XRAnchor>,
  };
  const frame = {
    getViewerPose: () => state.eye && pose(state.eye),
    getHitTestResults: () =>
      state.hit ? [{ getPose: () => pose(state.hit!), createAnchor: () => state.anchor }] : [],
    getPose: () => state.tracked && pose(state.tracked),
  } as unknown as XRFrame;
  return {
    state,
    placement,
    update: (command?: 'place' | 'move') =>
      placement.update(frame, {} as XRReferenceSpace, {} as XRHitTestSource, command),
  };
}

test('tabletop requires a current upward hit, stays fixed as the viewer moves, and resets with the reference', () => {
  const { state, placement, update } = room();
  assert.equal(4.25 * METRES_PER_UNIT, 0.18);
  for (const angle of [Math.PI / 6, Math.PI / 2, Math.PI]) {
    state.hit = new T.Matrix4().makeRotationX(angle).setPosition(0, -0.1, -0.6);
    assert.equal(update('place'), 'search');
  }
  state.hit = new T.Matrix4().makeTranslation(0, -0.1, -0.6);
  assert.equal(update(), 'ready');
  state.hit = null;
  assert.equal(update('place'), 'search');
  state.hit = new T.Matrix4().makeTranslation(0.04, -0.2, -0.4);
  assert.equal(update('place'), 'placed');
  const initial = placement.matrix.clone();
  assert.deepEqual(new T.Vector3().setFromMatrixPosition(initial).toArray(), [0.04, -0.2, -0.4]);
  state.eye = null;
  assert.equal(update(), 'lost');
  state.eye = new T.Matrix4().makeTranslation(-0.1, 0, 0);
  state.hit = new T.Matrix4().makeTranslation(-0.24, -0.2, -0.6);
  assert.equal(update(), 'placed');
  assert.ok(placement.matrix.equals(initial));
  assert.equal(update('move'), 'ready');
  assert.ok(!placement.matrix.equals(initial));
  assert.equal(update('place'), 'placed');
  placement.reset();
  state.hit = null;
  assert.equal(update(), 'search');
});

test('native anchors refine placement, survive origin resets and are deleted even if granted late', async () => {
  const { state, placement, update } = room();
  let deleted = 0;
  const anchor = {
    anchorSpace: {},
    delete() {
      deleted++;
    },
  } as unknown as XRAnchor;
  state.anchor = Promise.resolve(anchor);
  assert.equal(update('place'), 'placed');
  await state.anchor;
  placement.reset();
  assert.equal(update(), 'lost');
  state.tracked = new T.Matrix4().makeTranslation(0.19, -0.2, -0.66);
  assert.equal(update(), 'placed');
  assert.ok(placement.matrix.equals(state.tracked));
  assert.equal(update('move'), 'ready');
  assert.equal(deleted, 1);
  assert.equal(update('place'), 'placed');
  placement.clear();
  await state.anchor;
  assert.equal(deleted, 2);
  state.anchor = Promise.reject(new Error('No anchor support'));
  assert.equal(update('place'), 'placed');
  await Promise.resolve();
  state.hit = null;
  assert.equal(update(), 'placed');
});

test('aborting during XR startup cancels even a late hit-test source', async () => {
  const controller = new AbortController();
  let cancelled = 0;
  const session = Object.assign(new EventTarget(), {
    requestReferenceSpace: async () => ({}),
    requestHitTestSource: async () => {
      controller.abort();
      return {
        cancel() {
          cancelled++;
        },
      };
    },
  }) as unknown as XRSession;
  const gl = {
    xr: {
      enabled: false,
      setReferenceSpaceType() {},
      setSession: async () => {},
      getReferenceSpace: () => new EventTarget(),
    },
    setAnimationLoop() {},
  };
  await runSpace(
    gl as unknown as T.WebGLRenderer,
    session,
    {
      signal: controller.signal,
      command: () => undefined,
      failed: () => assert.fail('Unexpected error'),
      status: () => assert.fail('Cancelled session became active'),
    },
    () => assert.fail('Cancelled session rendered'),
  );
  assert.equal(cancelled, 1);
  assert.equal(gl.xr.enabled, false);
});
