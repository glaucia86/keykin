// Render just the active rig with its original matrices, projection and depth.
// The cached image can be sampled at display speed between stop-motion frames.
import * as T from 'three';

export function createBlueprint(renderer: T.WebGLRenderer) {
  const vertexShader = `
    varying vec3 n;
    varying vec3 barycentric;
    void main() {
      int id = gl_VertexID % 3;
      barycentric = id == 0 ? vec3(1.,0.,0.) : id == 1 ? vec3(0.,1.,0.) : vec3(0.,0.,1.);
      n = normalize(normalMatrix * normal);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    }`;
  const solid = new T.ShaderMaterial({
    vertexShader,
    uniforms: { economy: { value: false } },
    polygonOffset: true,
    polygonOffsetUnits: 1,
    polygonOffsetFactor: 1,
    fragmentShader: `
      varying vec3 n;
      varying vec3 barycentric;
      uniform bool economy;
      void main() {
        float rim = pow(1. - abs(normalize(n).z), 2.);
        vec3 paper = vec3(.045,.17,.4) + rim * vec3(.1,.47,.52);
        if(economy) {
          vec3 edge=smoothstep(vec3(.0),max(vec3(.0001),fwidth(barycentric)),barycentric);
          float line=1.-min(edge.x,min(edge.y,edge.z));
          paper=mix(paper,vec3(.45,.98,1.),line*(.32+.36*rim));
        }
        gl_FragColor = vec4(paper,1.);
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
  function draw(
    rig: T.Scene,
    camera: T.Camera,
    target: HTMLCanvasElement,
    face: T.ShaderMaterial,
    economy = false,
  ) {
    const source = renderer.domElement;
    const pen = target.getContext('2d');
    if (!pen) return;
    if (target.width !== source.width || target.height !== source.height) {
      target.width = source.width;
      target.height = source.height;
    }
    try {
      // The rounded blocks are non-indexed triangles. On slower renderers
      // trace their edges in the solid shader, saving a complete render pass.
      solid.uniforms.economy.value = economy;
      face.allowOverride = false;
      rig.overrideMaterial = solid;
      renderer.render(rig, camera);
      face.allowOverride = true;
      if (!economy) {
        renderer.autoClear = false;
        rig.overrideMaterial = wire;
        renderer.render(rig, camera);
      }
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
