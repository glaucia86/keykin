// Classic external worker. The viewer never imports the recognizer or relaxes
// its CSP for WebAssembly. Only filtered gestures cross back to the viewer.
import { HandFilter, type HandEvent, type Reading } from './arHandFilter';

export type HandFrame = { frame: ImageData; time: number };

// esbuild inlines this pinned CommonJS package. Its full declarations pull in
// legacy WebGPU globals that conflict with TypeScript's DOM definitions. Type
// only the CPU video API this worker calls, without weakening either project.
declare function require(name: '@mediapipe/tasks-vision'): {
  GestureRecognizer: {
    createFromOptions(
      files: { wasmLoaderPath: string; wasmBinaryPath: string },
      options: {
        canvas: OffscreenCanvas;
        baseOptions: { modelAssetPath: string; delegate: 'CPU' };
        runningMode: 'VIDEO';
        numHands: 1;
        minHandDetectionConfidence: number;
        minHandPresenceConfidence: number;
        minTrackingConfidence: number;
      },
    ): Promise<{ recognizeForVideo(frame: ImageData, time: number): Reading }>;
  };
};

const base = new URL('gestures/', self.location.href);
const model = new URL('gesture_recognizer.task', base).href;
const binary = new URL('vision_wasm_internal.wasm', base).href;
const loader = new URL('vision_wasm_internal.js', base).href;

// A URL worker does not inherit the page's connect-src. MediaPipe 1.5.0
// periodically POSTs SDK metrics. Restrict its network access before loading
// it, then disable even local downloads before accepting the first video frame.
function localRuntime() {
  let loading = true;
  const get = self.fetch.bind(self);
  const worker = self as unknown as { importScripts(url: string): void };
  const load = worker.importScripts.bind(worker);
  worker.importScripts = (url) => {
    if (!loading || url !== loader) throw Error('Unexpected hand runtime');
    load(loader);
  };
  self.fetch = async (input, init) => {
    if (!loading || (input !== model && input !== binary) || (init?.method ?? 'GET') !== 'GET')
      throw Error('Hand recognition is local only');
    return get(input, { mode: 'same-origin', redirect: 'error', referrerPolicy: 'no-referrer' });
  };
  for (const api of ['XMLHttpRequest', 'WebSocket', 'EventSource', 'WebTransport'])
    Object.defineProperty(self, api, { value: undefined });
  return () => {
    loading = false;
  };
}

function report(event: HandEvent | null) {
  self.postMessage(event);
}

async function initialize() {
  const seal = localRuntime();
  // Even with the CPU delegate, MediaPipe uploads input textures via WebGL.
  // Check support before downloading the model and reuse the same context.
  const canvas = new OffscreenCanvas(1, 1);
  if (!canvas.getContext('webgl2')) throw Error('Hand tracking requires WebGL2 in a worker');
  const { GestureRecognizer } = require('@mediapipe/tasks-vision');
  const task = await GestureRecognizer.createFromOptions(
    { wasmLoaderPath: loader, wasmBinaryPath: binary },
    {
      canvas,
      baseOptions: { modelAssetPath: model, delegate: 'CPU' },
      runningMode: 'VIDEO',
      numHands: 1,
      minHandDetectionConfidence: 0.65,
      minHandPresenceConfidence: 0.65,
      minTrackingConfidence: 0.6,
    },
  );
  seal();
  const filter = new HandFilter();
  self.onmessage = ({ data: { frame, time } }: MessageEvent<HandFrame>) => {
    try {
      const result = task.recognizeForVideo(frame, time);
      report(filter.observe(result, time, frame.width, frame.height));
    } catch {
      report({ type: 'failed' });
    } finally {
      frame.data.fill(0);
    }
  };
  report({ type: 'ready' });
}
void initialize().catch(() => report({ type: 'failed' }));
