import * as T from 'three';
import type { MarkerPose } from './arPose';

export interface CardView extends Pick<MarkerPose, 'position' | 'quaternion'> {
  fov: number;
  geometry: { symbol: number; size: number; cy: number };
  lift: number;
  knockAge: number;
  // Only the camera-free preview needs a synthetic print.
  print?: HTMLCanvasElement;
}

// The opaque backing replaces the QR in the composite only. Render the thin
// reflective layer at the real paper depth, so the visor and gloves actually
// cross it and then occlude it as the Kin moves out along the local normal.
const vertexShader = `
varying vec2 p;
void main() {
  p = uv - .5;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`;

const glass = `
varying vec2 p;
uniform float time, lift, tap, front;
uniform vec3 tint;
void main() {
  vec2 r = abs(p) - vec2(.436);
  float edge = length(max(r, 0.)) + min(max(r.x,r.y), 0.) - .058;
  float dist = length(p);
  vec3 foil = .77 + .22*cos(4.4*p.x + 3.6*p.y + time*.9 + vec3(1.,3.,5.));
  if (front < .5) {
    // Recessed enamel and a soft shadow, offset as the toy rises.
    vec3 base = mix(vec3(.065,.082,.235), vec3(.19,.25,.65), 1.-dist);
    base += .17*tint*(1.-smoothstep(.15,.66,dist));
    base += foil*.09*exp(-21.*abs(dist-.43));
    vec2 shadow = (p-vec2(.015+.10*lift,-.31+.12*lift))/vec2(.29+.14*lift,.062+.18*lift);
    base *= 1.-(.74-.36*lift)*exp(-dot(shadow,shadow));
    gl_FragColor=vec4(base,1.);
    return;
  }
  float shine = exp(-80.*pow(abs(p.x-.52*p.y+.24+.17*sin(time*.85)),2.));
  float ripple = abs(length(p-vec2(.22,-.05))-.63*tap);
  float ring = step(0.,tap)*(1.-smoothstep(.002,.018,ripple))*(1.-smoothstep(0.,.42,tap));
  float rim = exp(-72.*abs(edge));
  float alpha = .042+.12*shine+.72*ring+.34*rim;
  gl_FragColor = vec4(foil+rim*.27,alpha);
}`;

const border = `
varying vec2 p;
uniform float time, lift;
void main(){
  vec2 q=abs(p*vec2(1.,1.4))-vec2(.435,.635);
  float edge=length(max(q,0.))+min(max(q.x,q.y),0.)-.049;
  if(abs(edge)>.019) discard;
  float angle=atan(p.y,p.x);
  float wave=pow(.5+.5*cos(angle-time*2.),8.);
  vec3 color=.77+.23*cos(vec3(3.,5.,1.)+angle*2.+time);
  float alpha=(.19+.75*wave+.28*sin(lift*3.14))*exp(-180.*abs(edge));
  gl_FragColor=vec4(color,alpha);
}`;

export function createPortal() {
  const root = new T.Group();
  const uniforms = {
    time: { value: 0 },
    lift: { value: 0 },
    tap: { value: 1 },
    tint: { value: new T.Vector3() },
  };
  const quad = new T.PlaneGeometry(1, 1);
  function layer(fragmentShader: string, front: boolean) {
    const mesh = new T.Mesh(
      quad,
      new T.ShaderMaterial({
        vertexShader,
        fragmentShader,
        transparent: front,
        depthTest: front,
        depthWrite: false,
        uniforms: { ...uniforms, front: { value: Number(front) } },
      }),
    );
    if (!front) mesh.renderOrder = -9;
    root.add(mesh);
    return mesh;
  }
  const back = layer(glass, false),
    windowPane = layer(glass, true),
    edge = layer(border, true);
  // The paper around the opening occludes only parts that are still behind
  // it. Without this depth mask a side view shows the toy through the print.
  const mask = new T.Mesh(
    quad,
    new T.ShaderMaterial({
      vertexShader,
      fragmentShader: `varying vec2 p;
      uniform vec2 opening;
      void main() {
        if (all(lessThan(abs(p),opening))) discard;
        gl_FragColor = vec4(0.);
      }`,
      uniforms: { opening: { value: new T.Vector2() } },
      colorWrite: false,
    }),
  );
  mask.renderOrder = -8;
  root.add(mask);
  let print: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial> | undefined;

  function apply(view: CardView, camera: T.PerspectiveCamera, time: number, color: T.Vector3) {
    const { geometry: g, lift } = view;
    uniforms.time.value = time;
    uniforms.lift.value = Math.min(1, lift);
    uniforms.tap.value = view.knockAge;
    uniforms.tint.value.copy(color);
    const width = 1080 / g.symbol,
      height = 1512 / g.symbol;
    const seal = (g.size + 14) / g.symbol;
    back.scale.set(seal, seal, 1);
    windowPane.scale.copy(back.scale);
    mask.scale.set(width, height, 1);
    mask.material.uniforms.opening.value.set((0.5 * seal) / width, (0.5 * seal) / height);
    edge.scale.set(width, height, 1);
    edge.position.y = (g.cy - 756) / g.symbol;
    if (view.print && !print) {
      const map = new T.CanvasTexture(view.print);
      map.colorSpace = T.SRGBColorSpace;
      print = new T.Mesh(
        quad,
        new T.MeshBasicMaterial({
          map,
          alphaTest: 0.5,
          depthTest: false,
          depthWrite: false,
        }),
      );
      print.renderOrder = -10;
      root.add(print);
    }
    if (print) {
      print.visible = !!view.print;
      print.scale.copy(edge.scale);
      print.position.copy(edge.position);
    }

    // Invert the measured marker-to-camera transform, leaving the rig and
    // all its IK targets in toy units. The paper is XY, +Z toward the viewer.
    const scale = 0.207 + 0.088 * lift;
    root.scale.setScalar(1 / scale);
    root.position.set(0, 2.18, (0.47 - 1.08 * lift) / scale);
    camera.fov = view.fov;
    camera.near = 0.08;
    camera.far = 400;
    camera.quaternion.fromArray(view.quaternion).invert();
    camera.position
      .fromArray(view.position)
      .applyQuaternion(camera.quaternion)
      .multiplyScalar(-1 / scale)
      .add(root.position);
    camera.updateProjectionMatrix();
  }
  return { root, apply };
}
