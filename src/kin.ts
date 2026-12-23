// Keykin • procedural toy and camera rig. All materials and motion are generated locally.
import * as T from 'three';
import { expression, reachFor } from './expression';
import { createPortal, type CardView } from './arPortal';
import { createGround, METRES_PER_UNIT, runSpace, type SpaceInput } from './arSpace';
import { createDome } from './dome';
import { createBlueprint } from './blueprint';
import { lighting, lightShader, setExposure, deskReflection } from './benchLight';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

declare global {
  /** Part locations on the rendered image, normalized from its top left. */
  type KinCallouts = Record<'key' | 'visor' | 'leds' | 'tail' | 'foot', { x: number; y: number }>;
  type BodyRegion = 'head' | 'eyes' | 'chest' | 'belly' | 'arms' | 'legs' | 'usb';
  interface BodyPoint {
    part: BodyRegion;
    side: number;
    x: number;
    y: number;
    z: number;
  }
  interface SpaceControls extends SpaceInput {
    sample(timeMs: number): KinViewOptions;
  }
  interface KinViewOptions {
    card?: CardView;
    routine?: {
      x: number;
      y: number;
      turn: number;
      lean: number;
      nod: number;
      stretch: number;
      stride: number;
      right: number;
      left: number;
      lift: number;
      stance: number;
      energy: number;
    };
    play?: { scale: number; yaw: number; entry: number; jump: number; x: number; y: number };
    act?: string;
    actAge?: number;
    variant?: number;
    actWeight?: number;
    handoffSwing?: number;
    touch?: { x: number; y: number };
    near?: number;
    balance?: number;
    bpm?: number;
    musicTime?: number;
    hour?: number;
    calm?: boolean;
    wake?: number;
    reach?: number;
    scan?: { part?: BodyRegion; side: number; age: number; repeat: boolean; economy: boolean };
    anatomy?: (points: BodyPoint[], beat: number) => void;
    w?: number;
    h?: number;
    t?: number;
    yaw?: number;
    pitch?: number;
    film?: boolean;
    mode?: number;
    age?: number;
    look?: number;
    tilt?: number;
    pose?: boolean;
    launch?: boolean;
    avatar?: boolean;
    // Live controls are intentionally absent from film and portrait calls.
    live?: boolean;
    dome?: number;
    exploded?: number;
    night?: number;
    callouts?: (points: KinCallouts) => void;
    inspect?: HTMLCanvasElement;
    swap?: number;
    tapAge?: number;
    contactPoint?: (x: number, y: number) => void;
  }
  function kinView(spec: Kin, options?: KinViewOptions): HTMLCanvasElement;
  interface Window {
    kinView: typeof kinView;
    startKinSpace: (session: XRSession, k: Kin, controls: SpaceControls) => Promise<void>;
    prepareKin: () => void;
    disposeKin: () => void;
    kinSymbol: (key: number) => string;
    trimKinCache: (keep: Kin) => void;
    releaseKinInspection: () => void;
  }
}

type ToyMaterial = T.ShaderMaterial | T.MeshBasicMaterial;
type Toy = ReturnType<typeof buildToy>;

// A toy owns its meshes, including the parts hidden in the closed pose. The
// world owns the desk, dome, shared shadow map and confetti separately.
function disposeMeshes(root: T.Object3D) {
  const resources = new Set<T.BufferGeometry | T.Material | T.Texture>();
  root.traverse((object) => {
    if (!(object instanceof T.Mesh)) return;
    if (object instanceof T.InstancedMesh) object.dispose();
    resources.add(object.geometry);
    const materials: T.Material[] = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      resources.add(material);
      if (material instanceof T.MeshBasicMaterial && material.map) resources.add(material.map);
    }
  });
  for (const resource of resources) resource.dispose();
}

function modelKey(spec: Kin) {
  return [
    spec.tone,
    spec.form,
    spec.eye,
    spec.ears,
    spec.led,
    spec.coat,
    spec.key,
    spec.mix,
    spec.eyeColor,
    spec.texture,
    spec.antenna,
    spec.badges,
  ].join('_');
}

function context2d(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Keykin needs a 2D canvas.');
  return ctx;
}

const { sin, cos, PI, abs, pow, min, max } = Math,
  TAU = PI * 2;
