import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import * as T from 'three';
import { createPortal } from '../src/arPortal.js';
import { estimatePose, PoseFilter, verticalFov, type MarkerPose } from '../src/arPose.js';

const require = createRequire(import.meta.url);
const jsQR: typeof import('jsqr').default = require('jsqr');
const qr: {
  create(
    text: string,
    options: { version: number; errorCorrectionLevel: string },
  ): {
    modules: { size: number; data: Uint8Array };
  };
} = require('qrcode');
const payload = 'https://glaucia86.github.io/keykin/ar/#kin=ABRMSA';
const { modules } = qr.create(payload, { version: 5, errorCorrectionLevel: 'Q' });

const corners = [
  new T.Vector3(-0.5, 0.5, 0),
  new T.Vector3(0.5, 0.5, 0),
  new T.Vector3(0.5, -0.5, 0),
  new T.Vector3(-0.5, -0.5, 0),
];

function scene(
  w: number,
  h: number,
  x: number,
  y: number,
  z: number,
  pitch: number,
  yaw: number,
  roll: number,
) {
  const camera = new T.PerspectiveCamera(verticalFov(w, h), w / h, 0.01, 100);
  const marker = new T.Matrix4().makeRotationFromEuler(new T.Euler(pitch, yaw, roll)).setPosition(x, y, z);
  function pixels(point: T.Vector3, matrix: T.Matrix4, lens = camera) {
    const p = point.clone().applyMatrix4(matrix).project(lens);
    return new T.Vector2(((p.x + 1) * w) / 2, ((1 - p.y) * h) / 2);
  }
  const [topLeftCorner, topRightCorner, bottomRightCorner, bottomLeftCorner] = corners.map((p) =>
    pixels(p, marker),
  );
  const location = { topLeftCorner, topRightCorner, bottomRightCorner, bottomLeftCorner };
  function measure(pose: MarkerPose | T.Matrix4, lens = camera) {
    const recovered =
      'elements' in pose
        ? pose
        : new T.Matrix4()
            .makeRotationFromQuaternion(new T.Quaternion(...pose.quaternion))
            .setPosition(...pose.position);
    function error(p: T.Vector3) {
      return pixels(p, marker).distanceTo(pixels(p, recovered, lens));
    }
    // A point above the plane exposes inversions invisible in a 2D overlay.
    const hover = error(new T.Vector3(0, 0, 0.6));
    const rms = Math.sqrt(corners.reduce((sum, p) => sum + error(p) ** 2, 0) / 4);
    return { rms, hover };
  }
  function render() {
    // Cast each pixel through the independent Three.js camera and sample the
    // real version-5 matrix on the tilted plane. No jsQR corner mocks.
    const inverse = marker.clone().invert();
    const plane = new T.Plane(new T.Vector3(0, 0, 1), 0).applyMatrix4(marker);
    const frame = new Uint8ClampedArray(w * h * 4).fill(255);
    const ray = new T.Ray();
    const hit = new T.Vector3();
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        ray.direction
          .set((2 * (px + 0.5)) / w - 1, 1 - (2 * (py + 0.5)) / h, 0)
          .unproject(camera)
          .normalize();
        if (!ray.intersectPlane(plane, hit)) continue;
        hit.applyMatrix4(inverse);
        if (Math.abs(hit.x) >= 0.5 || Math.abs(hit.y) >= 0.5) continue;
        const row = Math.floor((0.5 - hit.y) * modules.size),
          col = Math.floor((hit.x + 0.5) * modules.size);
        const i = 4 * (py * w + px);
        if (modules.data[row * modules.size + col]) frame.fill(0, i, i + 3);
      }
    }
    return frame;
  }
  return { location, measure, render };
}

test('pose preserves the four corners and +Z emergence in portrait and landscape', () => {
  for (const [w, h] of [
    [1280, 720],
    [720, 1280],
  ]) {
    for (const roll of [0, 0.45, Math.PI / 2, Math.PI, -2.3]) {
      for (const depth of [4, 5, 8]) {
        const { location, measure } = scene(w, h, -0.35, 0.42, -depth, 0.24, -0.57, roll);
        const pose = estimatePose(location, w, h);
        assert.ok(pose);
        assert.ok(pose.error < 1e-7);
        assert.ok(measure(pose).rms < 1e-7 && measure(pose).hover < 1e-7);
      }
    }
  }
});

test('the production portal stays registered as the toy crosses the tilted paper', () => {
  const w = 480,
    h = 640;
  const { location, measure } = scene(w, h, 0.24, -0.2, -3.2, 0.41, -0.32, 0.25);
  const pose = estimatePose(location, w, h);
  assert.ok(pose);
  const camera = new T.PerspectiveCamera(35, w / h);
  const portal = createPortal();
  const geometry = { symbol: 444, size: 540, cy: 748 };
  const depths = [0, 0.5, 1].map((lift) => {
    const view = { ...pose, geometry, fov: verticalFov(w, h), lift, knockAge: 0 };
    portal.apply(view, camera, 0, new T.Vector3());
    camera.updateMatrixWorld();
    portal.root.updateMatrixWorld();
    const result = measure(portal.root.matrixWorld, camera);
    assert.ok(result.rms < 1e-7 && result.hover < 1e-7);
    return portal.root.worldToLocal(new T.Vector3(0, portal.root.position.y, 0)).z;
  });
  assert.ok(depths[0] < 0 && depths[2] > 0);
  assert.ok(depths[0] < depths[1] && depths[1] < depths[2]);
});

