// The frame stays loaded for offline imports. Only the worker and its private
// port live for the duration of a scan. Window messages carry control only.
(() => {
  const source = 'KEYKIN_WORKER_SOURCE';
  let stop: (() => void) | null = null;
  window.addEventListener('pagehide', () => stop?.());
  window.addEventListener('message', (event: MessageEvent<unknown>) => {
    if (event.source !== parent || parent === window) return;
    if (event.data === 'cancel') {
      stop?.();
      return;
    }
    const port = event.ports[0];
    if (event.data !== 'connect' || !port) return;
    stop?.();

    let worker: Worker | null = null;
    function finish() {
      if (stop !== finish) return;
      stop = null;
      if (worker) {
        worker.onmessage = worker.onmessageerror = worker.onerror = null;
        worker.terminate();
        worker = null;
      }
      port.onmessage = port.onmessageerror = null;
      port.close();
    }
    stop = finish;
    function fail() {
      if (stop !== finish) return;
      try {
        port.postMessage({ failure: 'blocked' } satisfies ReaderReply);
      } finally {
        finish();
      }
    }
    try {
      const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
      try {
        worker = new Worker(url);
      } finally {
        URL.revokeObjectURL(url);
      }
      worker.onerror = (error) => {
        error.preventDefault();
        fail();
      };
      worker.onmessageerror = port.onmessageerror = fail;
      worker.onmessage = ({ data }: MessageEvent<ReaderReply>) => {
        if (stop !== finish) return;
        try {
          port.postMessage(data);
          if (!('step' in data)) finish();
        } catch {
          fail();
        }
      };
      port.onmessage = ({ data }: MessageEvent<ReaderRequest>) => {
        port.onmessage = null;
        try {
          worker?.postMessage(data);
        } catch {
          fail();
        }
      };
    } catch {
      fail();
    }
  });
})();
