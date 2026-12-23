// Only the encoder's matrix API is bundled in the studio. The viewer uses a
// different decoder and never depends on this script.
declare const ARQR: {
  create(
    text: string,
    options: { errorCorrectionLevel: 'Q'; version?: number },
  ): { modules: { size: number; data: Uint8Array } };
};

function drawArSymbol(c: CanvasRenderingContext2D, k: Kin, testOrigin?: string) {
  const { modules } = ARQR.create(testOrigin ? testOrigin + arPath(k) : arLink(k), {
    errorCorrectionLevel: 'Q',
    version: testOrigin ? undefined : 5,
  });
  const { x, y, size, pitch, margin } = arGeometry(modules.size);
  // Paint last, without any foil, interpolation, rotation or fractional cells.
  c.fillStyle = '#fff';
  c.fillRect(x, y, size, size);
  c.fillStyle = '#000';
  for (let row = 0; row < modules.size; row++)
    for (let col = 0; col < modules.size; col++)
      if (modules.data[row * modules.size + col])
        c.fillRect(x + margin + col * pitch, y + margin + row * pitch, pitch, pitch);
}

function renderArCard(canvas: HTMLCanvasElement, k: Kin, testOrigin?: string) {
  canvas.width = holoArt.width;
  canvas.height = holoArt.height;
  const c = canvasContext(canvas);
  drawArFrame(c, k, testOrigin ? 'LOCAL TEST' : undefined);
  drawArSymbol(c, k, testOrigin);
}
