// Render just the active rig with its original matrices, projection and depth.
// The cached image can be sampled at display speed between stop-motion frames.
import * as T from 'three';

export function createBlueprint(renderer: T.WebGLRenderer) {
  const vertexShader = `
    varying vec3 n;
    void main() {
      n = normalize(normalMatrix * normal);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    }`;
  const solid = new T.ShaderMaterial({
    vertexShader,
    polygonOffset: true,
    polygonOffsetUnits: 1,
    polygonOffsetFactor: 1,
    fragmentShader: `
      varying vec3 n;
      void main() {
        float rim = pow(1. - abs(normalize(n).z), 2.);
        gl_FragColor = vec4(vec3(.045,.17,.4) + rim * vec3(.1,.47,.52), 1.);
      }`,
  });
  const wire = new T.ShaderMaterial({
    vertexShader,
    wireframe: true,
    transparent: true,
    depthWrite: false,
    fragmentShader: `
      varying vec3 n;
      void main() {
        float edge = 1. - abs(normalize(n).z);
        gl_FragColor = vec4(.45,.98,1., .34 + .38 * edge);
      }`,
  });
  function draw(rig: T.Scene, camera: T.Camera, target: HTMLCanvasElement, face: T.ShaderMaterial) {
    const source = renderer.domElement;
    const pen = target.getContext('2d');
    if (!pen) return;
    if (target.width !== source.width || target.height !== source.height) {
      target.width = source.width;
      target.height = source.height;
    }
    try {
      face.allowOverride = false;
      rig.overrideMaterial = solid;
      renderer.render(rig, camera);
      face.allowOverride = true;
      renderer.autoClear = false;
      rig.overrideMaterial = wire;
      renderer.render(rig, camera);
      pen.globalCompositeOperation = 'copy';
      pen.drawImage(source, 0, 0);
    } finally {
      face.allowOverride = true;
      rig.overrideMaterial = null;
      renderer.autoClear = true;
    }
  }
  return {
    draw,
    dispose() {
      solid.dispose();
      wire.dispose();
    },
  };
}
