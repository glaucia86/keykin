const tau=2*Math.PI,{sin,cos,abs,max,min,pow,sqrt}=Math;
const colors=[{hot:'#3248eb'},{hot:'#3248eb'},{hot:'#3248eb'}];
function random(seed){let n=seed|0;return ()=>{n=Math.imul(n,1664525)+1013904223|0;return (n>>>0)/4294967296}}
const swatch=['#ffb80e','#5866ff','#ff6b80','#68d39f','#ff6234','#bd91ff','#c1e84d','#f0eee2'];
const hues=['Butter','Indigo','Guava','Spearmint','Tangerine','Lilac','Lime','Chalk'];
const parts=[['Pi','Zu','Mi','Bo','Nu','Te','Lu','Ye'],['ko','ma','xi','zu','by','pu','ro','bi']];
const widths=[[.34,.33,.33],[.62,.26,.12],[.62,.12,.26],[.26,.62,.12],[.12,.62,.26],[.26,.12,.62],[.12,.26,.62]];
const strides=[1,.75,1.25,1.5];
function unfold(traits){
 const [tone,form,eye,led,key,ears,coat,pace,meter,nameId]=traits;
 const name=parts[0][nameId>>3]+parts[1][nameId%8];
 return {tone,form,eye,led,key,ears,coat,pace,meter,nameId,name,tempo:strides[pace],mix:widths[meter]}
}
function traits(s,palette=0){
 if(s.pocket)return {...s.pocket,tone:(s.pocket.tone+3*palette)%8};
 const a=(s.seed||0)*13+Math.ceil(Math.log2(1+s.total)*99)+s.active*17+(s.sessions||0)*31;
 const gen=random(a+192096);
 const pick=n=>floorBound(gen()*n);
 const avg=s.total/max(1,s.active),pace=(Math.floor(Math.log2(1+avg))+3)%4;
 const symbol=s.peak>=0?(s.peak+2)%6:pick(6);
 const order=s.mix?s.mix.map((n,i)=>[n,i]).sort((a,b)=>b[0]-a[0]).map(x=>x[1]).join(''):'';
 const meter=1+['012','021','102','120','201','210'].indexOf(order);
 return unfold([(pick(8)+palette*3)%8,pick(3),pick(3),pick(6),symbol,(s.sessions||pick(4))%4,pick(2),pace,meter,pick(64)])
}
function floorBound(x){return Math.floor(x)}
// Transfer a wardrobe, never a date, count, login, file path or account ID.
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789',bases=[8,3,3,6,6,4,2,4,7,64];
function kinCode(k){
 let n=0,i=0;for(const v of [k.tone,k.form,k.eye,k.led,k.key,k.ears,k.coat,k.pace,k.meter,k.nameId])n=n*bases[i++]+v;
 let out='';for(let j=0;j<6;j++){out=alphabet[n%32]+out;n=Math.floor(n/32)}
 return out.slice(0,3)+'-'+out.slice(3)
}
function decodeKin(code){
 const text=code.toUpperCase().replace(/[\s-]/g,'');
 if(text.length!==6||[...text].some(ch=>!alphabet.includes(ch)))return;
 let n=0;for(const ch of text)n=n*32+alphabet.indexOf(ch);
 const v=[];for(let j=bases.length-1;j>=0;j--){v.unshift(n%bases[j]);n=Math.floor(n/bases[j])}
 if(!n)return unfold(v)
}
function companion(k){
 return unfold([(k.tone+5)%8,(k.form+1)%3,2,3,(k.key+3)%6,3,1,2,0,(k.nameId+33)%64])
}
