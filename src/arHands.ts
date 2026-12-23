import type { HandEvent } from './arHandFilter';
import type { HandFrame } from './arHandWorker';
export type { HandEvent } from './arHandFilter';

// Opt-in only. Borrow the active camera without touching its permission or
// tracks. The next sample is scheduled only after the worker has replied.
export function watchHands(
  video: HTMLVideoElement,
  signal: AbortSignal,
  emit: (event: HandEvent) => void,
): void {
  if (signal.aborted) return;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  let worker: Worker;
  try {
    if (!ctx) throw Error('No hand capture surface');
    worker = new Worker('../static/arHandWorker.js');
  } catch {
    emit({ type: 'failed' });
    return;
  }
  let stopped = false,
    timer = 0,
    timeout = 0;
  let width = 0,
    height = 0,
    last = -Infinity;
  const finish = () => {
    if (stopped) return;
    stopped = true;
    clearTimeout(timer);
    clearTimeout(timeout);
    worker.terminate();
    canvas.width = canvas.height = 1;
    signal.removeEventListener('abort', finish);
  };
  const fail = () => {
    if (stopped) return;
    finish();
    emit({ type: 'failed' });
  };
  const capture = () => {
    if (stopped) return;
    const w = video.videoWidth,
      h = video.videoHeight;
    if (document.hidden) return finish();
    if (!w || !h || video.readyState < 2) {
      timer = window.setTimeout(capture, 100);
      return;
    }
    try {
      if (width !== w || height !== h) {
        width = w;
        height = h;
        const scale = Math.min(1, 512 / Math.max(w, h));
        canvas.width = Math.round(w * scale);
        canvas.height = Math.round(h * scale);
      }
      last = performance.now();
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const message: HandFrame = { frame, time: last };
      worker.postMessage(message, [frame.data.buffer]);
      timeout = window.setTimeout(fail, 6000);
    } catch {
      fail();
    }
  };
  signal.addEventListener('abort', finish, { once: true });
  worker.onerror = worker.onmessageerror = fail;
  timeout = window.setTimeout(fail, 45000);
  worker.onmessage = ({ data }: MessageEvent<HandEvent | null>) => {
    if (stopped) return;
    clearTimeout(timeout);
    if (data?.type === 'failed') return fail();
    if (data?.type === 'ready' || (data && width === video.videoWidth && height === video.videoHeight))
      emit(data);
    if (!stopped) timer = window.setTimeout(capture, Math.max(0, 1000 / 12 - (performance.now() - last)));
  };
}
