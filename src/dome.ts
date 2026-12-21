import * as T from 'three';

// A turned locking collar and a separate translucent shell. No transmission
// render target, environment maps or extra lighting passes on the live rig.
export function createDome(): T.Group {
  const dome = new T.Group();
  const collar = [
    [2.32, -0.12, 0x151629],
    [2.45, -0.12, 0x141524],
    [2.48, -0.07, 0x252940],
    [2.48, 0.02, 0x35394e],
    [2.46, 0.055, 0x737f9f],
    [2.41, 0.075, 0xc3d0df],
    [2.36, 0.075, 0x556174],
    [2.32, 0.045, 0x23273d],
    [2.32, -0.12, 0x191b31],
  ];
  const rim = new T.LatheGeometry(
    collar.map(([x, y]) => new T.Vector2(x, y)),
    128,
  );
  const colors: number[] = [];
  // Bake enamel, registration marks and the mint lock indicator into one mesh.
  for (let i = 0; i <= 128; i++) {
    const angle = (i * Math.PI) / 64;
    const gloss = Math.pow(Math.abs(Math.cos(angle + 0.72)), 22);
    for (const [j, [, , color]] of collar.entries()) {
      const shade = new T.Color(color).multiplyScalar(0.8 + 1.35 * gloss);
      if (j === 2 || j === 3) {
        if (Math.min(i, 128 - i) <= 2) shade.setHex(0x54ffcb);
        else if (i % 4 === 0) shade.setHex(0x8699b2);
      }
      colors.push(shade.r, shade.g, shade.b);
    }
  }
  rim.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  dome.add(new T.Mesh(rim, new T.MeshBasicMaterial({ vertexColors: true })));

  const profile = [new T.Vector2(2.39, 0.04)];
  for (let i = 0; i <= 18; i++) {
    const angle = (i * Math.PI) / 36;
    profile.push(new T.Vector2(1.27 + 1.12 * Math.cos(angle), 3.68 + 1.12 * Math.sin(angle)));
  }
  profile.push(new T.Vector2(0, 4.8));
  const glass = new T.MeshPhysicalMaterial({
    transparent: true,
    depthWrite: false,
    emissive: 0x85d9fd,
    roughness: 0.34,
    opacity: 0.042,
  });
  // Simulate studio softboxes and grazing-edge frost in the same pass. Keep
  // the view through the centre almost clear so the face stays legible.
  glass.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      float fresnel = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.2);
      float frost = smoothstep(0.02, 0.78, fresnel);
      float stripe = 1.0 - smoothstep(0.027, 0.063, abs(normal.x + 0.75));
      stripe += 0.66 * (1.0 - smoothstep(0.004, 0.016, abs(normal.x + 0.654)));
      stripe += 0.62 * (1.0 - smoothstep(0.012, 0.035, abs(normal.x - 0.835)));
      stripe *= 1.0 - smoothstep(0.10, 0.57, normal.y);
      float glint = stripe + 0.84 * (1.0 - smoothstep(0.056, 0.135, abs(fresnel - 0.49)));
      outgoingLight = mix(outgoingLight, vec3(0.017, 0.09, 0.27), frost);
      outgoingLight = mix(outgoingLight, vec3(1.0), saturate(glint));
      diffuseColor.a += 0.68 * fresnel + 0.47 * glint;
      #include <opaque_fragment>
      `,
    );
  };
  const shell = new T.Mesh(new T.LatheGeometry(profile, 96), glass);
  shell.renderOrder = 2;
  dome.add(shell);
  return dome;
}
