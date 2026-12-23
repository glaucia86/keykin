import * as T from 'three';

export type SpacePhase = 'search' | 'ready' | 'placed' | 'lost';
export interface SpaceInput {
  status(phase: SpacePhase): void;
  command(): 'place' | 'move' | undefined;
  signal: AbortSignal;
  failed(): void;
}

// The soles and the keycap of the neutral rig are about 4.25 toy units apart.
export const METRES_PER_UNIT = 0.18 / 4.25;

// The pointer follows a viewer-space ray only until placement. Once placed,
// the character stays in the room even as the viewer walks around it.
export function createPlacement() {
  const matrix = new T.Matrix4();
  let placement: { offset: T.Matrix4; anchor?: XRAnchor } | undefined;
  const surface = new T.Matrix4(),
    eye = new T.Matrix4();
  const position = new T.Vector3(),
    up = new T.Vector3(),
    right = new T.Vector3(),
    front = new T.Vector3();

  function clear() {
    const anchor = placement?.anchor;
    placement = undefined;
    try {
      anchor?.delete();
    } catch {
      // Native session teardown can invalidate an anchor first.
    }
  }

  async function attach(hit: XRHitTestResult, current: NonNullable<typeof placement>) {
    // Anchors are optional. A provider may expose the API but decline this
    // surface, in which case the original local-space transform is still valid.
    try {
      const anchor = await hit.createAnchor?.();
      if (current === placement) current.anchor = anchor;
      else anchor?.delete();
    } catch {
      // Keep the fixed placement.
    }
  }

  function update(
    frame: XRFrame,
    reference: XRReferenceSpace,
    source: XRHitTestSource,
    command?: 'move' | 'place',
  ): SpacePhase {
    if (command === 'move') clear();
    const viewer = frame.getViewerPose(reference);
    if (!viewer || viewer.emulatedPosition) return 'lost';
    if (placement) {
      if (placement.anchor) {
        const pose = frame.getPose(placement.anchor.anchorSpace, reference);
        if (!pose || pose.emulatedPosition) return 'lost';
        matrix.fromArray(pose.transform.matrix).multiply(placement.offset);
      }
      return 'placed';
    }

    eye.fromArray(viewer.transform.matrix);
    for (const hit of frame.getHitTestResults(source)) {
      const pose = hit.getPose(reference);
      if (!pose || pose.emulatedPosition) continue;
      surface.fromArray(pose.transform.matrix);
      // Hit +Y is the surface normal. Avoid walls, ceilings and steep slopes.
      up.setFromMatrixColumn(surface, 1);
      if (up.y < Math.cos(Math.PI / 9)) continue;
      position.setFromMatrixPosition(surface);
      front.setFromMatrixPosition(eye).sub(position);
      right.crossVectors(up, front);
      // With the phone directly overhead, use the screen's horizontal axis.
      if (right.lengthSq() < 1e-5) right.setFromMatrixColumn(eye, 0).projectOnPlane(up);
      right.normalize();
      front.crossVectors(right, up);
      matrix.makeBasis(right, up, front).setPosition(position);
      if (command !== 'place') return 'ready';
      placement = { offset: surface.clone().invert().multiply(matrix) };
      void attach(hit, placement);
      return 'placed';
    }
    return 'search';
  }

  // A local reference-space reset invalidates a frozen matrix. Real anchors
  // obtain a fresh pose relative to the new origin on the next frame.
  function reset() {
    if (!placement?.anchor) clear();
  }
  return { matrix, update, clear, reset };
}

