// Shared by the studio and the standalone viewer. Only the ten transferable
// traits and the optional finishes encoded by kinCode survive this round trip.
function arCode(raw: string): Kin | undefined {
  const k = decodeKin(raw);
  if (k && kinCode(k).replace('-', '') === raw.trim().toUpperCase().replace(/[ -]/, '')) return k;
}

function arHash(hash: string): Kin | undefined {
  if (/^#kin=[A-Z0-9]{6}$/.test(hash)) return arCode(hash.slice(5));
}

const arPublicOrigin = 'https://glaucia86.github.io';
function arPath(k: Kin): string {
  return '/keykin/ar/#kin=' + kinCode(k).replace('-', '');
}

function arLink(k: Kin): string {
  return arPublicOrigin + arPath(k);
}

// Compare the entire payload, with no URL normalization, duplicate parameters,
// redirects or interpretation of arbitrary data read from a camera.
function arMatch(text: string, k: Kin, origin = arPublicOrigin): boolean {
  return text === origin + arPath(k);
}

// 1080 × 1512 print coordinates. Pose units are widths of the black symbol,
// not the surrounding white quiet zone. Longer test origins may need more cells.
function arGeometry(modules: number) {
  const cx = 540,
    cy = 748,
    pitch = Math.floor(540 / (modules + 8)),
    margin = pitch * 4,
    symbol = pitch * modules,
    size = symbol + 2 * margin;
  return {
    modules,
    pitch,
    size,
    x: cx - Math.floor(size / 2),
    y: cy - Math.floor(size / 2),
    symbol,
    cx,
    cy,
    margin,
  };
}
