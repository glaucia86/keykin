// Keykin • procedural toy and camera rig. All materials and motion are generated locally.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
const {sin,cos,PI,abs,floor,pow,min,max}=Math,TAU=PI*2;
const clamp=n=>max(0,min(n,1)),smooth=x=>(x=clamp(x),x*x*(3-2*x)),pop=x=>1-(1-clamp(x))**4;
const vertex=`
varying vec3 N,P,V;varying vec2 U;
void main(){
 vec4 v=modelViewMatrix*vec4(position,1.);
 V=-v.xyz; N=normalMatrix*normal;P=position;U=uv;
 gl_Position=projectionMatrix*v;
}`;
const pixel=`
uniform vec3 paint;
uniform float finish,gloss,kind,clockT,wake,blink,mood,style,look,happy,tilt;
uniform vec3 lamp;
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
 vec2 e=q-vec2(.477,.083);
 float b=blink;
 float eye=box(e,vec2(.118+.025*style,.247*b),min(.116,.235*b));
 if(style>1.5)eye=box(e,vec2(.147,.206*b),.048);
 if(mood>1.5)eye=min(line(e,vec2(-.121,-.04),vec2(0,.082)),line(e,vec2(0,.082),vec2(.121,-.04)))-.059;
 if(mood>.5 && mood<1.5&&left)eye=min(line(e,vec2(.128,.101),vec2(-.033,0.)),line(e,vec2(-.033,0.),vec2(.128,-.092)))-.041;
 if(mood>2.5){
  vec2 h=e/.3;h.y+=.01;
  eye=(length(h*vec2(1.14,1.)-vec2(0.,sqrt(abs(h.x))*.55))-.59)*.3;
 }
 float mouth=line(q,vec2(0.,-.228),vec2(.09,-.223))-.022;
 if(happy>.24){mouth=max(abs(length(vec2(q.x,q.y+.128))-.148)-.029,q.y+.146);}
 if(wake<.25) return box(q-vec2(.46,0.),vec2(.148,.025),.022);
 if(wake<.9) return min(box(q-vec2(.46,0.),vec2(.143,.026),.02),box(p-vec2(-.57+.57*wake,-.29),vec2(.54*wake,.024),.014));
 return min(eye,mouth);
}
void main(){
 vec3 n=normalize(N),v=normalize(V);
 vec3 r=reflect(-v,n);
 float rim=pow(1.-abs(dot(n,v)),3.);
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
 if(kind==1.){
  rgb=vec3(.042,.057,.114)+vec3(.087,.097,.108)*smoothstep(-.86,.85,r.y);
  float a=box(vec2(r.x+.48,r.y-.57)*vec2(.68,1.),vec2(.22,.215),.09);
  float bounce=1.-smoothstep(-.025,.032,a);
  rgb+=vec3(.43,.45,.47)*bounce*(.48+.5*smoothstep(.42,.68,r.y));
  rgb+=vec3(.22,.25,.29)*smoothstep(.85,.985,-r.x)*smoothstep(-.64,.46,r.y);
  rgb+=.29*top+.26*edge+.29*rim;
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
  }
 }
 if(kind==2.){
  rgb=vec3(.25,.248,.27)+.4*(r.y+.25)+.38*top+.29*edge+rim*.3;
  rgb+=.45*smoothstep(.08,.12,-r.y)*(1.-smoothstep(.12,.55,-r.y));
 }
 if(kind==3.)rgb=paint;
 gl_FragColor=vec4(rgb,1.);
}`;
function vec(hex){const a=parseInt(hex.slice(1),16);return new T.Vector3((a>>16)/255,(a>>8&255)/255,(a&255)/255)}
const inks=['#ffb80e','#5866ff','#ff6b80','#68d39f','#ff6234','#bd91ff','#c1e84d','#f0eee2'];
const mints=['#82f9ff','#ffb26a','#fff07c','#81ffb4','#ffa5ec','#fcfcf9'];
const ink='#242539',rubber='#181933',cream='#fff7e6',cloud='#e4e1d7',blue='#343dff',red='#ff432e';
function mat(color,f=.42,n=32,kind=0){
 const uniforms={paint:{value:vec(color)},finish:{value:f},gloss:{value:n},kind:{value:kind},lamp:{value:vec('#8ffcff')}};
 for(const id of ['blink','clockT','mood','wake','look','happy','tilt','style'])uniforms[id]={value:0};
 return new T.ShaderMaterial({uniforms,vertexShader:vertex,fragmentShader:pixel});
}
function buildToy(spec){
 const root=new T.Group();const pieces=[];
 function add(g,parent,x=0,y=0,z=0){parent.add(g);g.position.set(x,y,z);return g}
 function group(parent,x,y,z){return add(new T.Group(),parent,x,y,z)}
 function mesh(parent,geo,mat,x,y,z){let o=new T.Mesh(geo,mat);pieces.push(o);return add(o,parent,x,y,z)}
 function block(parent,m,x,y,z,w,h,d,r=0.08,q=4){
  return mesh(parent,new RoundedBoxGeometry(w,h,d,q,min(r,w/2,h/2,d/2)),m,x,y,z)
 }
 function sphere(parent,m,x,y,z,a,b=a,c=a){
  const o=mesh(parent,new T.SphereGeometry(1,24,16),m,x,y,z);o.scale.set(a,b,c);return o
 }
 function disc(parent,m,x,y,z,r,h,axis='z'){
  const o=mesh(parent,new T.CylinderGeometry(r,r,h,36),m,x,y,z);
  if(axis==='x')o.rotation.z=PI/2;
  if(axis==='z')o.rotation.x=PI/2;
  return o
 }
 function wire(parent,m,pts,r){
  const path=new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p)));
  return mesh(parent,new T.TubeGeometry(path,16,r,8,false),m,0,0,0)
 }
 function print(parent,txt,x,y,z,w,h,color,rot=0,fill=''){
  const c=document.createElement('canvas');c.width=384;c.height=192;const ctx=c.getContext('2d');
  if(fill){ctx.fillStyle=fill;ctx.fillRect(0,0,384,192)}
  ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 136px sans-serif';ctx.fillText(txt,192,106,350);
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
  const o=mesh(parent,new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false}),x,y,z);
  o.rotation.x=rot;return o
 }
 const paint=mat(inks[spec.tone],.52,42),white=mat(cream,.34),sole=mat(cloud,.4),navy=mat(ink,.27),dark=mat(rubber,.12),steel=mat(cream,.71,21,2),accent=mat(spec.tone===1?red:blue,.39),button=mat(red,.41);
 const face=mat('#0c0b17',.4,71,1);
 face.uniforms.lamp.value=vec(mints[spec.led]);
 face.uniforms.style.value=spec.eye;
 const torso=group(root,0,1.16,0),head=group(torso,0,1.54,0);
 const coat=spec.coat%2?paint:white;
 block(torso,dark,0,.18,0,1.13,1.22,1.01,.38);
 block(torso,coat,0,-.005,.055,1.51,1.07,1.23,.37,6);
 block(torso,navy,0,.43,0,1.32,.22,1.095,.1);
 block(torso,steel,0,.58,0,1.1,.16,.96,.08);
 // Activity lamps on the chest are ornamental. The three widths encode input, cache and output.
 block(torso,navy,0,-.052,.667,.82,.375,.086,.043);
 const mix=spec.mix||[.48,.3,.22];
 let cursor=-.326;
 for(let i=0;i<3;i++){
  const w=.098+.32*mix[i];block(torso,mat([mints[spec.led],cream,'#ff8151'][i],0,9,3),cursor+w/2,-.052,.714,w,.102,.015,.007,1);
  cursor+=w+.022
 }
 // Head shell, compressed rubber seam and vaulted screen.
 const chubby=1+.038*(spec.form-1);
 const helmet=group(head,0,0,0);helmet.scale.set(chubby,1-.053*(spec.form-1),1);
 block(helmet,paint,0,0,-.164,2.94,2.064,1.78,.56,7);
 block(helmet,navy,0,0,.039,2.956,2.076,.92,.444,5);
 block(helmet,paint,0,0,.176,2.992,2.09,1.48,.54,7);
 block(helmet,navy,0,-.012,.539,2.735,1.784,.956,.464,6);
 const visor=block(helmet,face,0,-.018,.631,2.66,1.697,.91,.446,10);
 const pos=visor.geometry.attributes.position;
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
  if(z>0)pos.setZ(i,z+.072*(1-x*x*.44-y*y*.62)*z/.455)
 }
 const nor=visor.geometry.attributes.normal;
 for(let i=0;i<pos.count;i++){
  if(pos.getZ(i)<=0)continue;
  const nz=nor.getZ(i);nor.setXYZ(i,nor.getX(i)+pos.getX(i)*.063*nz,nor.getY(i)+pos.getY(i)*.089*nz,nz)
 }
 block(helmet,navy,0,.15,-1.038,1.69,.72,.09,.041);
 for(let j=0;j<6;j++)block(helmet,dark,(j-2.5)*.205,.16,-1.087,.078,.35,.015,.007,2);
 const back=print(helmet,'KEYKIN',0,-.469,-1.058,1.19,.28,'#151328');back.rotation.y=PI;
 // One oversized mechanical key mounted on a sliding switch.
 const keyBase=group(helmet,0,1.023,-.05),key=group(keyBase,0,0,0);
 block(keyBase,navy,0,0,0,1.42,.165,1.05,.081);
 block(keyBase,steel,0,.086,0,.86,.22,.54,.092);
 const cap=block(key,white,0,.264,0,1.39,.394,1.047,.109,5);
 const a=cap.geometry.attributes.position;
 for(let i=0;i<a.count;i++){
  let t=1.-.28*a.getY(i);
  a.setX(i,a.getX(i)*t);a.setZ(i,a.getZ(i)*t);
 }
 const cn=cap.geometry.attributes.normal;
 for(let i=0;i<a.count;i++)cn.setY(i,cn.getY(i)+.28*(a.getX(i)*cn.getX(i)+a.getZ(i)*cn.getZ(i)));
 const symbol=['>_','{ }','/ /','+ +','< >','*'][spec.key];
 print(key,symbol,0,.265,.533,.84,.292,ink,-.144);
 print(key,symbol,0,.464,0,1.02,.68,ink,-PI/2);
 const arms=[],legs=[],ears=[];
 for(const side of [-1,1]){
  const ear=group(helmet,side*1.405,.034,-.16);ears.push(ear);
  disc(ear,dark,0,0,0,.592,.292,'x');
  disc(ear,steel,side*.144,0,0,.548,.09,'x');
  block(ear,white,side*.228,0,0,.27,1.065,1.033,.126,5);
  disc(ear,navy,side*.375,0,0,.337,.046,'x');
  disc(ear,spec.tone===0?accent:paint,side*.405,0,0,.28,.047,'x');
  block(ear,white,side*.435,0,0,.027,.315,.083,.012,2);
  block(ear,white,side*.435,0,0,.027,.083,.315,.012,2);

  if(spec.ears===1||spec.ears===2){
   const pin=group(ear,0,.51,0);pin.rotation.z=-side*.27;
   const tall=spec.ears===1?.49:.78;
   disc(pin,steel,0,tall*.43,0,.048,tall,'y');
   sphere(pin,button,0,tall,0,.165);
  }else if(spec.ears===3){
   const fin=block(ear,paint,side*.01,.566,-.09,.45,.91,.45,.215);fin.rotation.z=-side*.32;
  }
  const leg=group(root,side*.453,.875,0);legs.push(leg);
  disc(leg,dark,0,-.236,0,.245,.5,'y');
  for(let j=0;j<3;j++)disc(leg,navy,0,-.167-j*.079,0,.268,.046,'y');
  const foot=group(leg,0,-.636,.111);foot.rotation.y=side*.104;
  block(foot,dark,0,-.108,0,.812,.243,1.097,.11);
  block(foot,sole,0,-.015,0,.834,.195,1.14,.092);
  block(foot,paint,0,.153,-.033,.778,.441,1.028,.209);
  block(foot,white,0,.096,.341,.762,.326,.468,.157);
  for(const k of [0,1])block(foot,white,0,.352-k*.039,.04+k*.149,.42,.073,.092,.034,2);
  print(foot,side>0?']':'[',0,.104,.58,.65,.278,ink);
  const arm=group(torso,side*.745,.135,.347);arms.push(arm);
  sphere(arm,dark,0,0,0,.238);
  block(arm,coat,side*.083,-.163,0,.478,.525,.591,.205);
  const wrist=group(arm,side*.095,-.436,.055);wrist.rotation.x=-.52;
  disc(wrist,dark,0,0,0,.19,.29,'y');
  disc(wrist,steel,0,-.08,0,.2,.094,'y');
  disc(wrist,accent,0,-.146,0,.235,.102,'y');
  const glove=group(wrist,0,-.355,.01);
  sphere(glove,white,0,0,0,.249,.247,.231);
  for(let j=-1;j<2;j++){
   const digit=block(glove,white,0,-.18+.04*abs(j),j*.137,.325,.34,.163,.081,3);
   digit.rotation.x=-j*.2
  }
  sphere(glove,white,side*.115,.014,.18,.151,.159,.128)
 }
 // Curved data cable. A tiny plug bobs behind the toy.
 const tail=group(torso,0,-.1,-.41);
 wire(tail,navy,[[0,0,0],[.02,-.24,-.69],[1.31,-.35,-.91],[1.84,.16,-.79],[1.979,.89,-.49]],.065);
 const plug=group(tail,1.985,.89,-.49);
 plug.rotation.z=-.32;
 block(plug,accent,0,.124,0,.36,.443,.278,.088);
 block(plug,steel,0,.412,0,.245,.234,.158,.038);
 block(plug,dark,0,.511,0,.154,.069,.079,.027);
 print(plug,'+',0,.135,.144,.429,.219,cream);
 return {root,torso,head,key,legs,arms,ears,tail,face,pieces};
}
function createStudio(){
 const gl=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});
 gl.setClearColor(0,0);gl.setPixelRatio(1);
 const world=new T.Scene(),camera=new T.PerspectiveCamera(35,1,.034,100);
 const shadowTex=document.createElement('canvas');shadowTex.width=shadowTex.height=192;
 const b=shadowTex.getContext('2d'),g=b.createRadialGradient(96,96,0,96,96,96);
 g.addColorStop(0,'#3a190f');g.addColorStop(.3,'#301215a2');g.addColorStop(.71,'#380f1e25');g.addColorStop(1,'#29172200');
 b.fillStyle=g;b.fillRect(0,0,192,192);
 const tex=new T.CanvasTexture(shadowTex);tex.colorSpace=T.SRGBColorSpace;
 const contact=[];
 for(let i=0;i<3;i++){
  const sh=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,opacity:.36}));
  sh.rotation.x=-PI/2;world.add(sh);contact.push(sh)
 }
 const debris=[];
 const mats=[red,blue,'#ffbf17','#fff7d7','#61d7ff'].map(col=>mat(col,.39));
 const bits=new RoundedBoxGeometry(.18,.33,.06,1,.025);
 for(let j=0;j<68;j++){
  const o=new T.Mesh(bits,mats[j%5]);debris.push(o);world.add(o)
 }
 let actor,identity;const resident=new Map();
 return function render(spec,opt={}){
  const {w=800,h=800,t=0,yaw=0,pitch=0,film=false,mode=0,age=22,look=0,tilt=0,pose=false}=opt;
  const key=[spec.tone,spec.form,spec.eye,spec.ears,spec.led,spec.coat,spec.key,spec.mix].join('_');
  if(identity!==key){
   if(actor)world.remove(actor.root);
   if(!resident.has(key)&&resident.size>=2){
    const oldest=resident.keys().next().value;
    for(const q of resident.get(oldest).pieces){q.geometry.dispose();q.material.map?.dispose();q.material.dispose()}
    resident.delete(oldest)
   }
   if(!resident.has(key))resident.set(key,buildToy(spec));
   actor=resident.get(key);world.add(actor.root);identity=key
  }
  const {root,torso,head,key:top,legs,arms,ears,tail,face}=actor;
  if(gl.domElement.width!==w||gl.domElement.height!==h)gl.setSize(w,h,false);
  let rhythm=spec.tempo||1,beat=t*TAU*2,phase=beat*rhythm;
  let spin=-.33,y=0,roll=.035,bow=.008,nod=.055*sin(t*2.7),jump=0,stride=0,press=0,mood=0;
  let wave=.14+.074*cos(t*2.3),waveL=.03,smile=1,awake=1,burst=-1;
  let distance=8.62,aim=2.13,aimX=0,up=1.49,lens=35,offsetY=0,bank=0;
  if(film||pose){
   if(t<2.5){
    const pending=1-smooth(t/2.49);
    spin=-.07*pending;distance=5.72+pending*.82;aim=2.74;up=.17;roll=0;
    const k=t<1.25?t-.62:t-1.28;
    press=k<0?0:Math.exp(-13*k);jump=-press*.05;
    awake=t<.61?.06:t<1.28?.4:.46+.42*smooth((t-1.28)/1.12);offsetY=.015;
   }else if(t<6){
    const v=(t-2.5)/3.5;
    distance=5.24+v*1.89;aim=3.63-.58*v;up=3.64-1.91*v;
    spin=-.69+1.21*v;roll=.03;press=pow(.5+.5*cos(beat),4);offsetY=.048;
    awake=.92;mood=t>5.35?1:0;
    if(t>5.7){jump=-.22*smooth((t-5.7)/.3);bow=.09}
   }else if(t<9){
    const v=(t-6)/3;
    distance=13.7+1.5*v;aim=2.25;up=1.41;offsetY=.051;
    spin=-.36+TAU*pop((t-6)/1.02)+.3*sin(v*4);
    wave=1.68+.6*sin(beat);waveL=1.35+.4*cos(beat);mood=t<7?2:0;
    jump=.68*max(0,sin((t-6)*PI))+.125*abs(sin(beat*.5));burst=t-6;
    stride=.53*cos(beat);
   }else if(t<12){
    const v=(t-9)/3;
    distance=14.46;aim=2.25;up=.3;offsetY=.041;
    stride=sin(phase)*.88;wave=1.16+.69*cos(phase);waveL=1.16-.69*cos(phase);
    spin=-.4+.89*v+.26*sin(phase);roll=.173*cos(phase);jump=.17*abs(sin(phase));mood=t>10.8?1:0;
    bank=.065*sin(beat*.5)
   }else if(t<14.5){
    const v=(t-12)/2.5;
    distance=12.11+1.98*sin(v*PI);up=-.84;aim=2.26;offsetY=.054;
    spin=-.79+.86*v;roll=-.235+.12*sin(beat*.5);bow=.26;wave=2.48;waveL=.94;
    jump=.34+.14*cos(beat*.5);stride=.7;burst=t-12;mood=2;bank=.13*(.5-v)
   }else{
    const u=t-14.5,j=pop(u/.88);
    distance=14.2+2.6*(1-j);aim=2.24;up=1.34;offsetY=.005;
    spin=-.37-TAU*(1-j)+.09*sin(u*2)+yaw*.16;
    wave=.79+.22*sin(beat*.78);waveL=.25;roll=-.083+.043*sin(beat*.65);jump=.35*abs(sin(u*7))*Math.exp(-1.8*u);
    mood=u>.87&&u<1.66?3:u>2.6?1:0;burst=u;
    if(pose){spin=-.36;roll=-.057;wave=.77;mood=0;burst=-1}
   }
  }else{
   const wobble=max(0,1-age/1.62);
   spin+=yaw+.09*sin(1.58*t);roll=.051*sin(t*2.35)-.06;bow=pitch;
   jump=.04+.028*sin(t*2.78);wave=.71+.17*sin(phase*.52);
   if(mode===1&&age<1.62){
    press=Math.exp(-8*age);jump+=.6*Math.max(0,sin(age*5.6))*(1-age/1.62);roll+=wobble*sin(11*age)*.16;
    waveL=1.52*wobble;wave+=.51*sin(age*15)*wobble;mood=age<.9?3:2;burst=age
   }
   if(mode===2&&age<1.62){spin+=TAU*pop(age/1.45);waveL=1.42;wave=1.42;jump+=.37*sin(PI*age/1.62);mood=1;stride=.45}
   if(opt.launch&&(!mode||age>3.12)){
    spin=yaw-.28+.065*sin(1.69*t);roll=-.115+.055*sin(t*2.35);bow=pitch-.05;
    wave=.62+.18*sin(phase*.52);waveL=.62+.18*cos(phase*.26);
    stride=.64+.10*sin(t*2.5);distance=9.54;up=1.26;aim=2.21;
    jump=.18+.09*sin(t*2.8);nod+=.055;
   }
   if(mode===4){stride=.87;wave=2.28;waveL=2.17;roll=-.225;spin=-.48;jump=.075;mood=3;burst=.72;bow=.042;nod=.12}
   if(mode===3&&age<3){stride=.82*sin(phase);waveL=1.65+.58*cos(phase);wave=1.65-.58*cos(phase);roll=.23*cos(phase);jump+=.19*abs(sin(phase));mood=2;burst=age}
  }
  const blink=1-.935*pow(max(0,cos(t*2.17+2.19)),128);
  const uniforms=face.uniforms;
  for(const [k,val] of Object.entries({mood,blink,wake:awake,happy:smile,look:film?.58*sin(t*3):look,tilt}))uniforms[k].value=val;
  root.position.set(0,jump,0);root.rotation.set(bow,spin,roll*.24,'YXZ');
  torso.rotation.set(.036*sin(t*2.28),.03*sin(phase*.24),roll*.53);
  torso.position.y=1.172+.024*sin(phase*.17)-.056*press;
  head.rotation.set(nod+.025*sin(phase)+press*.077,look*.125+.057*sin(t*1.79),roll*.6);
  top.position.y=-.133*press;
  tail.rotation.set(.26*cos(t*1.4),.09*sin(t*1.3),.11*sin(phase*.41));
  for(let j=0;j<2;j++){
   const sign=j*2-1;
   legs[j].rotation.set(sign*stride,-.15*sign,sign*(.095+.09*abs(stride)));
   arms[j].rotation.set(-.5+sign*stride*.42,-.22*sign,sign*(.34+(j===1?wave:waveL)));
   ears[j].rotation.x=.05*cos(t*2.64+j);
   const sh=contact[j+1],xx=sign*.53;
   sh.position.set(xx*cos(spin),-.1+j*.008,-xx*sin(spin)+.09);
   sh.scale.set(1.46+abs(stride),1.5,1);sh.material.opacity=.39*(1-clamp(jump*1.69))*(1-.52*abs(stride))
  }
  contact[0].position.set(.17,-.112,-.13);contact[0].scale.set(5.19,2.8,1);contact[0].material.opacity=.31-.13*jump;
  for(let i=0;i<debris.length;i++){
   const o=debris[i],k=burst-.22*((i*123)%17)/17;
   o.visible=burst>=0&&k>0&&k<1.49;
   if(!o.visible)continue;
   const a=i*2.399963,r=(1+((i*13)%23)/12)*pop(k);
   o.position.set(cos(a)*r,2.14+sin(a)*r+3.1*k-3.72*k*k,sin(i*32.61)*1.62-.36);
   o.rotation.set(a+7*k,13*k-i,14*k+i*.91);
   o.scale.setScalar((.22+.37*(i%6)/5)*(1-smooth((k-.83)/.66)));
  }
  if(opt.avatar){distance=7;up=1.25;aim=2.97;roll=0}
  camera.aspect=w/h;camera.position.set(0,aim+up,distance);camera.lookAt(aimX,aim,0);camera.rotateZ(bank);camera.fov=lens;
  camera.clearViewOffset();if(offsetY)camera.setViewOffset(w,h,0,offsetY*h,w,h);camera.updateProjectionMatrix();
  gl.render(world,camera);return gl.domElement
 }
}
let studio;
window.kinView=(spec,options)=>{if(!studio)studio=createStudio();return studio(spec,options)};
