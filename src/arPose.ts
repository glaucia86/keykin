// The QR's inner square is one unit wide. The camera looks down -Z, with +Y up.
// Keep the projection and the detector in the same uncropped video coordinates.
type Point = { x: number; y: number };
type Corners = Record<'topLeftCorner' | 'topRightCorner' | 'bottomRightCorner' | 'bottomLeftCorner', Point>;
type Vec = [number, number, number];
type Rotation = [number, number, number, number];

export interface MarkerPose {
  position: Vec;
  quaternion: Rotation;
  error: number; // RMS reprojection error in detector pixels
}

// getUserMedia doesn't give us lens intrinsics. Assume a centred rectilinear
// camera with ~58° across its long edge, including after an orientation change.
export const focalLength = (w: number, h: number) => 0.9 * Math.max(w, h);
export const verticalFov = (w: number, h: number) => (360 / Math.PI) * Math.atan(h / (2 * focalLength(w, h)));

const scale = (v: Vec, s: number): Vec => [s * v[0], s * v[1], s * v[2]];
const add = (a: Vec, b: Vec, s = 1): Vec => [a[0] + s * b[0], a[1] + s * b[1], a[2] + s * b[2]];
const unit = (v: Vec) => scale(v, 1 / Math.hypot(...v));
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

function rotation(x: Vec, y: Vec, z: Vec): Rotation {
  // Convert the orthonormal columns to an xyzw quaternion, choosing a stable
  // denominator even when the user turns the card upside down.
  const m = [x, y, z];
  const trace = x[0] + y[1] + z[2];
  if (trace > 0) {
    const s = 2 * Math.sqrt(1 + trace);
    return [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4];
  }
  const i = x[0] > y[1] && x[0] > z[2] ? 0 : y[1] > z[2] ? 1 : 2;
  const j = (i + 1) % 3,
    k = (i + 2) % 3;
  const s = 2 * Math.sqrt(1 + 2 * m[i][i] - trace);
  const q: Rotation = [0, 0, 0, (m[j][k] - m[k][j]) / s];
  q[i] = s / 4;
  q[j] = (m[i][j] + m[j][i]) / s;
  q[k] = (m[i][k] + m[k][i]) / s;
  return q;
}

// One damped Gauss-Newton step for the six rigid motion parameters. The
// augmented rows are [projection derivative | observed - projected]. A small
// diagonal term keeps JᵀJ positive definite for distant, front-facing cards.
function refine(rows: number[][]) {
  const a = Array.from({ length: 6 }, (_, i) =>
    Array.from({ length: 7 }, (_, j) => rows.reduce((sum, r) => sum + r[i] * r[j], i === j ? 1e-7 : 0)),
  );
  for (let i = 0; i < 6; i++) {
    const pivot = a[i][i];
    for (let j = i; j <= 6; j++) a[i][j] /= pivot;
    for (let k = 0; k < 6; k++) {
      if (k === i) continue;
      const factor = a[k][i];
      for (let j = i; j <= 6; j++) a[k][j] -= factor * a[i][j];
    }
  }
  return a.map((row) => row[6]);
}