export async function runSpace(
  gl: T.WebGLRenderer,
  session: XRSession,
  controls: SpaceInput,
  draw: (time: number, phase: SpacePhase, matrix: T.Matrix4) => void,
): Promise<void> {
  if (controls.signal.aborted) return;
  const placement = createPlacement();
  let source: XRHitTestSource | undefined,
    reference: XRReferenceSpace | null = null;
  let stopped = false;
  let phase: SpacePhase = 'search';
  function stop() {
    if (stopped) return;
    stopped = true;
    controls.signal.removeEventListener('abort', stop);
    session.removeEventListener('end', stop);
    reference?.removeEventListener('reset', placement.reset);
    gl.setAnimationLoop(null);
    gl.xr.enabled = false;
    placement.clear();
    try {
      source?.cancel();
    } catch {
      // An ended session has already cancelled its hit tests.
    }
  }

  function tick(time: number, frame: XRFrame) {
    if (stopped || !frame || !source || !reference) return;
    try {
      const next = placement.update(frame, reference, source, controls.command());
      if (phase !== next) {
        phase = next;
        controls.status(phase);
      }
      if (!stopped) draw(time, next, placement.matrix);
    } catch {
      stop();
      controls.failed();
    }
  }

  try {
    gl.xr.enabled = true;
    gl.xr.setReferenceSpaceType('local');
    // Install before sessionstart so Three stops its desktop RAF on handoff.
    gl.setAnimationLoop(tick);
    const ready = gl.xr.setSession(session);
    session.addEventListener('end', stop, { once: true });
    controls.signal.addEventListener('abort', stop, { once: true });
    await ready;
    if (stopped) return;
    reference = gl.xr.getReferenceSpace();
    if (!reference) throw Error('Missing spatial reference');
    reference.addEventListener('reset', placement.reset);
    const viewer = await session.requestReferenceSpace('viewer');
    if (stopped) return;
    source = await session.requestHitTestSource?.({ space: viewer });
    if (stopped) return source?.cancel();
    if (!source) throw Error('Surface detection unavailable');
    controls.status('search');
  } catch (error) {
    if (stopped) return;
    stop();
    throw error;
  }
}

// A single ground-space drawing serves as the target and opens into a brief
// iridescent pool. A depth-only plane hides the parts still below the surface.
export function createGround() {
  const root = new T.Group();
  const mask = new T.Mesh(new T.PlaneGeometry(200, 200), new T.MeshBasicMaterial({ colorWrite: false }));
  mask.rotation.x = -Math.PI / 2;
  mask.renderOrder = -8;
  const uniforms = { entry: { value: 0 }, tint: { value: new T.Vector3() } };
  const glow = new T.Mesh(
    new T.PlaneGeometry(5.6, 5.6),
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `
      varying vec2 p;
      void main() {
        p = uv * 2. - 1.;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
      fragmentShader: `
      varying vec2 p;
      uniform float entry;
      uniform vec3 tint;
      void main() {
        float r = length(p);
        float aa = max(.003, fwidth(r));
        float angle = atan(p.y, p.x);
        float ring = abs(r - .81);
        if (entry < 0.) {
          float tick = 1. - smoothstep(.015, .015 + aa, min(abs(p.x), abs(p.y)));
          float line = min(ring - .018 - .06*tick, r - .04);
          float ink = 1. - smoothstep(-aa, aa, line);
          gl_FragColor = vec4(mix(vec3(.06,.07,.22), vec3(1.), ink),
                             .92 * (1. - smoothstep(.02, .02 + aa, line)));
          return;
        }
        vec3 foil = .69 + .31*cos(vec3(2., 4., 6.) + angle + entry*4.);
        float rim = exp(-56.*ring);
        float ripple = exp(-44.*abs(r - .95*smoothstep(.05,.92,entry)));
        float pool = 1.-smoothstep(.72,.84,r);
        vec3 enamel = mix(vec3(.06,.07,.24), tint, .32*r*r);
        vec3 color = enamel + foil * (.17 + .85*rim + .64*ripple);
        float alpha = min(1., .88*pool + .93*rim + .64*ripple);
        gl_FragColor = vec4(color, alpha * (1. - smoothstep(.74,1.18,entry)));
      }`,
    }),
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.002;
  root.add(mask, glow);
  function show(entry: number, color: T.Vector3) {
    root.visible = entry < 1.2;
    mask.visible = entry >= 0 && entry < 0.8;
    uniforms.entry.value = entry;
    uniforms.tint.value.copy(color);
  }
  return { root, show };
}
