import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { buildSync } from 'esbuild';
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// Exercise real Three.js meshes and materials. Only the display is simulated.
test('live and paired models own distinct resources and release them on retirement', () => {
  const live = new Set<object>();
  const seen = new Set<object>();
  function track(resource: T.Material | T.BufferGeometry | T.Texture) {
    live.add(resource);
    if (seen.has(resource)) return;
    seen.add(resource);
    resource.addEventListener('dispose', () => assert.ok(live.delete(resource), 'double disposal'));
  }
  let disposed = false;
  class Renderer {
    domElement: EventTarget;
    constructor({ canvas }: { canvas: EventTarget }) {
      this.domElement = canvas;
    }
    setClearColor() {}
    setPixelRatio() {}
    setSize() {}
    renderLists = { dispose() {} };
    dispose() {
      disposed = true;
    }
    render(scene: T.Scene, camera: T.Camera) {
      scene.updateMatrixWorld();
      camera.updateMatrixWorld();
      if (scene.overrideMaterial) track(scene.overrideMaterial);
      scene.traverse((mesh) => {
        if (!(mesh instanceof T.Mesh)) return;
        track(mesh.geometry);
        track(mesh.material);
        if (mesh.material instanceof T.MeshBasicMaterial && mesh.material.map) track(mesh.material.map);
      });
    }
  }
  const canvas = () =>
    Object.assign(new EventTarget(), {
      getContext: () => ({
        createRadialGradient: () => ({ addColorStop() {} }),
        fillRect() {},
        fillText() {},
        drawImage() {},
      }),
    });
  type BodyPoint = { part: string; x: number; y: number };
  const window = new EventTarget() as EventTarget & {
    kinView(
      spec: Kin,
      options: {
        live?: boolean;
        exploded?: number;
        inspect?: EventTarget;
        dome?: number;
        launch?: boolean;
        age?: number;
        mode?: number;
        t?: number;
        bpm?: number;
        anatomy?: (points: BodyPoint[]) => void;
      },
    ): EventTarget;
    trimKinCache(keep: Kin): void;
    releaseKinInspection(): void;
  };
  const engine = buildSync({
    entryPoints: ['.build/kin.js'],
    bundle: true,
    format: 'cjs',
    external: ['three'],
    write: false,
  });
  runInNewContext(engine.outputFiles[0].text, {
    AbortController,
    Event,
    window,
    document: { createElement: canvas },
    require: (id: string) => {
      if (id === 'three') return { ...T, WebGLRenderer: Renderer };
      assert.equal(id, 'three/examples/jsm/geometries/RoundedBoxGeometry.js');
      return { RoundedBoxGeometry };
    },
  });
  const first: Kin = {
    name: 'Piko',
    nameId: 0,
    tone: 0,
    form: 1,
    eye: 1,
    ears: 1,
    led: 1,
    coat: 0,
    key: 0,
    meter: 0,
    mix: [0.34, 0.33, 0.33],
    pace: 0,
    tempo: 1,
  };
  const second = { ...first, tone: 4 };
  const surface = window.kinView(first, { live: true, dome: 1 });
  // Compare projected wrists, feet and facial points on either side of
  // the exact live cut. The rigid turn ends at 2π without rewinding.
  function projected(mode: number, age: number, launch: boolean) {
    let points: BodyPoint[] = [];
    window.kinView(first, {
      live: true,
      launch,
      t: 4.27,
      mode,
      age,
      bpm: 93,
      anatomy(value) {
        points = value;
      },
    });
    return points;
  }
  for (const launch of [false, true]) {
    const idle = projected(0, 20, launch);
    assert.equal(idle.length, 10);
    assert.ok(idle.every((p) => Number.isFinite(p.x + p.y)));
    for (const mode of [2, 3]) {
      for (const age of [0, (mode === 2 ? 1.62 : 3) - 0.00001]) {
        const sample = projected(mode, age, launch);
        for (const [i, pt] of sample.entries()) {
          const displacement = Math.hypot(pt.x - idle[i].x, pt.y - idle[i].y);
          assert.ok(
            displacement < 0.0005,
            pt.part + ' mode ' + mode + ' at ' + age + ' moved ' + displacement,
          );
        }
      }
    }
  }
  const baseline = live.size;
  assert.ok(baseline > 0);
  for (const spec of [second, first, second, first]) {
    window.kinView(spec, { live: true, exploded: 1, inspect: canvas() });
    assert.equal(live.size, baseline + 2);
    window.releaseKinInspection();
    assert.equal(live.size, baseline);
  }
  window.kinView(second, {});
  const paired = seen.size;
  assert.ok(live.size > baseline);
  for (const spec of [first, second, first, second]) window.kinView(spec, {});
  assert.equal(seen.size, paired);
  window.trimKinCache(first);
  assert.equal(live.size, baseline);
  window.dispatchEvent(Object.assign(new Event('pagehide'), { persisted: true }));
  assert.equal(disposed, false);
  surface.dispatchEvent(new Event('webglcontextlost'));
  window.kinView(second, {});
  assert.equal(live.size, 0);
  surface.dispatchEvent(new Event('webglcontextrestored'));
  assert.equal(window.kinView(first, { live: true }), surface);
  assert.equal(live.size, baseline);
  window.dispatchEvent(new Event('pagehide'));
  assert.equal(live.size, 0);
  assert.equal(disposed, true);
});