export function estimatePose(
  c: Corners,
  width: number,
  height: number,
  focal = focalLength(width, height),
): MarkerPose | null {
  const corners = [c.topLeftCorner, c.topRightCorner, c.bottomRightCorner, c.bottomLeftCorner];
  const rays = corners.map<Vec>(({ x, y }) => [(x - width / 2) / focal, (height / 2 - y) / focal, -1]);
  const edges = rays.map((p, i) => add(rays[(i + 1) % 4], p, -1));
  // Require a clockwise, convex, non-degenerate symbol. Reject mirrored reads.
  if (!edges.every((v, i) => cross(v, edges[(i + 1) % 4])[2] < 0 && Math.hypot(...v) * focal > 12))
    return null;

  // Decompose the planar homography. Both diagonals share the 3D midpoint.
  // Their 2D intersection therefore gives relative depths for all four rays.
  const ac = add(rays[2], rays[0], -1),
    bd = add(rays[3], rays[1], -1);
  const det = cross(ac, bd)[2];
  const s = cross(edges[0], bd)[2] / det,
    t = cross(edges[0], ac)[2] / det;
  const a = scale(rays[0], 2 * (1 - s)),
    b = scale(rays[1], 2 * (1 - t)),
    d = scale(rays[3], 2 * t);
  let x = add(b, a, -1),
    y = add(a, d, -1);
  let position = scale(add(b, d), 1 / (Math.hypot(...x) + Math.hypot(...y)));
  const span = edges.reduce((sum, v) => sum + (Math.hypot(...v) * focal) / 4, 0);

  // Enforce a rigid square and minimize the actual pixel error. In particular,
  // small sub-pixel errors in jsQR's alignment corner can bias a raw homography.
  let best: MarkerPose | null = null;
  for (let step = 0; step < 7; step++) {
    const z = unit(cross(x, y));
    x = unit(add(x, cross(y, z)));
    y = cross(z, x);
    if (!(position[2] < -0.5 && z[2] > 0)) break;
    const rows: number[][] = [];
    let sum = 0;
    for (let i = 0; i < 4; i++) {
      const [rx, ry, rz] = add(scale(x, i === 0 || i === 3 ? -0.5 : 0.5), y, i < 2 ? 0.5 : -0.5);
      const depth = -position[2] - rz;
      if (!(depth > 0.05)) return null;
      const u = (position[0] + rx) / depth,
        v = (position[1] + ry) / depth;
      const du = rays[i][0] - u,
        dv = rays[i][1] - v;
      sum += du * du + dv * dv;
      // dR = omega × (R * corner). Divide the first six terms by depth.
      rows.push([1, 0, u, u * ry, rz - u * rx, -ry, du * depth].map((n) => n / depth));
      rows.push([0, 1, v, v * ry - rz, -v * rx, rx, dv * depth].map((n) => n / depth));
    }
    const error = Math.sqrt(sum / 4) * focal;
    if (!Number.isFinite(error) || (best && best.error - error < 1e-5)) break;
    best = { position, quaternion: rotation(x, y, z), error };
    if (error < 1e-5) break;
    const [tx, ty, tz, wx, wy, wz] = refine(rows);
    const omega: Vec = [wx, wy, wz];
    position = add(position, [tx, ty, tz]);
    x = add(x, cross(omega, x));
    y = add(y, cross(omega, y));
  }
  return best && best.error < span * 0.035 ? best : null;
}

const dot = (a: Rotation, b: Rotation) => a.reduce((sum, q, i) => sum + q * b[i], 0);
const distance = (a: MarkerPose, b: MarkerPose) => Math.hypot(...add(a.position, b.position, -1));

function consistent(a: MarkerPose, b: MarkerPose) {
  const depthRatio = a.position[2] / b.position[2];
  return (
    depthRatio > 0.7 &&
    depthRatio < 1 / 0.7 &&
    distance(a, b) < 1.2 &&
    Math.abs(dot(a.quaternion, b.quaternion)) > Math.cos(Math.PI / 8)
  );
}

const defaultGrace = 230; // milliseconds: two missed detections at 10-15 Hz

export class PoseFilter {
  private grace = defaultGrace;
  private pending?: MarkerPose;
  private target?: MarkerPose;
  private from?: MarkerPose;
  private seen = -Infinity;
  private pendingAt = -Infinity;

  reset() {
    this.grace = defaultGrace;
    this.pending = this.target = this.from = undefined;
    this.seen = this.pendingAt = -Infinity;
  }

  observe(pose: MarkerPose | null, nowMs: number, grace = defaultGrace) {
    if (!pose) {
      this.pending = undefined;
      return;
    }
    this.grace = Math.max(grace, 0.8 * this.grace);
    if (this.target && nowMs - this.seen <= this.grace && consistent(this.target, pose)) {
      this.from = this.sample(nowMs) ?? undefined;
    } else if (this.pending && nowMs - this.pendingAt <= this.grace && consistent(this.pending, pose)) {
      this.from = undefined;
    } else {
      this.pending = pose;
      this.pendingAt = nowMs;
      return;
    }
    this.pending = undefined;
    this.target = pose;
    this.seen = nowMs;
  }

  sample(nowMs: number, reduced = false) {
    const age = Math.max(0, nowMs - this.seen);
    const opacity = age <= this.grace ? 1 : reduced ? 0 : 1 - (age - this.grace) / defaultGrace;
    const a = this.from,
      b = this.target;
    if (!b || opacity <= 0) return null;
    if (!a || reduced) return { ...b, opacity };

    // Damp tiny jitters more than real motion. Normalize the quaternion blend
    // on the shorter arc: q and -q describe the exact same rotation.
    const position = add(
      b.position,
      add(a.position, b.position, -1),
      Math.exp(-age / (distance(a, b) > 0.05 ? 24 : 66)),
    );
    const cos = dot(a.quaternion, b.quaternion);
    const weight = Math.exp(-age / (Math.abs(cos) < 0.997 ? 30 : 92));
    const quaternion = b.quaternion.map(
      (n, i) => (1 - weight) * n + weight * Math.sign(cos) * a.quaternion[i],
    ) as Rotation;
    const length = Math.hypot(...quaternion);
    return { ...b, position, quaternion: quaternion.map((n) => n / length) as Rotation, opacity };
  }
}