const clamp = (n: number) => max(0, min(n, 1));
const smooth = (x: number) => ((x = clamp(x)), x * x * (3 - 2 * x));
const pop = (x: number) => 1 - (1 - clamp(x)) ** 4;
const vertex = `
varying vec3 N,P,V;varying vec2 U;
void main(){
 vec4 local=vec4(position,1.);
 vec3 n=normal;
 #ifdef USE_INSTANCING
  // Confetti uses positive uniform scale. The fragment shader normalizes N.
  local=instanceMatrix*local;
  n=mat3(instanceMatrix)*n;
 #endif
 vec4 v=modelViewMatrix*local;
 V=-v.xyz; N=normalMatrix*n;P=position;U=uv;
 gl_Position=projectionMatrix*v;
}`;
const pixel = `
${lightShader}
uniform vec3 paint;
uniform float finish,gloss,kind,inspectFace,wake,blink,mood,style,look,happy,tilt;
uniform vec3 lamp;
uniform float crossEyes,mouthType,textureStyle;
varying vec3 N,P,V;varying vec2 U;
float box(vec2 p,vec2 b,float r){
 vec2 v=abs(p)-b+r;
 return length(max(v,0.))+min(max(v.x,v.y),0.)-r;
}
float line(vec2 p,vec2 a,vec2 b){vec2 v=b-a;return length(p-a-v*clamp(dot(p-a,v)/dot(v,v),0.,1.));}
float shape(vec2 p){
 vec2 q=p;
 q.x-=look*.09;
 q.y-=tilt*.06;
 bool left=q.x<0.;
 q.x=abs(q.x);
 vec2 e=q-vec2(.477-crossEyes,.083);
 float b=blink;
 float eye=box(e,vec2(.118+.025*style,.247*b),min(.116,.235*b));
 if(style>1.5)eye=box(e,vec2(.147,.206*b),.048);
 if(mood>1.5)eye=min(line(e,vec2(-.121,-.04),vec2(0,.082)),line(e,vec2(0,.082),vec2(.121,-.04)))-.059;
 if(mood>.5 && mood<1.5&&left)eye=min(line(e,vec2(.128,.101),vec2(-.033,0.)),line(e,vec2(-.033,0.),vec2(.128,-.092)))-.041;
 if(mood>2.5){
  vec2 h=e/.3;h.y+=.01;
  eye=(length(h*vec2(1.14,1.)-vec2(0.,sqrt(abs(h.x))*.55))-.59)*.3;
 }
 if(mouthType==3.)eye=max(eye,e.y-.62*e.x-.068);
 if(mouthType==4.)eye=abs(length(e)-.14)-.042;
 float mouth=line(q,vec2(0.,-.228),vec2(.09,-.223))-.022;
 if(happy>.24){mouth=max(abs(length(vec2(q.x,q.y+.128))-.148)-.029,q.y+.146);}
 if(mouthType==1.)mouth=abs(length((q+vec2(0.,.246))*vec2(1.2,1.))-.093)-.026;
 if(mouthType==2.)mouth=max(length(q+vec2(0.,.155))-.163,q.y+.155);
 if(mouthType==3.)mouth=max(abs(length(q+vec2(0.,.362))-.13)-.025,-.318-q.y);
 if(wake<.25) return box(q-vec2(.46,0.),vec2(.148,.025),.022);
 if(wake<.9) return min(box(q-vec2(.46,0.),vec2(.143,.026),.02),box(p-vec2(-.57+.57*wake,-.29),vec2(.54*wake,.024),.014));
 return min(eye,mouth);
}
void main(){
 vec3 n=normalize(N),v=normalize(V);
 vec3 r=reflect(-v,n);
 float rim=pow(max(0.,1.-abs(dot(n,v))),3.);
 vec3 key=normalize(vec3(-.6,.84,.56)),fill=normalize(vec3(.87,.41,-.23));
 float d=dot(n,key);
 float soft=smoothstep(-.58,1.,d);
 vec3 rgb=paint*(vec3(.365,.324,.34)+soft*vec3(.707,.747,.727)+.19*max(dot(n,fill),0.));
 rgb+=paint*.13*max(0.,-n.y);
 float s1=pow(max(0.,dot(n,normalize(key+v))),gloss);
 float s2=pow(max(0.,dot(n,normalize(fill+v))),gloss*.43);
 float reflection=smoothstep(.875,.977,dot(r,normalize(vec3(-.59,.72,.47))));
 float top=1.-smoothstep(.072,.23,abs(r.y-.9));
 float edge=smoothstep(.78,.99,r.x)*smoothstep(-.68,.58,r.y);
 rgb+=(.36*s1+.25*s2+.25*reflection+.38*top+.37*edge+rim*.56)*finish;
 rgb+=.07*rim;
 if(textureStyle>0.){
  // A moulded grain, ribbed finish or crosshatching in shell coordinates.
  vec2 grain=vec2(P.x+P.z*.7,P.y+P.z*.5);
  float q=textureStyle==1. ? length(fract(grain*15.)-.5) :
      textureStyle==2. ? abs(fract(grain.y*21.)-.5) :
      min(abs(fract((grain.x+grain.y)*11.)-.5),abs(fract((grain.x-grain.y)*11.)-.5));
  float dx=max(.018,fwidth(q)*.62);
  rgb *= .88+.12*smoothstep(.11-dx,.11+dx,q);
 }
 if(kind==1.){
  rgb=vec3(.042,.057,.114)+vec3(.087,.097,.108)*smoothstep(-.86,.85,r.y);
  float a=box(vec2(r.x+.48,r.y-.57)*vec2(.68,1.),vec2(.22,.215),.09);
  float bounce=1.-smoothstep(-.025,.032,a);
  rgb+=vec3(.43,.45,.47)*bounce*(.48+.5*smoothstep(.42,.68,r.y));
  rgb+=vec3(.22,.25,.29)*smoothstep(.85,.985,-r.x)*smoothstep(-.64,.46,r.y);
  rgb+=.29*top+.26*edge+.29*rim;
  if(night>0.)rgb=lateLight(rgb,n,r,V,rim);
  if(P.z>.235){
   vec2 p=P.xy;
   float l=shape(p);
   float m=1.-smoothstep(-.008,.008,l);
   float grid=smoothstep(.15,.44,length(fract(p*40.)-.5));
   vec3 glow=mood>2.5?vec3(1.,.16,.32):lamp;
   float blush=box(vec2(abs(p.x)-.737,p.y+.198),vec2(.104,.029),.027);
   vec3 emit=m*mix(glow,vec3(1),.29)+glow*.28*exp(-11.*abs(l));
   emit+=vec3(1.,.244,.196)*(1.-smoothstep(-.01,.01,blush))*.87;
   rgb+=emit*(1.-grid*.12)+.013*(1.-grid);
   rgb+=night*(glow*.34*exp(-6.*abs(l))+.11*m);
   if(inspectFace>0.){
    // Reuse the signed distance to the actual expression. Both outlines
    // follow the eyes through every look, wink and blink.
    float edgeWidth=max(.006, fwidth(l));
    float outline=1.-smoothstep(.006,.006+edgeWidth,abs(l));
    float halo=1.-smoothstep(.003,.003+edgeWidth,abs(l-.063));
    rgb=vec3(.04,.16,.39)+vec3(.05,.62,.79)*(m*(1.-grid*.48)+halo*.63);
    rgb+=outline*vec3(.87,1.,.96);
    rgb+=vec3(.92,.54,.03)*(1.-smoothstep(.004,.016,abs(blush)));
   }
  }
 }
 if(kind==2.){
  rgb=vec3(.25,.248,.27)+.4*(r.y+.25)+.38*top+.29*edge+rim*.3;
  rgb+=.45*smoothstep(.08,.12,-r.y)*(1.-smoothstep(.12,.55,-r.y));
 }
 if(kind==3.)rgb=paint+night*(.17*paint+.19);
 else if(night>0. && kind!=1.)rgb=lateLight(rgb,n,r,V,rim);
 if(kind!=1.)rgb=mix(rgb,rgb*keyTint+(keyTint-1.)*.14*soft,.78*(1.-night));
 gl_FragColor=vec4(rgb,1.);
}`;
function vec(hex: string) {
  const a = parseInt(hex.slice(1), 16);
  return new T.Vector3((a >> 16) / 255, ((a >> 8) & 255) / 255, (a & 255) / 255);
}
const inks = ['#ffb80e', '#5866ff', '#ff6b80', '#68d39f', '#ff6234', '#bd91ff', '#c1e84d', '#f0eee2'];
const mints = ['#82f9ff', '#ffb26a', '#fff07c', '#81ffb4', '#ffa5ec', '#fcfcf9'];
const ink = '#242539',
  rubber = '#181933',
  cream = '#fff7e6',
  cloud = '#e4e1d7',
  blue = '#343dff',
  red = '#ff432e';
function mat(color: string, f = 0.42, n = 32, kind = 0) {
  const uniforms = {
    ...lighting,
    paint: { value: vec(color) },
    finish: { value: f },
    gloss: { value: n },
    kind: { value: kind },
    lamp: { value: vec('#8ffcff') },
    blink: { value: 0 },
    crossEyes: { value: 0 },
    mouthType: { value: 0 },
    textureStyle: { value: 0 },
    inspectFace: { value: 0 },
    mood: { value: 0 },
    wake: { value: 0 },
    look: { value: 0 },
    happy: { value: 0 },
    tilt: { value: 0 },
    style: { value: 0 },
  };
  const shader = new T.ShaderMaterial({ uniforms, vertexShader: vertex, fragmentShader: pixel });
  return Object.assign(shader, { uniforms });
}
// RoundedBoxGeometry expands BoxGeometry triangles. Restore the original
// per-face sharing (including the UV seams) so the same vertex runs once.
const boxIndices = new Map<number, Uint16Array>();
function rounded(w: number, h: number, d: number, q: number, r: number) {
  const shape = new RoundedBoxGeometry(w, h, d, q, r);
  let index = boxIndices.get(q);
  if (!index) {
    const n = 2 * q + 1;
    const box = new T.BoxGeometry(1, 1, 1, n, n, n);
    const first = new Map<number, number>();
    index = Uint16Array.from(box.index!.array, (v, i) => {
      if (!first.has(v)) first.set(v, i);
      return first.get(v)!;
    });
    box.dispose();
    boxIndices.set(q, index);
  }
  shape.setIndex(new T.BufferAttribute(index, 1));
  return shape;
}

