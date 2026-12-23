import { focalLength, PoseFilter, verticalFov, type MarkerPose } from './arPose';
import type { Detection, Sample } from './arDetector';

// A test print may be recognized only by the explicitly configured HTTPS copy.
// The normal Pages build contains no test origin or runtime URL override.
function matchesCard(text: string, k: Kin, testOrigin?: string) {
  if (arMatch(text, k)) return true;
  return (
    !!testOrigin &&
    testOrigin.startsWith('https://') &&
    testOrigin === location.origin &&
    arMatch(text, k, testOrigin)
  );
}

// Once the QR is visible, search near its last centre. Leave room for rotation
// and lateral motion, keeping the 8 px thresholding blocks aligned. A miss
// or a camera rotation restores the full search on the very next sample.
function searchArea(width: number, height: number, pose?: MarkerPose) {
  if (pose) {
    const [u, v, z] = pose.position;
    const scale = focalLength(width, height) / -z;
    const cx = width / 2 + u * scale,
      cy = height / 2 - v * scale;
    const radius = Math.max(96, 1.15 * scale);
    const x = Math.max(0, Math.floor((cx - radius) / 8) * 8),
      y = Math.max(0, Math.floor((cy - radius) / 8) * 8);
    const w = Math.min(width, Math.ceil((cx + radius) / 8) * 8) - x,
      h = Math.min(height, Math.ceil((cy + radius) / 8) * 8) - y;
    if (w > 0 && h > 0) return { x, y, w, h };
  }
  return { x: 0, y: 0, w: width, h: height };
}

export function trackCard(video: HTMLVideoElement, k: Kin, signal: AbortSignal, failed: () => void) {
  const filter = new PoseFilter();
  const sample = document.createElement('canvas');
  const buffer = sample.getContext('2d', { willReadFrequently: true });
  if (!buffer) throw Error('Video sampling unavailable');
  const worker = new Worker('../static/arDetector.js');
  const testOrigin = document.querySelector<HTMLMetaElement>('meta[name=keykin-test-origin]')?.content;
  let timer = 0,
    frameWidth = 0,
    frameHeight = 0;
  let geometry = arGeometry(37);
  let region: MarkerPose | undefined;
  let last = performance.now(),
    started = last;

  // Cap the rate at 12 Hz. When decoding takes longer than a period, sample
  // the latest frame as soon as the worker is free, without queuing video.
  const schedule = () => {
    const delay = 1000 / 12 - (performance.now() - started);
    if (delay <= 0) capture();
    else timer = window.setTimeout(capture, delay);
  };

  worker.onmessage = ({ data }: MessageEvent<Detection | null>) => {
    if (signal.aborted) return;
    if (frameWidth !== video.videoWidth || frameHeight !== video.videoHeight) return schedule();
    const now = performance.now();
    // Allow two sampling intervals on slower devices, bounded even on stalls.
    const grace = Math.min(460, Math.max(230, 2 * (now - last)));
    last = now;
    if (!data || !matchesCard(data.text, k, testOrigin)) {
      region = undefined;
      filter.observe(null, now);
      return schedule();
    }
    if (geometry.modules !== data.modules) {
      geometry = arGeometry(data.modules);
      filter.reset();
    }
    region = data.pose;
    filter.observe(data.pose, now, grace);
    schedule();
  };
  worker.onerror = () => {
    if (!signal.aborted) failed();
  };

  const capture = () => {
    if (signal.aborted) return;
    started = performance.now();
    const w = video.videoWidth,
      h = video.videoHeight;
    if (!w || !h || video.readyState < 2) return schedule();
    if (w !== frameWidth || h !== frameHeight) {
      filter.reset();
      region = undefined;
      frameWidth = w;
      frameHeight = h;
      const factor = Math.min(1, 800 / Math.max(w, h));
      sample.width = Math.round(w * factor);
      sample.height = Math.round(h * factor);
    }
    const { width, height } = sample;
    try {
      buffer.drawImage(video, 0, 0, width, height);
      const area = searchArea(width, height, region);
      const frame = buffer.getImageData(area.x, area.y, area.w, area.h);
      buffer.clearRect(0, 0, width, height);
      const message: Sample = { frame, x: area.x, y: area.y, width, height };
      worker.postMessage(message, [frame.data.buffer]);
    } catch {
      failed();
    }
  };

  signal.addEventListener(
    'abort',
    () => {
      clearTimeout(timer);
      worker.terminate();
      sample.width = sample.height = 1;
    },
    { once: true },
  );
  schedule();

  return (now: number, reduced: boolean) => {
    if (video.videoWidth !== frameWidth || video.videoHeight !== frameHeight) return null;
    const pose = filter.sample(now, reduced);
    if (!pose) return null;
    // Apply the same centered object-fit crop to the video and the WebGL canvas.
    const resolution = Math.min(1, 1280 / Math.max(frameWidth, frameHeight));
    return {
      w: Math.round(frameWidth * resolution),
      h: Math.round(frameHeight * resolution),
      card: { ...pose, geometry, fov: verticalFov(sample.width, sample.height) },
      opacity: pose.opacity,
    };
  };
}
