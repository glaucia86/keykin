// This bridge runs in an opaque sandbox. Only the parent can provide its port.
window.onmessage = (event: MessageEvent<unknown>) => {
  if (event.source !== parent || event.data !== 'connect' || !event.ports[0]) return;
  window.onmessage = null;
  const port = event.ports[0];
  let worker: Worker | undefined;
  const fail = () => {
    worker?.terminate();
    port.postMessage({ failure: 'blocked' } satisfies ReaderReply);
  };
  try {
    const reader = document.getElementById('reader')?.textContent;
    if (!reader) return fail();
    const url = URL.createObjectURL(new Blob([reader], { type: 'text/javascript' }));
    try {
      worker = new Worker(url);
    } finally {
      URL.revokeObjectURL(url);
    }
    worker.onerror = (error) => {
      error.preventDefault();
      fail();
    };
    worker.onmessage = ({ data }: MessageEvent<ReaderReply>) => port.postMessage(data);
    port.onmessage = ({ data }: MessageEvent<ReaderRequest>) => worker?.postMessage(data);
    port.onmessageerror = fail;
  } catch {
    fail();
  }
};
