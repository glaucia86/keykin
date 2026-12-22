// The rig uses custom shaders. Share one set of world-space point emitters
// with the paint, floating pieces and desk instead of a second render pass.
import * as T from 'three';

const sources = Array.from({ length: 8 }, () => new T.Vector3());
const colors = Array.from({ length: 8 }, () => new T.Vector3());
// The last three lights are the mint, periwinkle and rose keys at the
// front of the desk. Positions are fixed while the toy turns over them.
for (let i = 0; i < 3; i++) sources[i + 5].set((i - 1) * 1.68, 0.21, 0.96);
colors[5].set(0.36, 0.95, 0.88);
colors[6].set(0.62, 0.66, 1);
colors[7].set(1, 0.61, 0.82);

export const lighting = {
  night: { value: 0 },
  keyTint: { value: new T.Vector3(1, 1, 1) },
  sources: { value: sources },
  tints: { value: colors },
};

export function setExposure(
  night: number,
  visor: T.Object3D,
  leds: { lens: T.Object3D; tint: T.Vector3 }[],
  lamp: T.Vector3,
  hearts: boolean,
  blink: number,
  look: number,
  tilt: number,
) {
  lighting.night.value = night;
  if (!night) return;
  for (let i = 0; i < 2; i++) {
    visor.localToWorld(sources[i].set((i ? 0.477 : -0.477) + 0.09 * look, 0.083 + 0.06 * tilt, 0.66));
    if (hearts) colors[i].set(1, 0.16, 0.32);
    else colors[i].copy(lamp).multiplyScalar(0.38 + 0.62 * blink);
  }
  for (const [i, { lens, tint }] of leds.entries()) {
    lens.localToWorld(sources[i + 2].set(0, 0, 0.11));
    colors[i + 2].copy(tint);
  }
}

const uniforms = `
  uniform float night;
  uniform vec3 keyTint;
  uniform vec3 sources[8],tints[8];
`;

export const lightShader =
  uniforms +
  `
vec3 lateLight(vec3 rgb,vec3 n,vec3 r,vec3 v,float rim) {
  // A blue overhead fill and a warm rear edge keep the silhouette readable.
  vec3 lit=rgb*vec3(.42,.49,.67);
  lit+=rim*mix(vec3(.15,.45,.65),vec3(.63,.22,.52),smoothstep(-.45,.45,n.x));
  // Convert the surface once, independent of the number of emitters.
  vec3 surface=cameraPosition-v*mat3(viewMatrix);
  vec3 normalWorld=n*mat3(viewMatrix);
  vec3 reflectionWorld=r*mat3(viewMatrix);
  for(int i=0;i<8;i++){
    vec3 delta=sources[i]-surface;
    float d2=dot(delta,delta);
    vec3 light=delta*inversesqrt(.0001+d2);
    float diffuse=max(.0,dot(light,normalWorld));
    float glint=pow(max(.0,dot(light,reflectionWorld)),22.);
    float power=i<2 ? .42/(1.+1.75*d2) : i<5 ? .62/(1.+32.*d2) : .37/(1.+1.6*d2);
    float spill=i>=2 && i<5 ? .57 : .16;
    lit+=power*tints[i]*(rgb*(.12+.82*diffuse)+.6*glint+spill*diffuse);
  }
  return mix(rgb,lit,night);
}
`;

// A translucent, depth-tested plane allows the CSS backdrop to show through.
// The highlights are stretched along the view axis like brushed desk lacquer.
export function deskReflection() {
  const plane = new T.Mesh(
    new T.PlaneGeometry(9, 8),
    new T.ShaderMaterial({
      uniforms: lighting,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        varying vec3 desk;
        varying vec3 clip;
        void main(){
          vec4 world=modelMatrix*vec4(position,1.);
          desk=world.xyz;
          gl_Position=projectionMatrix*viewMatrix*world;
          clip=gl_Position.xyw;
        }`,
      fragmentShader:
        uniforms +
        `
        varying vec3 desk;
        varying vec3 clip;
        void main(){
          vec3 glow=vec3(0.);
          float weight=0.;
          for(int i=0;i<8;i++){
            vec3 delta=sources[i]-desk;
            float h=max(.12,delta.y);
            vec2 d=delta.xz*vec2(1.,.67);
            float width=i<2 ? 1.8 : i<5 ? .18 : .64;
            float power=i<2 ? .32 : i<5 ? .14 : .36;
            float a=power*exp(-dot(d,d)/width)/(1.+.24*h*h);
            glow+=tints[i]*a;
            weight+=a;
          }
          vec2 edge=1.-abs(clip.xy/clip.z);
          float fade=smoothstep(0.,.14,min(edge.x,edge.y));
          gl_FragColor=vec4(glow/max(.001,weight),night*fade*min(weight,.66));
        }`,
    }),
  );
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = -0.125;
  plane.renderOrder = -1;
  return plane;
}