function buildToy(spec: Kin) {
  const root = new T.Group();
  function add<O extends T.Object3D>(g: O, parent: T.Object3D, x = 0, y = 0, z = 0) {
    parent.add(g);
    g.position.set(x, y, z);
    return g;
  }
  function group(parent: T.Object3D, x: number, y: number, z: number) {
    return add(new T.Group(), parent, x, y, z);
  }
  function mesh(
    parent: T.Object3D,
    geo: T.BufferGeometry,
    material: ToyMaterial,
    x: number,
    y: number,
    z: number,
  ) {
    return add(new T.Mesh(geo, material), parent, x, y, z);
  }
  function block(
    parent: T.Object3D,
    m: ToyMaterial,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0.08,
    q = 4,
  ) {
    return mesh(
      parent,
      rounded(w, h, d, Math.max(1, Math.ceil(q * 0.47)), min(r, w / 2, h / 2, d / 2)),
      m,
      x,
      y,
      z,
    );
  }
  function sphere(
    parent: T.Object3D,
    m: ToyMaterial,
    x: number,
    y: number,
    z: number,
    a: number,
    b = a,
    c = a,
  ) {
    const o = mesh(parent, new T.SphereGeometry(1, 14, 10), m, x, y, z);
    o.scale.set(a, b, c);
    return o;
  }
  function disc(
    parent: T.Object3D,
    m: ToyMaterial,
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    axis: 'x' | 'y' | 'z' = 'z',
  ) {
    const o = mesh(parent, new T.CylinderGeometry(r, r, h, r > 0.31 ? 28 : 14), m, x, y, z);
    if (axis === 'x') o.rotation.z = PI / 2;
    if (axis === 'z') o.rotation.x = PI / 2;
    return o;
  }
  function wire(parent: T.Object3D, m: ToyMaterial, pts: T.Vector3Tuple[], r: number) {
    const path = new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p)));
    return mesh(parent, new T.TubeGeometry(path, 16, r, 8, false), m, 0, 0, 0);
  }
  function print(
    parent: T.Object3D,
    txt: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    color: string,
    rot = 0,
    fill = '',
  ) {
    const c = document.createElement('canvas');
    c.width = 384;
    c.height = 192;
    const ctx = context2d(c);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fillRect(0, 0, 384, 192);
    }
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 136px sans-serif';
    ctx.fillText(txt, 192, 106, 350);
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    const o = mesh(
      parent,
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
      x,
      y,
      z,
    );
    o.rotation.x = rot;
    return o;
  }
  const paint = mat(inks[spec.tone], 0.52, 42),
    white = mat(cream, 0.34),
    sole = mat(cloud, 0.4),
    navy = mat(ink, 0.27),
    dark = mat(rubber, 0.12),
    steel = mat(cream, 0.71, 21, 2),
    accent = mat(spec.tone === 1 ? red : blue, 0.39),
    button = spec.antenna || spec.ears === 1 || spec.ears === 2 ? mat(red, 0.41) : null;
  const face = mat('#0c0b17', 0.4, 71, 1);
  face.uniforms.lamp.value = vec(spec.eyeColor ?? mints[spec.led]);
  paint.uniforms.textureStyle.value = spec.texture ?? 0;
  face.uniforms.style.value = spec.eye;
  const torso = group(root, 0, 1.16, 0),
    head = group(torso, 0, 1.54, 0);
  const coat = spec.coat % 2 ? paint : white;
  block(torso, dark, 0, 0.18, 0, 1.13, 1.22, 1.01, 0.38);
  block(torso, coat, 0, -0.005, 0.055, 1.51, 1.07, 1.23, 0.37, 6);
  block(torso, navy, 0, 0.43, 0, 1.32, 0.22, 1.095, 0.1);
  block(torso, steel, 0, 0.58, 0, 1.1, 0.16, 0.96, 0.08);
  // Activity lamps on the chest are ornamental. The three widths encode input, cache and output.
  const panel = group(torso, 0, -0.052, 0.667);
  block(panel, navy, 0, 0, 0, 0.82, 0.375, 0.086, 0.043);
  const leds = [];
  const mix = spec.mix || [0.48, 0.3, 0.22];
  let cursor = -0.326;
  for (let i = 0; i < 3; i++) {
    const w = 0.098 + 0.32 * mix[i];
    const diode = mat([mints[spec.led], cream, '#ff8151'][i], 0, 9, 3);
    const lens = block(panel, diode, cursor + w / 2, 0, 0.047, w, 0.102, 0.015, 0.007, 1);
    leds.push({ lens, tint: diode.uniforms.paint.value, base: diode.uniforms.paint.value.clone() });
    cursor += w + 0.022;
  }
  // Head shell, compressed rubber seam and vaulted screen.
  const chubby = 1 + 0.038 * (spec.form - 1);
  const helmet = group(head, 0, 0, 0);
  helmet.scale.set(chubby, 1 - 0.053 * (spec.form - 1), 1);
  block(helmet, paint, 0, 0, -0.164, 2.94, 2.064, 1.78, 0.56, 7);
  block(helmet, navy, 0, 0, 0.039, 2.956, 2.076, 0.92, 0.444, 5);
  block(helmet, paint, 0, 0, 0.176, 2.992, 2.09, 1.48, 0.54, 7);
  const display = group(helmet, 0, 0, 0);
  block(display, navy, 0, -0.012, 0.539, 2.735, 1.784, 0.956, 0.464, 6);
  const visor = block(display, face, 0, -0.018, 0.631, 2.66, 1.697, 0.91, 0.446, 10);
  // Fill the depth buffer at the visor first, before the nested shell layers.
  visor.renderOrder = -2;
  const pos = visor.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i);
    if (z > 0) pos.setZ(i, z + (0.072 * (1 - x * x * 0.44 - y * y * 0.62) * z) / 0.455);
  }
  const nor = visor.geometry.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    if (pos.getZ(i) <= 0) continue;
    const nz = nor.getZ(i);
    nor.setXYZ(i, nor.getX(i) + pos.getX(i) * 0.063 * nz, nor.getY(i) + pos.getY(i) * 0.089 * nz, nz);
  }
  block(helmet, navy, 0, 0.15, -1.038, 1.69, 0.72, 0.09, 0.041);
  for (let j = 0; j < 6; j++)
    block(helmet, dark, (j - 2.5) * 0.205, 0.16, -1.087, 0.078, 0.35, 0.015, 0.007, 2);
  const back = print(helmet, 'KEYKIN', 0, -0.469, -1.058, 1.19, 0.28, '#151328');
  back.rotation.y = PI;
  // One oversized mechanical key mounted on a sliding switch.
  const keyBase = group(helmet, 0, 1.023, -0.05),
    key = group(keyBase, 0, 0, 0);
  block(keyBase, navy, 0, 0, 0, 1.42, 0.165, 1.05, 0.081);
  block(keyBase, steel, 0, 0.086, 0, 0.86, 0.22, 0.54, 0.092);
  const cap = block(key, white, 0, 0.264, 0, 1.39, 0.394, 1.047, 0.109, 5);
  const a = cap.geometry.attributes.position;
  for (let i = 0; i < a.count; i++) {
    let t = 1 - 0.28 * a.getY(i);
    a.setX(i, a.getX(i) * t);
    a.setZ(i, a.getZ(i) * t);
  }
  const cn = cap.geometry.attributes.normal;
  for (let i = 0; i < a.count; i++)
    cn.setY(i, cn.getY(i) + 0.28 * (a.getX(i) * cn.getX(i) + a.getZ(i) * cn.getZ(i)));
  const symbol = window.kinSymbol(spec.key);
  print(key, symbol, 0, 0.265, 0.533, 0.84, 0.292, ink, -0.144);
  print(key, symbol, 0, 0.464, 0, 1.02, 0.68, ink, -PI / 2);
  const arms: T.Group[] = [],
    legs: T.Group[] = [],
    ears: T.Group[] = [],
    gloves: T.Group[] = [],
    wrists: T.Group[] = [],
    elbows: T.Group[] = [],
    rods: T.Mesh[] = [];
  const badges = spec.badges ?? 0;
  const gold = mat('#ffc23e', 0.82);
  if (badges & 4) print(torso, '★', -0.57, 0.13, 0.677, 0.36, 0.35, '#ffac13');
  if (badges & 8) {
    const hat = group(helmet, -0.94, 0.89, 0.11);
    hat.rotation.z = 0.24;
    mesh(hat, new T.ConeGeometry(0.31, 0.76, 18), accent, 0, 0.38, 0);
    disc(hat, gold, 0, 0.17, 0, 0.27, 0.072, 'y');
    sphere(hat, gold, 0, 0.78, 0, 0.097);
  }
  for (const side of [-1, 1]) {
    const ear = group(helmet, side * 1.405, 0.034, -0.16);
    ears.push(ear);
    disc(ear, dark, 0, 0, 0, 0.592, 0.292, 'x');
    disc(ear, steel, side * 0.144, 0, 0, 0.548, 0.09, 'x');
    block(ear, white, side * 0.228, 0, 0, 0.27, 1.065, 1.033, 0.126, 5);
    disc(ear, navy, side * 0.375, 0, 0, 0.337, 0.046, 'x');
    disc(ear, spec.tone === 0 ? accent : paint, side * 0.405, 0, 0, 0.28, 0.047, 'x');
    block(ear, white, side * 0.435, 0, 0, 0.027, 0.315, 0.083, 0.012, 2);
    block(ear, white, side * 0.435, 0, 0, 0.027, 0.083, 0.315, 0.012, 2);

    if (badges & 1 && side === -1) sphere(ear, gold, -0.244, -0.25, 0.485, 0.127);
    if (button) {
      const pin = group(ear, 0, 0.51, 0);
      pin.rotation.z = -side * 0.27;
      const tall = spec.antenna ? [0.49, 0.38, 0.65, 0.92][spec.antenna] : spec.ears === 1 ? 0.49 : 0.78;
      disc(pin, steel, 0, tall * 0.43, 0, 0.048, tall, 'y');
      sphere(pin, button, 0, tall, 0, 0.165);
    } else if (spec.ears === 3) {
      const fin = block(ear, paint, side * 0.01, 0.566, -0.09, 0.45, 0.91, 0.45, 0.215);
      fin.rotation.z = -side * 0.32;
    }
    const leg = group(root, side * 0.453, 0.875, 0);
    legs.push(leg);
    disc(leg, dark, 0, -0.236, 0, 0.245, 0.5, 'y');
    for (let j = 0; j < 3; j++) disc(leg, navy, 0, -0.167 - j * 0.079, 0, 0.268, 0.046, 'y');
    const foot = group(leg, 0, -0.636, 0.111);
    foot.rotation.y = side * 0.104;
    block(foot, dark, 0, -0.108, 0, 0.812, 0.243, 1.097, 0.11);
    block(foot, sole, 0, -0.015, 0, 0.834, 0.195, 1.14, 0.092);
    block(foot, paint, 0, 0.153, -0.033, 0.778, 0.441, 1.028, 0.209);
    block(foot, white, 0, 0.096, 0.341, 0.762, 0.326, 0.468, 0.157);
    for (const k of [0, 1])
      block(foot, white, 0, 0.352 - k * 0.039, 0.04 + k * 0.149, 0.42, 0.073, 0.092, 0.034, 2);
    print(foot, side > 0 ? ']' : '[', 0, 0.104, 0.58, 0.65, 0.278, ink);
    const arm = group(torso, side * 0.745, 0.135, 0.347);
    arms.push(arm);
    sphere(arm, dark, 0, 0, 0, 0.238);
    block(arm, coat, side * 0.083, -0.163, 0, 0.478, 0.525, 0.591, 0.205);
    const wrist = group(arm, side * 0.095, -0.436, 0.055);
    wrists.push(wrist);
    rods.push(disc(arm, steel, 0, -0.32, 0, 0.125, 1, 'y'));
    const elbow = group(arm, 0, 0, 0);
    elbows.push(elbow);
    disc(elbow, steel, 0, 0, 0, 0.099, 1, 'y');
    sphere(elbow, navy, 0, 0, 0, 0.174);
    sphere(elbow, accent, 0, 0, 0.091, 0.116);
    wrist.rotation.x = -0.52;
    disc(wrist, dark, 0, 0, 0, 0.19, 0.29, 'y');
    disc(wrist, steel, 0, -0.08, 0, 0.2, 0.094, 'y');
    disc(wrist, badges & 2 && side === 1 ? gold : accent, 0, -0.146, 0, 0.235, 0.102, 'y');
    const glove = group(wrist, 0, -0.355, 0.01);
    gloves.push(glove);
    sphere(glove, white, 0, 0, 0, 0.249, 0.247, 0.231);
    for (let j = -1; j < 2; j++) {
      const digit = block(glove, white, 0, -0.18 + 0.04 * abs(j), j * 0.137, 0.325, 0.34, 0.163, 0.081, 3);
      digit.rotation.x = -j * 0.2;
    }
    sphere(glove, white, side * 0.115, 0.014, 0.18, 0.151, 0.159, 0.128);
  }
  // Curved data cable. A tiny plug bobs behind the toy.
  const tail = group(torso, 0, -0.1, -0.41);
  wire(
    tail,
    navy,
    [
      [0, 0, 0],
      [0.02, -0.24, -0.69],
      [1.31, -0.35, -0.91],
      [1.84, 0.16, -0.79],
      [1.979, 0.89, -0.49],
    ],
    0.065,
  );
  const plug = group(tail, 1.985, 0.89, -0.49);
  plug.rotation.z = -0.32;
  block(plug, accent, 0, 0.124, 0, 0.36, 0.443, 0.278, 0.088);
  block(plug, steel, 0, 0.412, 0, 0.245, 0.234, 0.158, 0.038);
  block(plug, dark, 0, 0.511, 0, 0.154, 0.069, 0.079, 0.027);
  print(plug, '+', 0, 0.135, 0.144, 0.429, 0.219, cream);
  // Reveal the switch stem, screen backplane and LED socket as the lids lift.
  // Leave these out of the closed model to preserve the original silhouette.
  const sockets = group(helmet, 0, 0, 0);
  const connector = group(torso, 0, -0.052, 0.668);
  block(sockets, accent, 0, 1.31, -0.05, 0.45, 0.26, 0.37, 0.043, 2);
  block(sockets, dark, 0, 0, 0.9, 2.22, 1.46, 0.087, 0.041, 2);
  block(connector, dark, 0, 0, 0, 0.58, 0.22, 0.06, 0.03, 2);
  const copper = mat('#ffb768', 0.62);
  for (const side of [-1, 1]) {
    disc(sockets, steel, side * 0.89, 0.49, 0.983, 0.077, 0.1);
    disc(sockets, steel, side * 0.89, -0.49, 0.983, 0.077, 0.1);
    for (let j = -2; j <= 2; j++)
      block(sockets, copper, side * 0.79, j * 0.125, 0.95, 0.34, 0.058, 0.047, 0.013, 1);
    disc(connector, copper, side * 0.14, 0, 0.09, 0.048, 0.19);
  }
  return {
    root,
    torso,
    head,
    key,
    legs,
    arms,
    ears,
    gloves,
    wrists,
    rods,
    elbows,
    tail,
    face,
    panel,
    leds,
    visor,
    display,
    plug,
    sockets,
    connector,
  };
}
function createStudio() {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', {
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });
  if (!context) throw new Error('Keykin needs WebGL 2.');
  // Every consumer copies the frame into its own 2D canvas synchronously.
  const gl = new T.WebGLRenderer({ canvas, context, alpha: true });
  gl.setClearColor(0, 0);
  // w and h are already backing-store pixels (capped by the live canvas).
  // A second DPR multiplier would also change film and portrait dimensions.
  gl.setPixelRatio(1);
  // Keep the near plane far enough out for the thin LED lenses to resolve
  // against their plate even on a 16-bit mobile depth buffer.
  const world = new T.Scene(),
    camera = new T.PerspectiveCamera(35, 1, 0.5, 100);
  // Only the outer frame moves through the room. Rig motion and the IK
  // targets below it always use the original, unscaled toy coordinates.
  const platform = new T.Group(),
    rig = new T.Scene();
  platform.matrixAutoUpdate = false;
  platform.add(rig);
  world.add(platform);
  let ground: ReturnType<typeof createGround> | undefined;
  function floor() {
    if (!ground) {
      ground = createGround();
      platform.add(ground.root);
    }
    return ground;
  }
  const units = new T.Vector3(),
    eyeOffset = new T.Vector3(),
    normal = new T.Vector3();
  const desk = deskReflection();
  world.add(desk);
  let portal: ReturnType<typeof createPortal> | undefined;
  let cover: T.Group | undefined, blueprint: ReturnType<typeof createBlueprint> | undefined;
  const shadowTex = document.createElement('canvas');
  shadowTex.width = shadowTex.height = 192;
  const b = context2d(shadowTex),
    g = b.createRadialGradient(96, 96, 0, 96, 96, 96);
  g.addColorStop(0, '#3a190f');
  g.addColorStop(0.3, '#301215a2');
  g.addColorStop(0.71, '#380f1e25');
  g.addColorStop(1, '#29172200');
  b.fillStyle = g;
  b.fillRect(0, 0, 192, 192);
  const tex = new T.CanvasTexture(shadowTex);
  tex.colorSpace = T.SRGBColorSpace;
  const contact: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>[] = [];
  for (let i = 0; i < 3; i++) {
    const sh = new T.Mesh(
      new T.PlaneGeometry(1, 1),
      new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.36 }),
    );
    sh.rotation.x = -PI / 2;
    platform.add(sh);
    contact.push(sh);
  }
  const particle = new T.Object3D();
  const mats = [red, blue, '#ffbf17', '#fff7d7', '#61d7ff'].map((col) => mat(col, 0.39));
  const bits = rounded(0.18, 0.33, 0.06, 1, 0.025);
  // Keep every particle and its trajectory, batching by paint instead of
  // issuing 68 draw calls. No per-frame allocations or stale bounds.
  const debris = mats.map((paint) => {
    const mesh = new T.InstancedMesh(bits, paint, Math.ceil(68 / mats.length));
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled = false;
    world.add(mesh);
    return mesh;
  });
  let actor: Toy | undefined, identity: string | undefined;
  const resident = new Map<string, Toy>();
  let suspended = false;
  const life = new AbortController();
  function evict(id: string, model: Toy) {
    model.root.removeFromParent();
    if (model === actor) {
      actor = undefined;
      identity = undefined;
    }
    resident.delete(id);
    disposeMeshes(model.root);
    gl.renderLists.dispose();
  }
  function trim(keep?: string) {
    for (const [id, model] of resident) if (id !== keep) evict(id, model);
  }
  function releaseInspection() {
    if (!blueprint) return;
    blueprint.dispose();
    blueprint = undefined;
    gl.renderLists.dispose();
  }
  function dispose() {
    if (life.signal.aborted) return;
    life.abort();
    // The session end event restores Three's framebuffer and can restart
    // its desktop RAF. Retire this renderer only after that handoff.
    if (gl.xr?.getSession()) gl.xr.addEventListener('sessionend', release);
    else release();
  }
  function release() {
    gl.xr?.removeEventListener('sessionend', release);
    trim();
    releaseInspection();
    if (!suspended) disposeMeshes(world);
    gl.dispose();
    canvas.width = canvas.height = 1;
  }

  // Three installs its own recovery handlers first. Detach the old GPU
  // listeners before it rebuilds the context. The retained world meshes and
  // shadow canvas upload again on first use, without creating a new renderer.
  canvas.addEventListener(
    'webglcontextlost',
    (event) => {
      event.preventDefault();
      suspended = true;
      trim();
      releaseInspection();
      disposeMeshes(world);
      window.dispatchEvent(new Event('kin:contextlost'));
    },
    { signal: life.signal },
  );
  canvas.addEventListener(
    'webglcontextrestored',
    () => {
      suspended = false;
      window.dispatchEvent(new Event('kin:contextrestored'));
    },
    { signal: life.signal },
  );

  function render(spec: Kin, opt: KinViewOptions = {}, placement?: T.Matrix4) {
    if (suspended) return gl.domElement;
    const { play } = opt;
    platform.matrix.identity();
    platform.visible = rig.visible = true;
    rig.position.y = 0;
    if (ground) ground.root.visible = false;
    const {
      w = 800,
      h = 800,
      t = 0,
      yaw = 0,
      pitch = 0,
      film = false,
      mode = 0,
      age = 22,
      look = 0,
      tilt = 0,
      pose = false,
    } = opt;
    const key = modelKey(spec);
    if (!actor || identity !== key) {
      if (opt.live) trim(key);
      actor?.root.removeFromParent();
      if (!resident.has(key) && resident.size >= 2) {
        // A duo alternates between two cached models. Evict the oldest on a miss.
        for (const [id, model] of resident) {
          evict(id, model);
          break;
        }
      }
      actor = resident.get(key) ?? buildToy(spec);
      resident.set(key, actor);
      rig.add(actor.root);
      identity = key;
    }
    const { root, torso, head, key: top, legs, arms, ears, tail, face } = actor;
    const studioView = opt.live && !opt.launch && !film && !pose && !opt.avatar;
    const split = studioView ? clamp(opt.exploded ?? 0) : 0;
    const night = opt.live ? clamp(opt.night ?? 0) : 0;
    const hour = opt.hour;
    lighting.keyTint.value.set(1, 1, 1);
    if (hour !== undefined) {
      if (hour >= 5 && hour < 12) lighting.keyTint.value.set(1.07, 1.025, 0.94);
      if (hour >= 12 && hour < 17) lighting.keyTint.value.set(1.03, 0.974, 1.075);
      if (hour >= 17 && hour < 20) lighting.keyTint.value.set(1.18, 0.91, 0.72);
    }
    if (!placement && (gl.domElement.width !== w || gl.domElement.height !== h)) gl.setSize(w, h, false);
    let rhythm = opt.bpm ? opt.bpm / 120 : spec.tempo || 1,
      beat = t * TAU * 2,
      phase = (opt.musicTime === undefined ? beat : opt.musicTime * TAU * 2) * rhythm;
    let spin = play ? 0 : -0.33,
      y = 0,
      roll = 0.035,
      bow = 0.008,
      nod = 0.055 * sin(t * 2.7),
      jump = 0,
      stride = 0,
      press = 0,
      mood = 0;
    let wave = 0.14 + 0.074 * cos(t * 2.3),
      waveL = 0.03,
      smile = 1,
      awake = 1,
      burst = -1;
    let distance = 8.62,
      aim = 2.13,
      aimX = 0,
      up = 1.49,
      lens = 35,
      offsetY = 0,
      bank = 0;
    let stretch = 1,
      reach = 0,
      knock = 0;
    if (film || pose) {
      if (t < 2.5) {
        const pending = 1 - smooth(t / 2.49);
        spin = -0.07 * pending;
        distance = 5.72 + pending * 0.82;
        aim = 2.74;
        up = 0.17;
        roll = 0;
        const k = t < 1.25 ? t - 0.62 : t - 1.28;
        press = k < 0 ? 0 : Math.exp(-13 * k);
        jump = -press * 0.05;
        awake = t < 0.61 ? 0.06 : t < 1.28 ? 0.4 : 0.46 + 0.42 * smooth((t - 1.28) / 1.12);
        offsetY = 0.015;
      } else if (t < 6) {
        const v = (t - 2.5) / 3.5;
        distance = 5.24 + v * 1.89;
        aim = 3.63 - 0.58 * v;
        up = 3.64 - 1.91 * v;
        spin = -0.69 + 1.21 * v;
        roll = 0.03;
        press = pow(0.5 + 0.5 * cos(beat), 4);
        offsetY = 0.048;
        awake = 0.92;
        mood = t > 5.35 ? 1 : 0;
        if (t > 5.7) {
          jump = -0.22 * smooth((t - 5.7) / 0.3);
          bow = 0.09;
        }
      } else if (t < 9) {
        const v = (t - 6) / 3;
        distance = 13.7 + 1.5 * v;
        aim = 2.25;
        up = 1.41;
        offsetY = 0.051;
        spin = -0.36 + TAU * pop((t - 6) / 1.02) + 0.3 * sin(v * 4);
        wave = 1.68 + 0.6 * sin(beat);
        waveL = 1.35 + 0.4 * cos(beat);
        mood = t < 7 ? 2 : 0;
        jump = 0.68 * max(0, sin((t - 6) * PI)) + 0.125 * abs(sin(beat * 0.5));
        burst = t - 6;
        stride = 0.53 * cos(beat);
      } else if (t < 12) {
        const v = (t - 9) / 3;
        distance = 14.46;
        aim = 2.25;
        up = 0.3;
        offsetY = 0.041;
        stride = sin(phase) * 0.88;
        wave = 1.16 + 0.69 * cos(phase);
        waveL = 1.16 - 0.69 * cos(phase);
        spin = -0.4 + 0.89 * v + 0.26 * sin(phase);
        roll = 0.173 * cos(phase);
        jump = 0.17 * abs(sin(phase));
        mood = t > 10.8 ? 1 : 0;
        bank = 0.065 * sin(beat * 0.5);
      } else if (t < 14.5) {
        const v = (t - 12) / 2.5;
        distance = 12.11 + 1.98 * sin(v * PI);
        up = -0.84;
        aim = 2.26;
        offsetY = 0.054;
        spin = -0.79 + 0.86 * v;
        roll = -0.235 + 0.12 * sin(beat * 0.5);
        bow = 0.26;
        wave = 2.48;
        waveL = 0.94;
        jump = 0.34 + 0.14 * cos(beat * 0.5);
        stride = 0.7;
        burst = t - 12;
        mood = 2;
        bank = 0.13 * (0.5 - v);
      } else {
        const u = t - 14.5,
          j = pop(u / 0.88);
        distance = 14.2 + 2.6 * (1 - j);
        aim = 2.24;
        up = 1.34;
        offsetY = 0.005;
        spin = -0.37 - TAU * (1 - j) + 0.09 * sin(u * 2) + yaw * 0.16;
        wave = 0.79 + 0.22 * sin(beat * 0.78);
        waveL = 0.25;
        roll = -0.083 + 0.043 * sin(beat * 0.65);
        jump = 0.35 * abs(sin(u * 7)) * Math.exp(-1.8 * u);
        mood = u > 0.87 && u < 1.66 ? 3 : u > 2.6 ? 1 : 0;
        burst = u;
        if (pose) {
          spin = -0.36;
          roll = -0.057;
          wave = 0.77;
          mood = 0;
          burst = -1;
        }
      }
    } else {
      const wobble = max(0, 1 - age / 1.62);
      spin += yaw + 0.09 * sin(1.58 * t);
      roll = 0.051 * sin(t * 2.35) - 0.06;
      bow = pitch;
      jump = 0.04 + 0.028 * sin(t * 2.78);
      wave = 0.71 + 0.17 * sin(phase * 0.52);
      if (opt.launch && mode !== 4) {
        spin = yaw - 0.28 + 0.065 * sin(1.69 * t);
        roll = -0.115 + 0.055 * sin(t * 2.35);
        bow = pitch - 0.05;
        wave = 0.62 + 0.18 * sin(phase * 0.52);
        waveL = 0.62 + 0.18 * cos(phase * 0.26);
        stride = 0.64 + 0.1 * sin(t * 2.5);
        distance = 9.54;
        up = 1.26;
        aim = 2.21;
        jump = 0.18 + 0.09 * sin(t * 2.8);
        nod += 0.055;
      }
      // Retain the same framing through each action. Fade only the
      // displacement, never the angle of a completed turn or the BPM.
      const weight = opt.live ? smooth(age / 0.16) * smooth(((mode === 3 ? 3 : 1.62) - age) / 0.32) : 1;
      if (mode === 1 && age < 1.62) {
        press = Math.exp(-8 * age);
        jump += 0.6 * Math.max(0, sin(age * 5.6)) * (1 - age / 1.62);
        roll += wobble * sin(11 * age) * 0.16;
        waveL += (1.52 * wobble - waveL) * weight;
        wave += 0.51 * sin(age * 15) * wobble;
        mood = age < 0.9 ? 3 : 2;
        burst = age;
      }
      if (mode === 2 && age < 1.62) {
        if (opt.live) {
          // Anticipation, fast rotation, then a soft brake at exactly one turn.
          spin += TAU * smooth((age - 0.1) / 0.95);
          stretch +=
            0.19 * sin(PI * smooth((age - 0.1) / 0.95)) -
            0.12 * sin(PI * clamp(age / 0.23)) -
            0.09 * sin(PI * clamp((age - 0.9) / 0.33));
        } else spin += TAU * pop(age / 1.45);
        waveL += (1.42 - waveL) * weight;
        wave += (1.42 - wave) * weight;
        jump += 0.37 * sin((PI * age) / 1.62);
        mood = 1;
        stride += (0.45 - stride) * weight;
      }
      if (mode === 4) {
        stride = 0.87;
        wave = 2.28;
        waveL = 2.17;
        roll = -0.225;
        spin = -0.48;
        jump = 0.075;
        mood = 3;
        burst = 0.72;
        bow = 0.042;
        nod = 0.12;
      }
      if (mode === 3 && age < 3) {
        const dancePhase = opt.live ? age * TAU * 2 * rhythm : phase;
        stride += (0.82 * sin(dancePhase) - stride) * weight;
        waveL += (1.65 + 0.58 * cos(dancePhase) - waveL) * weight;
        wave += (1.65 - 0.58 * cos(dancePhase) - wave) * weight;
        roll += (0.23 * cos(dancePhase) - roll) * weight;
        jump += 0.19 * abs(sin(dancePhase)) * weight;
        mood = 2;
        burst = age;
      }
    }
    if (opt.live) {
      // Pose time is stepped by the caller. The orbit stays on the display clock.
      roll -= 0.085 * look;
      nod -= 0.075 * tilt;
      if (opt.tapAge !== undefined) {
        const a = opt.tapAge;
        reach = smooth(a / 0.5) * (1 - smooth((a - 0.92) / 0.64));
        knock = Math.exp(-((a - 0.67) ** 2) / 0.011);
        bow += 0.12 * reach;
        nod -= 0.16 * reach;
        roll -= 0.1 * reach;
        stride *= 1 - reach;
      }
      if (opt.swap !== undefined) {
        // The two rigs exchange offscreen. Release the spring, fall under
        // constant acceleration, then dissipate energy at the contact patch.
        const a = opt.swap,
          land = a - 0.75;
        if (a < 0.33) {
          const squeeze = sin(PI * clamp(a / 0.16));
          const lift = clamp((a - 0.11) / 0.22);
          stretch += 0.22 * lift - 0.21 * squeeze;
          jump += 7 * lift * (1.25 - 0.25 * lift);
        } else if (land < 0) {
          const fall = clamp((a - 0.33) / 0.42);
          jump += 7 * (1 - fall * fall);
          stretch += 0.15 * fall;
          roll += 0.24 * (1 - fall);
        } else {
          const decay = Math.exp(-6 * land);
          stretch -= 0.24 * decay * cos(22 * land);
          jump += 0.42 * decay * abs(sin(12 * land));
        }
      }
      // Leave room above the key in both live framings.
      distance = Math.max(distance, opt.launch ? 9.54 : 9.1);
      if (opt.dome) {
        const k = opt.dome;
        distance += (10.6 - distance) * k;
        aim += (2 - aim) * k;
        up += (1.2 - up) * k;
      }
    }
    const dancing = opt.live && mode === 3 && age < 3;
    const musicPhase = dancing ? age * TAU * 2 * rhythm : phase;
    const p = expression(spec, opt, t, musicPhase);
    if (opt.act && !mode) {
      const weight = opt.actWeight ?? 1;
      stride *= 1 - weight;
      jump *= 1 - weight;
      roll *= 1 - 0.65 * weight;
    }
    const seated = p.sit;
    roll += p.roll;
    bow += p.bow - seated * 0.18;
    nod += p.nod + seated * 0.19;
    wave += p.wave;
    waveL += p.left;
    stride += p.stride;
    stretch += p.stretch;
    press = max(press, p.press);
    jump += p.y - 0.44 * seated;
    spin += p.spin;
    reach = max(reach, opt.reach ?? 0);
    awake = opt.wake ?? min(awake, p.awake);
    if (p.mood >= 0) mood = p.mood;
    smile = p.smile;
    distance += p.hang * 0.78;
    const routine = opt.routine;
    let stance = 0,
      step = 0;
    if (routine) {
      const w = routine.energy;
      p.x += routine.x * w;
      jump += routine.y * w;
      spin += routine.turn * (Math.abs(routine.turn) > Math.PI ? 1 : w);
      stretch += routine.stretch * w;
      wave += routine.right * w;
      waveL += routine.left * w;
      roll += routine.lean * w;
      nod += routine.nod * w;
      stride += routine.stride * w;
      stance = routine.stance * w;
      step = routine.lift * w;
      // Leave room for the airborne key without changing the AR camera.
      if (!play) {
        distance = Math.max(distance, 9.9);
        aim = 2.28;
      }
      if (w > 0.6) mood = 2;
    }
    let lift = 0,
      gaze = 0;
    if (play) {
      if (placement) {
        // A phone above a table sees the keycap first. Lift the gaze and
        // pivot the head at the neck, without turning the feet to the viewer.
        eyeOffset.setFromMatrixPosition(placement).negate().add(gl.xr.getCamera().position);
        normal.setFromMatrixColumn(placement, 1);
        const height = eyeOffset.dot(normal) - 2.7 * METRES_PER_UNIT * play.scale;
        const range = eyeOffset.projectOnPlane(normal).length();
        gaze = smooth(Math.atan2(max(0, height), range) / 1.48);
        nod -= 0.82 * gaze;
      }
      // Start below the occluding surface and settle onto it. An independent
      // squat, ballistic arc and landing add a jump without moving the floor.
      const entry = play.entry;
      const emergence = smooth((entry - 0.08) / 0.62);
      lift = -4.9 * (1 - emergence) + 0.36 * sin(PI * clamp((entry - 0.58) / 0.36));
      stretch -= 0.09 * sin(PI * clamp((entry - 0.88) / 0.26));
      const a = play.jump;
      if (a >= 0 && a < 0.9) {
        const flight = clamp((a - 0.16) / 0.48);
        const arc = 4 * flight * (1 - flight);
        const squash = sin(PI * clamp(a / 0.16)) + sin(PI * clamp((a - 0.64) / 0.26));
        lift += 1.53 * arc;
        stretch += 0.08 * arc - 0.17 * squash;
        wave += arc;
        waveL += 1.4 * arc;
        stride += 0.39 * arc;
      }
      burst = -1;
    }
    if (opt.dome) {
      if (!cover) {
        cover = createDome();
        world.add(cover);
      }
      cover.visible = true;
      cover.scale.setScalar(1 + split * 0.42);
      cover.position.y = 6.8 * (1 - opt.dome) + p.shake;
    } else if (cover) cover.visible = false;
    const blink = 1 - 0.935 * pow(max(0, cos(t * 2.17 + 2.19)), 128);
    const uniforms = face.uniforms;
    uniforms.mood.value = mood;
    uniforms.blink.value = blink * p.eyes;
    uniforms.crossEyes.value = p.cross;
    uniforms.mouthType.value = p.mouth;
    uniforms.wake.value = awake;
    uniforms.happy.value = smile;
    uniforms.look.value = film ? 0.58 * sin(t * 3) : look + p.look;
    uniforms.tilt.value = tilt + p.tilt + 0.6 * gaze;
    const width = 1 / Math.sqrt(stretch);
    // Pull the camera back and turn the local +Z rails into a three-quarter
    // profile. Use absolute poses throughout; the cache also serves exports.
    spin -= split * (0.31 + 0.09 * sin(1.58 * t));
    distance += split * (14.1 + 4.2 * abs(pitch) + 5 * abs(stretch - 1) - distance);
    up += 1.13 * split;
    aim += split * (2.72 - aim);
    roll *= 1 - 0.76 * split;
    bow *= 1 - 0.32 * split;
    root.scale.set(width, stretch, width);
    root.position.set(p.x, jump, reach * 0.37 + p.z);
    root.rotation.set(bow, spin, roll * 0.24, 'YXZ');
    torso.rotation.set(0.036 * sin(t * 2.28), 0.03 * sin(phase * 0.24), roll * 0.53);
    torso.position.y = 1.172 + 0.024 * sin(phase * 0.17) - 0.056 * press;
    head.rotation.set(
      (nod + 0.025 * sin(phase)) * (1 - 0.6 * split) + press * 0.077,
      (look * 0.125 + 0.057 * sin(t * 1.79)) * (1 - 0.68 * split),
      roll * 0.6,
    );
    head.position.set(
      0.51 * split,
      1.54 + 0.7 * split,
      opt.act === 'glass' && (opt.actAge ?? 0) > 1.85 ? (opt.near ?? 0) * 0.28 : 0,
    );
    top.rotation.z = p.cap;
    top.position.y = 0.88 * split - 0.133 * press;
    actor.display.position.set(-1.32 * split, -0.27 * split, 1.96 * split);
    actor.display.rotation.y = 0.16 * split;
    actor.panel.position.set(-0.59 * split, -0.052 + 0.12 * split, 0.667 + 1.78 * split);
    actor.sockets.visible = actor.connector.visible = split > 0;
    actor.sockets.scale.setScalar(smooth(split / 0.44));
    actor.connector.scale.setScalar(smooth(split / 0.32));
    tail.position.set(0.68 * split, -0.1 - 0.47 * split, -0.41 - 0.85 * split);
    tail.rotation.set(0.26 * cos(t * 1.4), 0.09 * sin(t * 1.3) - 1.58 * p.tail, 0.11 * sin(phase * 0.41));
    for (let j = 0; j < 2; j++) {
      const sign = j * 2 - 1;
      const raised = max(0, sign * step);
      legs[j].position.set(sign * (0.453 + stance), 0.875 + raised, 0);
      legs[j].rotation.set(sign * stride - seated * 1.27, -0.15 * sign, sign * (0.095 + 0.09 * abs(stride)));
      arms[j].rotation.set(
        -0.5 + sign * stride * 0.42,
        -0.22 * sign,
        sign * (0.34 + (j === 1 ? wave : waveL)),
      );
      if (j === 1 && reach) {
        // Lift the glove in front of the visor. The wrist kicks out on contact.
        arms[j].rotation.x += (-1.85 - 0.28 * knock - arms[j].rotation.x) * reach;
        arms[j].rotation.z += (0.58 - arms[j].rotation.z) * reach;
      }
      actor.wrists[j].rotation.set(-0.52, 0, 0);
      actor.gloves[j].quaternion.identity();
      actor.wrists[j].position.set(sign * 0.095, -0.436, 0.055);
      actor.gloves[j].position.z = 0.01;
      actor.rods[j].visible = actor.elbows[j].visible = false;
      ears[j].rotation.x = 0.05 * cos(t * 2.64 + j);
      const sh = contact[j + 1],
        xx = sign * (0.53 + stance);
      sh.position.set((routine ? p.x : 0) + xx * cos(spin), -0.1 + j * 0.008, -xx * sin(spin) + 0.09);
      sh.scale.set(1.46 + abs(stride), 1.5, 1);
      sh.material.opacity =
        0.39 * (1 - raised * 2) * (1 - p.hang) * (1 - clamp(jump * 1.69)) * (1 - 0.52 * abs(stride));
    }
    contact[0].position.set(0.17 + (routine ? p.x : 0), -0.112, -0.13);
    contact[0].scale.set(5.19 * width, 2.8 * width, 1);
    contact[0].material.opacity = (1 - p.hang) * max(0, 0.31 - 0.13 * jump + 0.4 * (width - 1));
    for (const mesh of debris) mesh.count = 0;
    for (let i = 0; burst >= 0 && burst < 1.71 && i < 68; i++) {
      const o = particle,
        k = burst - (0.22 * ((i * 123) % 17)) / 17;
      if (k <= 0 || k >= 1.49) continue;
      const a = i * 2.399963,
        r = (1 + ((i * 13) % 23) / 12) * pop(k);
      o.position.set(cos(a) * r, 2.14 + sin(a) * r + 3.1 * k - 3.72 * k * k, sin(i * 32.61) * 1.62 - 0.36);
      o.rotation.set(a + 7 * k, 13 * k - i, 14 * k + i * 0.91);
      o.scale.setScalar((0.22 + (0.37 * (i % 6)) / 5) * (1 - smooth((k - 0.83) / 0.66)));
      o.updateMatrix();
      const mesh = debris[i % debris.length];
      mesh.setMatrixAt(mesh.count++, o.matrix);
    }
    for (const mesh of debris) {
      mesh.visible = mesh.count > 0;
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = true;
    }
    if (opt.avatar) {
      distance = 7;
      up = 1.25;
      aim = 2.97;
      roll = 0;
    }
    if (!placement) {
      // The explicit camera overlay uses screen coordinates. An off-axis
      // projection moves the Kin with the gesture without tipping it over.
      if (play) {
        aim = 2.1;
        const span = 0.42 * min(w / h, 1) * play.scale;
        const radius = 4.25 / (2 * span * Math.tan((lens * PI) / 360));
        up = radius * sin(0.18);
        distance = radius * cos(0.18);
      }
      camera.aspect = w / h;
      camera.near = play ? distance * 0.25 : 0.5;
      camera.far = play ? distance + 10 : 100;
      camera.position.set(0, aim + up, distance);
      camera.lookAt(aimX, aim, 0);
      camera.rotateZ(bank);
      camera.fov = lens;
      camera.clearViewOffset();
      if (play) camera.setViewOffset(w, h, (0.5 - play.x) * w, (0.5 - play.y) * h, w, h);
      else if (offsetY) camera.setViewOffset(w, h, 0, offsetY * h, w, h);
      camera.updateProjectionMatrix();
    }
    if (p.contacts.length) {
      camera.updateMatrixWorld();
      for (const target of p.contacts) {
        const j = target.hand < 0 ? 0 : 1;
        reachFor(target, camera, arms[j], actor.wrists[j], actor.rods[j], actor.gloves[j], actor.elbows[j]);
        if (opt.act === 'pet') {
          // Lift the digits and turn the palm to camera as the arm extends.
          const palm = new T.Quaternion().setFromEuler(new T.Euler(PI, (target.hand * PI) / 2, 0, 'YXZ'));
          const local = actor.wrists[j].getWorldQuaternion(new T.Quaternion()).invert().multiply(palm);
          actor.gloves[j].quaternion.slerp(local, target.weight);
        }
      }
    }
    if (portal) portal.root.visible = !!opt.card;
    for (const sh of contact) sh.visible = !opt.card;
    if (play) {
      rig.position.y = lift;
      platform.matrix.makeRotationY(play.yaw);
      if (placement)
        platform.matrix.premultiply(placement).scale(units.setScalar(METRES_PER_UNIT * play.scale));
      floor().show(play.entry, vec(inks[spec.tone]));
      for (const sh of contact) {
        sh.position.y = 0;
        sh.material.opacity *= smooth((play.entry - 0.58) / 0.38) / (1 + 2.5 * max(0, lift));
      }
    }
    if (opt.card) {
      if (!portal) {
        portal = createPortal();
        world.add(portal.root);
      }
      portal.apply(opt.card, camera, t, vec(inks[spec.tone]));
    }
    const chest = opt.scan?.part === 'chest';
    const cycle = chest ? opt.scan!.age * 2 * rhythm : musicPhase / TAU;
    // The brief emotional pulse never changes the reference tempo.
    for (const [i, lamp] of actor.leds.entries()) {
      const offset = chest || mode === 3 ? 0 : spec.led * (i + 1) * 0.086;
      const flash = Math.pow(max(0, cos((cycle - offset) * TAU)), 4);
      lamp.tint.copy(lamp.base).multiplyScalar(0.58 + (0.58 + p.heart) * flash);
    }
    desk.visible = night > 0;
    setExposure(night, actor.visor, actor.leds, uniforms.lamp.value, mood > 2.5, blink, look, tilt);
    if (opt.inspect) {
      blueprint ??= createBlueprint(gl);
      uniforms.inspectFace.value = 1;
      try {
        blueprint.draw(rig, camera, opt.inspect, face, opt.scan?.economy);
      } finally {
        uniforms.inspectFace.value = 0;
      }
    }
    gl.render(world, camera);
    if (opt.anatomy) {
      const points: BodyPoint[] = [];
      const project = (part: BodyRegion, object: T.Object3D, x: number, y: number, z: number, side = 0) => {
        const v = new T.Vector3(x, y, z).applyMatrix4(object.matrixWorld).project(camera);
        points.push({ part, side, x: (v.x + 1) / 2, y: (1 - v.y) / 2, z: v.z });
      };
      project('head', top, 0, 0.21, 0.38);
      for (const sign of [-1, 1]) {
        const j = sign < 0 ? 0 : 1;
        project(
          'eyes',
          actor.visor,
          sign * (0.477 - p.cross) + 0.09 * uniforms.look.value,
          0.083 + 0.06 * uniforms.tilt.value,
          0.51,
          sign,
        );
        project('arms', actor.gloves[j], 0, 0, 0, sign);
        project('legs', legs[j], 0, -0.48, 0.24, sign);
      }
      project('chest', actor.panel, 0, 0.072, 0.062);
      project('belly', torso, 0, -0.39, 0.59);
      project('usb', actor.plug, 0, 0.17, 0.13);
      opt.anatomy(points, cycle);
    }
    if (studioView && opt.callouts) {
      const anchor = (part: T.Object3D, x: number, y: number, z: number) => {
        const p = new T.Vector3(x, y, z).applyMatrix4(part.matrixWorld).project(camera);
        return { x: (p.x + 1) / 2, y: (1 - p.y) / 2 };
      };
      opt.callouts({
        key: anchor(top, -0.5, 0.3, 0.45),
        visor: anchor(actor.visor, -0.48, 0.3, 0.52),
        leds: anchor(actor.panel, -0.29, 0, 0.05),
        tail: anchor(actor.plug, 0.11, 0.22, 0.1),
        foot: anchor(legs[1], 0.28, -0.56, 0.48),
      });
    }
    if (opt.contactPoint) {
      const p = actor.gloves[1].getWorldPosition(new T.Vector3()).project(camera);
      opt.contactPoint((p.x + 1) / 2, (1 - p.y) / 2);
    }
    return gl.domElement;
  }
  function startSpace(session: XRSession, k: Kin, controls: SpaceControls) {
    const tint = vec(inks[k.tone]);
    camera.near = 0.04;
    camera.far = 40;
    desk.visible = false;
    if (portal) portal.root.visible = false;
    if (cover) cover.visible = false;
    for (const mesh of debris) mesh.visible = false;
    return runSpace(gl, session, controls, (time, phase, matrix) => {
      if (phase === 'placed') {
        render(k, controls.sample(time), matrix);
        return;
      }
      rig.visible = false;
      for (const sh of contact) sh.visible = false;
      platform.visible = phase === 'ready';
      platform.matrix.copy(matrix).scale(units.setScalar(METRES_PER_UNIT));
      floor().show(-1, tint);
      gl.render(world, camera);
    });
  }
  return { render, dispose, trim, releaseInspection, startSpace };
}
window.kinSymbol = (key) => ['>_', '{ }', '/ /', '+ +', '< >', '*'][key];
let studio: ReturnType<typeof createStudio> | undefined;
// A film or modal can be the first 3D interaction, before the stage starts.
window.prepareKin = () => {
  studio ??= createStudio();
};
window.kinView = (spec, options) => (studio ??= createStudio()).render(spec, options);
window.startKinSpace = async (session, k, controls) => {
  if (!controls.signal.aborted) await (studio ??= createStudio()).startSpace(session, k, controls);
};
window.trimKinCache = (keep) => studio?.trim(modelKey(keep));
window.releaseKinInspection = () => studio?.releaseInspection();
// The command-line film also loads this engine without the studio UI.
window.addEventListener('pagehide', (event) => {
  if (!event.persisted) window.disposeKin();
});
window.disposeKin = () => {
  const current = studio;
  studio = undefined;
  current?.dispose();
};
