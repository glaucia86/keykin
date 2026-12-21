/**
 * Keykin · "Little Switch" · 120 BPM, 18 seconds.
 * Original music and mechanical foley. Synthesis is offline and deterministic.
 * A single mono buffer works in a dedicated worker, the player and Node.
 */
function kinScore(rate=48000){
  if(!Number.isInteger(rate)||rate<16000||rate>192000) throw RangeError('Unsupported audio rate.');
  const count=18*rate,dt=1/rate,pi2=2*Math.PI;
  const track=()=>new Float32Array(count);
  const groove=track(),front=track(),percussion=track(),room=track(),pump=track();
  const at=t=>Math.min(count,Math.round(t*rate));
  const pitch=k=>440*2**((k-69)/12);
  const smooth=x=>x<0?0:x>1?1:x*x*(3-2*x);
  const decay=t=>Math.exp(-dt/t);
  let seed=0x764bae;
  const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)|0)>>>0)/4294967296;
  const noise=()=>rnd()*2-1;
  const N=16384,mask=N-1,step=N/rate;
  const sin=new Float32Array(N),reed=new Float32Array(N),round=new Float32Array(N);
  for(let i=0;i<N;i++)sin[i]=Math.sin(pi2*i/N);
  // A hollow, almost wooden reed with a brighter front than sustain.
  for(let i=0;i<N;i++){
    round[i]=sin[i]+.29*sin[2*i+760&mask]+.16*sin[3*i&mask];
    reed[i]=.36*sin[2*i&mask]-.29*sin[3*i+857&mask]-.165*sin[4*i&mask]
      +.124*sin[5*i+213&mask]+.083*sin[6*i&mask]+.054*sin[7*i&mask];
  }

  // A switch has three contacts: stem, case and spring return. Each hits
  // a different cluster of independently decaying keycap resonances.
  function contact(time,size,level,up){
    const modes=up?[790,1566,2350,3300,4907]:[286,510,766,1324,2706];
    const amplitude=up?[.36,.72,.56,.29,.18]:[.66,.89,.65,.45,.24];
    const losses=up?[.019,.012,.009,.009,.006]:[.035,.023,.019,.011,.007];
    const start=at(time);
    for(let j=0;j<modes.length;j++){
      const speed=modes[j]*size*step,loss=decay(losses[j]),last=at(time+losses[j]*6);
      let p=0,g=level*amplitude[j];
      for(let i=start;i<last;i++){
        const v=g*sin[p&mask]*smooth((i-start)*dt*1900);
        front[i]+=v;room[i]+=.36*v;
        g*=loss;p+=speed;
      }
    }
    const loss=decay(up?.0028:.0042);
    let amp=level*(up?.91:1.2),f=0,h=0;
    for(let i=start,last=at(time+.028);i<last;i++){
      f+=.73*(noise()-f);h+=.132*(f-h);
      front[i]+=amp*(f-h)*smooth((i-start)*dt*3400);amp*=loss;
    }
  }
  function tap(t,g=.12,hold=.085,size=1){
    contact(t,size*1.23,g*.43,true);
    contact(t+.006,size,g,false);
    contact(t+.014,size*.93,g*.23,false);
    contact(t+hold,size*1.056,g*.54,true);
  }

  // The pet's voice slides between pitches with a second resonator moving
  // in the opposite direction. Its small pitch wobble is independent of tempo.
  function chirp(t,k0,k1,len,gain,curl=0){
    const start=at(t),last=at(t+len);
    const speed=pitch(k0)*step,diff=(pitch(k1)-pitch(k0))*step;
    let p=0,v=0;
    for(let i=start;i<last;i++){
      const x=(i-start)/(last-start), curve=smooth(x*1.29);
      const env=gain*smooth(x*14)*smooth((1-x)*4.5);
      const w=sin[(p+N*(.009+.031*(1-curve))*sin[2*p&mask])&mask];
      const y=env*(w+.35*sin[2*p&mask]+(.09+.14*curve)*sin[3*p&mask]+.055*sin[4*p&mask]);
      front[i]+=y;room[i]+=.5*y;
      p+=(speed+diff*curve)*(1+curl*4*x*(1-x)+.012*sin[v&mask]);
      v+=step*(8+13*x);
    }
  }
  function bounce(t,transpose=0,gain=1){
    chirp(t,72+transpose,78+transpose,.109,.128*gain,.045);
    chirp(t+.143,81+transpose,76+transpose,.201,.119*gain,.15);
  }

  // Thumbed bass: short pitch scoop, moving pickup harmonics and muted end.
  function bass(t,key,length,level=.21,slide=0){
    const a=at(t),b=at(t+length),freq=pitch(key)*step;
    let p=0,stem=1,hit=1,amp=level,low=0;
    const dark=decay(.059),click=decay(.008),release=decay(.56);
    for(let i=a;i<b;i++){
      const elapsed=(i-a)*dt,remaining=(b-i)*dt;
      const shape=smooth(elapsed*390)*smooth(remaining*42);
      const rise=smooth(1-remaining/.079);
      low+=.27*(noise()-low);
      const tone=sin[p&mask]+.46*sin[2*p&mask]+.29*sin[3*p+350&mask]+
        (.06+.39*stem)*round[4*p&mask]+stem*(.21*sin[6*p&mask]+.16*sin[7*p&mask]);
      groove[i]+=amp*shape*(tone+.46*hit*low);
      p+=freq*(1+.142*hit+slide*rise);
      hit*=click;stem*=dark;amp*=release;
    }
  }

  // Two layers of compact brass, or a longer felt electric piano voice.
  function tone(t,k,length,gain,style=0,bend=0) {
    const a=at(t),b=at(t+length);
    const speed=step*pitch(k),split=1.0028+rnd()*.0024;
    const open=decay(style===2?.066:.105);
    const life=decay(style===1?.55:style===2?.19:.48);
    const attack=style===1?94:style===2?410:211;
    const tail=Math.min(length*.42,style===1?.19:.072);
    const air=Math.min(1,rate/(16*pitch(k)));
    let p=0,q=0,w=0,level=gain,sharp=1;
    for(let i=a;i<b;i++){
      const u=(i-a)*dt;
      const env=level*smooth(u*attack)*smooth((b-i)*dt/tail);
      let value;
      if(style===2){
        const block=p+N*.039*sharp*sin[p*3.017&mask];
        value=sin[block&mask]+.31*sin[p*2.004&mask]+.155*sharp*sin[p*4.037&mask];
      }else{
        const bright=air*(style===1?.30:.76);
        value=.82*round[p&mask]+.41*sin[q&mask]+bright*(.29+.86*sharp)*reed[q&mask];
      }
      value*=env;
      if(style===0) front[i]+=value;
      else groove[i]+=value;
      room[i]+=value*(style===2?.74:.39);
      const glide=1+bend*sharp*sharp+.009*sin[w&mask]*smooth(u*8);
      p+=speed*glide;q+=speed*split*glide;w+=5.36*step;
      level*=life;sharp*=open;
    }
  }
  function chord(t,notes,duration,level,style=1){
    notes.forEach((k,i)=>tone(t+.008*i,k,duration,level*(i===0?.83:1),style));
  }
  const A=[52,57,61,66,71],D=[50,57,60,64,66],G=[55,59,62,66,69];
  const Es=[52,57,62,66,71],E=[52,56,62,66,71];
  function melody(start,seq){
    for(const [offset,k,duration,level,bend] of seq)
      tone(start+offset,k,duration,level,0,bend||0);
  }

  // The hook lights up, answers itself, and returns with a new last bar.
  function hook(start,variation){
    melody(start,[[0,76,.184,.137,-.083],[.257,76,.106,.095],
      [.40,79,.213,.128,-.045],[.645,78,.16,.128,.043],[.82,76,.152,.082],
      [1.006,73,.29,.136,.047],[1.38,69,.143,.078]]);
    if(!variation){
      chord(start+1.515,D,.43,.064);
      bounce(start+1.62,-2,.92);
      melody(start,[[2.009,72,.188,.10],[2.254,74,.24,.135,-.058],
        [2.655,76,.112,.101],[2.795,78,.155,.115]]);
    }else{
      chord(start+1.515,G,.36,.062);
      melody(start,[[1.51,74,.22,.142,-.10],[1.88,78,.113,.102],
        [2.005,81,.271,.124,-.079],[2.38,83,.208,.117],[2.635,81,.278,.10,.068]]);
    }
  }

  function kick(t,gain,root=54,len=.097){
    const a=at(t),last=at(t+len*6);
    const curve=decay(.023),end=decay(len),snap=decay(.0045);
    let p=0,drop=1,mul=gain,thwack=1,noiseBand=0;
    for(let i=a;i<last;i++){
      const u=(i-a)*dt;
      const env=smooth(u*750)*smooth((last-i)*dt*60);
      noiseBand+=.32*(noise()-noiseBand);
      const v=env*mul*(sin[p&mask]+.24*sin[2*p&mask]+.087*sin[3*p&mask]+.4*thwack*noiseBand);
      percussion[i]+=v;room[i]+=.138*v;
      pump[i]=Math.max(pump[i],smooth(u*360)*smooth(1-u/.19)*Math.min(1,2*gain));
      p+=root*step*(1+3.61*drop);drop*=curve;mul*=end;thwack*=snap;
    }
  }
  // A brushed shaker when closed, a gated clap or a hand-drum when open.
  function brush(t,gain,length,mode=0){
    let hp=0,mid=0,lp=0,level=gain,p=0,hit=1;
    const loss=decay(length),rattle=decay(.018);
    const a=at(t),last=at(t+5.3*length);
    for(let i=a;i<last;i++){
      const n=noise();hp+=.80*(n-hp);mid+=.4*(hp-mid);lp+=.118*(mid-lp);
      const env=smooth((i-a)*dt*1350)*smooth((last-i)*dt*55);
      const x=mode===0?n-mid:mode===1?1.13*(hp-lp):.59*hit*sin[p&mask]+1.27*(mid-lp);
      const v=level*env*x;
      percussion[i]+=v;room[i]+=(mode?.75:.27)*v;
      p+=step*(199+127*hit);hit*=rattle;level*=loss;
    }
  }
  function clap(t,level=1) {
    brush(t,.297*level,.058,2);
    brush(t+.008,.238*level,.011,1);
    brush(t+.019,.212*level,.014,1);
    brush(t+.031,.157*level,.063,1);
  }
  function air(t0,peak,t1,level,top){
    let y=0,x=0,z=0;
    for(let i=at(t0),last=at(t1);i<last;i++){
      const t=i*dt;
      const a=smooth(t<peak?(t-t0)/(peak-t0):(t1-t)/(t1-peak));
      const c=Math.min(.9,(170+top*a*a)*4.4*dt);
      x+=c*(noise()-x);y+=c*(x-y);z+=.23*c*(y-z);
      const v=level*a*a*(y-z);
      front[i]+=v;room[i]+=.66*v;
    }
  }

  // 00.00  Sleep, a blinking cursor, and two key contacts.
  tone(.023,64,.31,.048,2);
  chord(.034,[45,52,59,61],.54,.032);
  tap(.62,.219,.134,.91);
  chirp(.702,64,56,.36,.071,.095);
  tone(.805,69,.41,.04,2);
  tap(1.28,.193,.096,1.12);
  chirp(1.346,69,73,.15,.093,-.072);
  chirp(1.548,73,78,.218,.087,.049);
  tap(1.86,.128,.067,.96);tap(2.018,.132,.059,1.13);tap(2.16,.098,.066,1.25);
  air(1.78,2.446,2.652,.205,3200);

  // 02.50  A charging sequencer with a swing on the tiny sixteenths.
  kick(2.5,.45,55,.147);
  chord(2.496,A,.59,.046);
  chord(3.26,A,.18,.043,2);
  chord(3.88,A,.189,.04,2);
  chord(4.49,D,.54,.05);
  chord(5.25,Es,.34,.052);
  for(const [t,k,length,gain] of [[2.5,33,.422,.193],[3.012,45,.159,.129],[3.375,40,.23,.159],
    [3.756,33,.249,.196],[4.134,37,.173,.15],[4.50,38,.36,.185],[5.007,50,.153,.106],
    [5.25,40,.323,.177],[5.645,52,.137,.114]])bass(t,k,length,gain);
  const ladder=[57,64,69,73,71,76,73,76,74,78,81,84,83,86];
  ladder.forEach((k,n)=>{
    const time=2.51+.245*n;
    tone(time,k,.223,.076+n*.002,2);
    if(n%2)tap(time,.051,.061,1.026+rnd()*.25);
    if(n%2===0)brush(time+.115,.048,.019);
  });
  clap(3,.69);kick(3.49,.313);clap(4,.72);kick(4.51,.345);clap(5,.81);
  kick(5.37,.245);tap(5.64,.131,.067,.88);tap(5.79,.119,.052,1.19);
  air(4.98,5.85,6.044,.28,3910);

  // 06.00  Spring-loaded entrance. 09.00  Same feet, bigger dance.
  const lineA=[[0,33,.272,.23],[.386,45,.142,.169],[.653,40,.177,.184],
    [.89,43,.118,.122],[1.013,45,.248,.188],[1.387,37,.107,.128]];
  const lineD=[[1.5,38,.339,.221],[1.887,50,.154,.16],[2.16,45,.098,.131],
    [2.26,48,.147,.168],[2.52,45,.157,.205],[2.76,44,.186,.148,-.22]];
  const lineG=[[1.5,31,.301,.235],[1.891,43,.157,.166],[2.138,38,.111,.137],
    [2.26,43,.14,.184],[2.52,47,.167,.156],[2.756,39,.184,.16,.067]];
  for(const start of [6,9]){
    const dance=start===9;
    for(const [offset,k,duration,level,slide] of lineA.concat(dance?lineG:lineD))
      bass(start+offset,k,duration,level,slide);
    chord(start,A,.322,.057);chord(start+.632,A,.183,.050,2);
    chord(start+1.236,A,.169,.048);
    chord(start+2.064,dance?G:D,.222,.054,2);
    chord(start+2.60,dance?G:D,.16,.046);
    kick(start,.548,55,.146);kick(start+.755,.325);
    kick(start+1.006,.406);kick(start+1.515,.281);kick(start+1.892,.389);
    kick(start+2.254,.376);
    if(dance){kick(9.505,.284);kick(11.013,.31);kick(11.752,.242,83,.069)}
    for(const delay of [.5,1.5,2.5])clap(start+delay,dance?1:.88);
    for(let j=0;j<12;j++){
      const when=start+j*.25;
      brush(when,.052+.054*(j%2),j%4===3?.048:.019);
      if(dance||j%2===0)brush(when+.139,.051+rnd()*.018,.011);
    }
    for(const j of [.255,1.264,2.378,2.758])tap(start+j,.063,.06,.84+.25*rnd());
    hook(start,dance);
  }
  air(5.98,6.046,6.59,.239,4180);
  chirp(6.185,57,84,.155,.058,.046);
  air(8.41,8.977,9.228,.209,3700);
  bounce(10.1,5,.57);
  air(11.344,11.95,12.262,.285,3240);

  // 12.00  Takeoff. A pitched glide and accelerating sparks, then a breath.
  kick(12,.52,42,.196);
  bass(12,28,.626,.24);bass(12.74,40,.261,.19);
  bass(13.019,28,.489,.225);bass(13.61,40,.371,.174,.48);
  chord(12,Es,.91,.068);chord(12.99,E,.966,.074);
  clap(12.5,.92);kick(13,.358);clap(13.503,.81);
  const ascent=[57,59,62,64,66,69,71,74,76,80,83,86];
  ascent.forEach((k,i)=>{
    const t=12.01+.249*i-.0063*i*i;
    tone(t,k,.22,.108-.0025*i,2);
    if(i%2)tap(t,.055,.055,1+.029*i);
  });
  chirp(12.064,42,66,.83,.067,.079);
  chirp(13.316,59,88,.734,.046,.104);
  air(12.57,14.019,14.176,.345,4450);
  tap(14.292,.13,.085,1.14);

  // 14.50  A broad landing, a couple of little hops and a two-note badge.
  air(14.357,14.548,15.43,.288,4160);
  kick(14.50,.595,55,.234);
  bass(14.514,33,.721,.244);bass(15.254,45,.155,.16);
  bass(15.51,40,.346,.186);bass(15.902,43,.096,.124);
  bass(16.012,45,.329,.166,-.45);
  chord(14.506,A,1.165,.091);chord(14.615,[69,73,76,83],1.05,.046);
  chord(15.772,[50,57,61,66,69],.641,.079);
  melody(14.5,[[0,76,.174,.132,-.08],[.246,76,.146,.089],[.384,79,.211,.132,-.041],
    [.64,78,.194,.13,.037],[.875,76,.22,.099],[1.133,73,.364,.139],[1.608,69,.232,.079]]);
  clap(15,.87);kick(15.518,.33);clap(16,.67);
  for(const t of [14.75,15.25,15.75,16.25])brush(t,.087,.035);
  tap(16.687,.154,.089,.91);
  bass(16.704,40,.194,.156);
  tone(16.712,76,.234,.123,0,-.098);
  chirp(16.755,74,79,.138,.091,.096);
  tap(17.045,.183,.116,1.08);
  kick(17.055,.317,55,.113);
  bass(17.068,33,.514,.175);
  chord(17.055,[52,57,61,66,71,76],.646,.078);
  tone(17.071,81,.495,.137,0,-.129);
  bounce(17.26,7,.71);

  // Small wooden room, three dispersed reflections, a short diffused plate.
  const [d1,d2,d3,d4]=[.02453,.03229,.03989,.04493].map(at);
  const l1=new Float32Array(d1),l2=new Float32Array(d2);
  const l3=new Float32Array(d3),l4=new Float32Array(d4);
  const tapA=at(.058),tapB=at(.131),tapC=at(.373);
  let a=0,b=0,c=0,d=0,mean=0,peak=.01;
  const damp=1-Math.exp(-pi2*5200/rate),highPass=1-Math.exp(-pi2*25/rate);
  for(let i=0;i<count;i++){
    const j=i%d1,k=i%d2,l=i%d3,h=i%d4;
    const x=l1[j],y=l2[k],z=l3[l],w=l4[h];
    const echo=(i>=tapA?.146*room[i-tapA]:0)+(i>=tapB?.084*room[i-tapB]:0)+(i>=tapC?.077*front[i-tapC]:0);
    const input=.25*room[i]+echo*.36;
    a+=damp*(input+.385*(x+y+z+w)-a);
    b+=damp*(input+.385*(x-y+z-w)-b);
    c+=damp*(input+.385*(x+y-z-w)-c);
    d+=damp*(input+.385*(x-y-z+w)-d);
    l1[j]=a;l2[k]=b;l3[l]=c;l4[h]=d;
    const t=i*dt,breath=1-.85*smooth((t-14.04)/.11)*smooth((14.31-t)/.058);
    const mix=breath*(groove[i]*(1-.56*pump[i])+percussion[i]+front[i]+echo+.39*(x-y+z+w));
    mean+=highPass*(mix-mean);
    const v=(mix-mean)*smooth(t*200)*smooth((18-t)/.292);
    groove[i]=v;
    peak=Math.max(peak,Math.abs(v));
  }
  // Look-ahead gain shaping preserves switch and drum transients.
  const attack=decay(.052),release=decay(.29),ceiling=peak*.535;
  let level=0;
  for(let i=count-1;i>=0;i--){
    level=Math.max(Math.abs(groove[i]),level*attack);
    pump[i]=level;
  }
  level=0;
  for(let i=0;i<count;i++){
    level=Math.max(pump[i],level*release);
    groove[i]*=.830/Math.max(ceiling,level);
  }
  return groove;
}
