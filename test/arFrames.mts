import type { Page } from '@playwright/test';

type Shot = { card: number; offset: number; size: number; yaw: number; roll: number; landscape?: boolean };

// Feed only fictional downloaded PNGs into a real video element. The decoder,
// pose estimator, animation, WebGL rendering and track.stop() all run normally.
export function camera(page: Page, pngs: Buffer[] = []) {
  return page.evaluateHandle(
    async (images) => {
      const canvas = document.createElement('canvas');
      canvas.width = 480;
      canvas.height = 640;
      const ctx = canvas.getContext('2d')!;
      const cards = await Promise.all(
        images.map(async (base64) => {
          const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
          const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
          const source = document.createElement('canvas');
          source.width = bitmap.width;
          source.height = bitmap.height;
          const g = source.getContext('2d')!;
          g.drawImage(bitmap, 0, 0);
          bitmap.close();
          return new Uint32Array(g.getImageData(0, 0, source.width, source.height).data.buffer);
        }),
      );

      let frame = ctx.createImageData(canvas.width, canvas.height);
      const device = {
        requests: [] as MediaStreamConstraints[],
        tracks: [] as MediaStreamTrack[],
        answer(_allow: boolean): void {
          throw Error('No pending request');
        },
        shot({ card, offset, size, yaw, roll, landscape }: Shot) {
          const w = (canvas.width = landscape ? 640 : 480);
          const h = (canvas.height = landscape ? 480 : 640);
          frame = ctx.createImageData(w, h);
          const pixels = new Uint32Array(frame.data.buffer);
          pixels.fill(0xff999999);
          // Inverse pinhole projection onto the printed card. Distance and
          // translations are in units of the 444 px symbol, excluding its margin.
          const focal = 576,
            distance = focal / size;
          const c = Math.cos(roll),
            s = Math.sin(roll),
            tilt = Math.sin(yaw);
          for (let y = -h / 2, i = 0; y < h / 2; y++) {
            for (let x = -w / 2; x < w / 2; x++, i++) {
              const u =
                (distance * (c * (x - offset) + s * y)) / (focal * Math.cos(yaw) - tilt * (c * x + s * y));
              const v = (distance * (c * y - s * (x - offset)) + tilt * u * (c * y - s * x)) / focal;
              const col = Math.floor(540 + 444 * u),
                row = Math.floor(748 + 444 * v);
              if (col >= 0 && col < 1080 && row >= 0 && row < 1512) pixels[i] = cards[card][row * 1080 + col];
            }
          }
          ctx.putImageData(frame, 0, 0);
        },
        hidden(value: boolean) {
          Object.defineProperties(document, {
            hidden: { configurable: true, value },
            visibilityState: { configurable: true, value: value ? 'hidden' : 'visible' },
          });
          document.dispatchEvent(new Event('visibilitychange'));
        },
      };
      navigator.mediaDevices.getUserMedia = async (options) => {
        device.requests.push(options!);
        return new Promise<MediaStream>((resolve, reject) => {
          device.answer = (allow) => {
            if (!allow) return reject(new DOMException('Denied', 'NotAllowedError'));
            const stream = canvas.captureStream(20);
            device.tracks.push(...stream.getTracks());
            const timer = setInterval(() => {
              if (stream.active) ctx.putImageData(frame, 0, 0);
              else clearInterval(timer);
            }, 50);
            resolve(stream);
          };
        });
      };
      return device;
    },
    pngs.map((png) => png.toString('base64')),
  );
}

// Track Piko's amber shell in the WebGL overlay. A translated QR in the
// video or a moving blue portal alone cannot satisfy this check.
export function overlay(page: Page) {
  return page.locator('#model').evaluate((model: HTMLCanvasElement) => {
    const copy = document.createElement('canvas');
    copy.width = copy.height = 128;
    const ctx = copy.getContext('2d')!;
    ctx.drawImage(model, 0, 0, 128, 128);
    const pixels = ctx.getImageData(0, 0, 128, 128).data;
    let mass = 0,
      moment = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i] < 140 || pixels[i + 1] < 65 || pixels[i + 2] > pixels[i + 1] * 0.72) continue;
      const alpha = pixels[i + 3];
      moment += alpha * (((i / 4) % 128) + 0.5);
      mass += alpha;
    }
    return { x: mass ? moment / mass / 128 : 0.5, coverage: mass / (255 * 128 * 128) };
  });
}