test('the stage wakes on interaction, pauses offscreen and resumes with zero elapsed time', () => {
  const elements = new Map<string, EventTarget>();
  function $(id: string) {
    const element = elements.get(id) ?? new EventTarget();
    elements.set(id, element);
    return element;
  }
  let notify: (entries: { target: EventTarget; isIntersecting: boolean }[]) => void;
  let refresh: () => void = () => assert.fail('Missing dialog observer');
  let home = true,
    elapsed = -1;
  let modal: EventTarget | null = null;
  let frame: FrameRequestCallback | undefined;
  const window = Object.assign(new EventTarget(), { trimKinCache() {} });
  const document = Object.assign(new EventTarget(), {
    hidden: false,
    querySelector: () => modal,
    querySelectorAll: () => [],
  });
  class Observer {
    observe() {}
    disconnect() {}
  }
  const context = {
    window,
    document,
    $,
    performance,
    Event,
    min: Math.min,
    max: Math.max,
    landing: () => home,
    bg: { canvas: $('figure3d') },
    pageLife: new AbortController(),
    inView: true,
    reduceMotion: { matches: true },
    isRoaming: () => false,
    resetTrip() {},
    noGpu: false,
    rendering: false,
    scanning: false,
    changed: false,
    lastDraw: 0,
    domeTime: 0,
    IntersectionObserver: class extends Observer {
      constructor(cb: typeof notify) {
        super();
        notify = cb;
      }
    },
    ResizeObserver: Observer,
    MutationObserver: class extends Observer {
      constructor(cb: typeof refresh) {
        super();
        refresh = cb;
      }
    },
    requestAnimationFrame(cb: FrameRequestCallback) {
      assert.equal(frame, undefined, 'duplicate frame');
      frame = cb;
      return 1;
    },
    cancelAnimationFrame() {
      frame = undefined;
    },
  };
  const play = readFileSync('.build/play.js', 'utf8');
  runInNewContext(play + '\nsetupStageLoop();', context);
  Object.assign(context, { kin: () => ({}), animate: (_now: number, delta: number) => (elapsed = delta) });
  function visible(id: string, isIntersecting: boolean) {
    notify([{ target: $(id), isIntersecting }]);
  }
  function tick(now: number) {
    const callback = frame;
    frame = undefined;
    assert.ok(callback);
    callback(now);
  }
  visible('figure3d', true);
  assert.equal(frame, undefined);
  $('stage').dispatchEvent(new Event('pointermove'));
  $('castKeys').dispatchEvent(new Event('focusin'));
  tick(10);
  tick(30);
  assert.equal(elapsed, 20);
  visible('figure3d', false);
  assert.equal(frame, undefined);
  modal = $('setup');
  context.scanning = true;
  visible('scanToy', true);
  tick(2000);
  assert.equal(elapsed, 0);
  context.scanning = false;
  visible('scanToy', false);
  visible('figure3d', true);
  assert.equal(frame, undefined);
  modal = null;
  home = false;
  refresh();
  tick(3000);
  document.hidden = true;
  document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(frame, undefined);
  document.hidden = false;
  document.dispatchEvent(new Event('visibilitychange'));
  tick(60000);
  assert.equal(elapsed, 0);
  window.dispatchEvent(new Event('pagehide'));
  assert.equal(frame, undefined);
  window.dispatchEvent(new Event('pageshow'));
  tick(90000);
  assert.equal(elapsed, 0);
  context.pageLife.abort();
  assert.equal(frame, undefined);
});
