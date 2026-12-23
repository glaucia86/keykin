import type { Page } from '@playwright/test';

// Playwright's Pixel profile has no ARCore. Simulate the XR device boundary,
// keeping the actual Three.js XR manager, WebGL renderer and Kin rig in use.
export async function installXR(page: Page, available = true) {
  await page.addInitScript((supported) => {
    Object.defineProperty(navigator, 'xr', {
      value: { isSessionSupported: async (mode: string) => supported && mode === 'immersive-ar' },
    });
    Object.defineProperty(window, 'XRWebGLBinding', { value: undefined });
    Object.defineProperty(WebGL2RenderingContext.prototype, 'makeXRCompatible', { value: async () => {} });
    // The compositor normally consumes these pixels before JavaScript can read them.
    HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
      apply(get, canvas, args) {
        if (args[0] === 'webgl2') args[1] = { ...args[1], preserveDrawingBuffer: true };
        return Reflect.apply(get, canvas, args);
      },
    });
  }, available);
}

type Frame = {
  hit?: number | null;
  camera?: number;
  z?: number;
  viewer?: boolean;
  frames?: number;
  dt?: number;
};

export function simulatedSpace(page: Pick<Page, 'evaluateHandle'>, width = 240, height = 360) {
  return page.evaluateHandle(
    ({ width, height }) => {
      let surface: HTMLCanvasElement,
        next = 0,
        time = performance.now();
      const callbacks = new Map<number, (time: number, frame: unknown) => void>();
      const metrics = { starts: 0, stops: 0, cancelled: 0, source: 0, overlay: '', features: [] as string[] };
      const session = Object.assign(new EventTarget(), {
        visibilityState: 'visible',
        domOverlayState: { type: 'screen' } as { type: string } | null,
        environmentBlendMode: 'alpha-blend',
        requestReferenceSpace: async (type: string) => Object.assign(new EventTarget(), { type }),
        requestHitTestSource: async ({ space }: { space: { type: string } }) => {
          if (space.type !== 'viewer') throw Error('Hit test must follow the viewer');
          metrics.source++;
          return { cancel: () => metrics.cancelled++ };
        },
        requestAnimationFrame(callback: (time: number, frame: unknown) => void) {
          callbacks.set(++next, callback);
          return next;
        },
        cancelAnimationFrame(id: number) {
          callbacks.delete(id);
        },
        updateRenderState() {},
        async end() {
          metrics.stops++;
          session.dispatchEvent(new Event('end'));
        },
      });
      Object.defineProperty(window, 'XRWebGLLayer', {
        configurable: true,
        value: class {
          framebufferWidth = width;
          framebufferHeight = height;
          framebuffer = null;
          constructor(_session: unknown, gl: WebGL2RenderingContext) {
            surface = gl.canvas as HTMLCanvasElement;
          }
          getViewport() {
            return { x: 0, y: 0, width, height };
          }
        },
      });
      const device = {
        metrics,
        pending: () => callbacks.size,
        respond: 'accept' as 'accept' | 'delay' | 'deny' | 'no-overlay',
        grant: (): void => {
          throw Error('No pending session');
        },
        finish: () => session.dispatchEvent(new Event('end')),
        image: () => surface.toDataURL(),
        step({ hit = null, camera = 0, z = -0.5, viewer = true, frames = 1, dt = 50 }: Frame = {}) {
          const transform = (x: number, y: number, z: number) => ({
            matrix: new DOMMatrix().translate(x, y, z).toFloat32Array(),
            position: new DOMPoint(x, y, z),
          });
          const eye = transform(camera, 0, 0);
          const view = {
            transform: eye,
            // Monocular perspective, near 1 cm and far 10 m.
            // prettier-ignore
            projectionMatrix: new Float32Array([
              1.8 * height / width, 0, 0, 0,
              0, 1.8, 0, 0,
              0, 0, -1.002, -1,
              0, 0, -0.02002, 0,
            ]),
          };
          const frame = {
            session,
            getViewerPose: () => (viewer ? { transform: eye, views: [view] } : null),
            getHitTestResults: () =>
              hit == null ? [] : [{ getPose: () => ({ transform: transform(hit, -0.095, z) }) }],
          };
          for (let i = 0; i < frames; i++) {
            const pending = [...callbacks.values()];
            callbacks.clear();
            if (pending.length !== 1) throw Error('Expected exactly one XR render loop');
            time += dt;
            pending[0](time, frame);
          }
        },
      };
      Object.assign(navigator.xr!, {
        requestSession: async (mode: string, options: XRSessionInit) => {
          if (mode !== 'immersive-ar') throw Error('Expected immersive AR');
          metrics.starts++;
          metrics.features = options.requiredFeatures ?? [];
          metrics.overlay = options.domOverlay?.root.id ?? '';
          if (device.respond === 'deny') throw new DOMException('Denied', 'NotAllowedError');
          if (device.respond === 'no-overlay') session.domOverlayState = null;
          if (device.respond === 'delay') await new Promise<void>((resolve) => (device.grant = resolve));
          return session;
        },
      });
      return device;
    },
    { width, height },
  );
}
