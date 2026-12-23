// Dedicated worker. Only the QR payload and geometry ever leave this thread.
// Transfer one raw frame at a time. Never return, retain or encode video pixels.
import jsQR from 'jsqr';
import { estimatePose, type MarkerPose } from './arPose';

export type Detection = { text: string; modules: number; pose: MarkerPose };
export type Sample = { frame: ImageData; x: number; y: number; width: number; height: number };
self.onmessage = ({ data: { frame, x, y, width, height } }: MessageEvent<Sample>) => {
  const qr = jsQR(frame.data, frame.width, frame.height, { inversionAttempts: 'dontInvert' });
  // Restore full frame coordinates before applying the lens projection.
  if (qr) {
    const { topLeftCorner, topRightCorner, bottomRightCorner, bottomLeftCorner } = qr.location;
    for (const p of [topLeftCorner, topRightCorner, bottomRightCorner, bottomLeftCorner]) {
      p.x += x;
      p.y += y;
    }
  }
  const pose = qr && estimatePose(qr.location, width, height);
  const result: Detection | null = qr && pose ? { text: qr.data, modules: 17 + 4 * qr.version, pose } : null;
  self.postMessage(result);
};