test('jsQR → rigid marker follows the known projected card, including foreshortening', (t) => {
  for (const [w, h, x, y, z, pitch, yaw, roll] of [
    [800, 600, 0, 0, -3, 0, 0, 0],
    [800, 600, 0.46, -0.17, -2.5, 0.13, -0.48, 0.21],
    [600, 800, -0.43, 0.21, -3.7, -0.32, 0.24, -0.37],
    [600, 800, 0.07, -0.39, -2.9, 0.54, 0.13, 1.25],
  ]) {
    const { render, measure } = scene(w, h, x, y, z, pitch, yaw, roll);
    const decoded = jsQR(render(), w, h, { inversionAttempts: 'dontInvert' });
    assert.equal(decoded?.data, payload);
    const pose = estimatePose(decoded.location, w, h);
    assert.ok(pose);
    const { rms, hover } = measure(pose);
    t.diagnostic(`${w}×${h} z=${z} | corner RMS ${rms.toFixed(3)} px | hover error ${hover.toFixed(3)} px`);
    assert.ok(rms < 2 && hover < 4);
  }
});

test('rejects degenerate, mirrored, non-finite and inconsistent detections', () => {
  const { location } = scene(800, 600, 0, 0, -4, 0, 0, 0);
  const { topRightCorner, bottomLeftCorner } = location;
  const solve = (c: Parameters<typeof estimatePose>[0]) => estimatePose(c, 800, 600);
  assert.equal(solve({ ...location, topLeftCorner: topRightCorner }), null);
  assert.equal(
    solve({ ...location, topRightCorner: bottomLeftCorner, bottomLeftCorner: topRightCorner }),
    null,
  );
  assert.equal(solve({ ...location, bottomRightCorner: { x: NaN, y: 3 } }), null);
  assert.equal(solve({ ...location, bottomRightCorner: { x: 675, y: 351 } }), null);
});

test('requires confirmation, rejects jumps, smooths motion, fades and reacquires', () => {
  const filter = new PoseFilter();
  const first: MarkerPose = { position: [0, 0, -3], quaternion: [0, 0, 0, 1], error: 0 };
  const moved: MarkerPose = {
    ...first,
    position: [0.4, 0, -3],
    quaternion: [0, -Math.sin(0.2), 0, -Math.cos(0.2)],
  };
  const jump: MarkerPose = { ...first, position: [-1.2, 0, -6] };
  filter.observe(jump, 0);
  filter.observe(first, 83);
  assert.equal(filter.sample(83), null);
  filter.observe(first, 166);
  assert.equal(filter.sample(166)?.opacity, 1);
  filter.observe(jump, 249);
  filter.observe({ ...first, quaternion: [0, 1, 0, 0] }, 332);
  assert.deepEqual(filter.sample(332)?.position, first.position);
  filter.observe(moved, 360);
  const mid = filter.sample(393)!;
  assert.ok(mid.position[0] > 0 && mid.position[0] < moved.position[0]);
  assert.ok(Math.abs(mid.quaternion[1]) > 0 && Math.abs(mid.quaternion[1]) < Math.sin(0.2));
  assert.ok(Math.abs(Math.hypot(...mid.quaternion) - 1) < 1e-8);
  assert.deepEqual(filter.sample(393, true)?.position, moved.position);
  filter.observe(null, 443);
  assert.equal(filter.sample(534)?.opacity, 1);
  assert.ok(filter.sample(534)!.position[0] > 0.39);
  assert.equal(filter.sample(705)?.opacity, 0.5);
  assert.equal(filter.sample(705, true), null);
  assert.equal(filter.sample(821), null);
  filter.observe(jump, 850);
  assert.equal(filter.sample(850), null);
  filter.observe(jump, 933);
  assert.deepEqual(filter.sample(933)?.position, jump.position);
  filter.reset();
  assert.equal(filter.sample(934), null);
});

test('a slow detector can lock and fade without reviving an old pose', () => {
  const filter = new PoseFilter();
  const pose: MarkerPose = { position: [0, 0, -3], quaternion: [0, 0, 0, 1], error: 0 };
  filter.observe(pose, 0);
  filter.observe(pose, 305, 460);
  assert.equal(filter.sample(660)?.opacity, 1);
  filter.observe(null, 664);
  assert.equal(filter.sample(800, true), null);
  assert.equal(filter.sample(1010), null);
  filter.observe(pose, 1020);
  assert.equal(filter.sample(1020), null);
});
