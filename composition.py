from pathlib import Path
import shutil
p=Path('hf');p.mkdir(exist_ok=True)
for a,b in [('node_modules/gsap/dist/gsap.min.js','gsap.min.js'),('.build/engine.js','kin.js'),('score.wav','score.wav')]:shutil.copy(a,p/b)
fonts=''
for name,file in [('Type','spacemono400'),('DM','dmsans400'),('Display','bricolagegrotesque800')]:
 shutil.copy('src/assets/'+file+'.ttf',p/(file+'.ttf'))
 fonts+=f"@font-face{{font-family:{name};src:url('./{file}.ttf') format('truetype')}}"
data='snapshot(demo(),-1,true,null)'
(p/'film.js').write_text(Path('.build/art.js').read_text()+Path('.build/film.js').read_text().split('function addSoundtrack')[0]+"""
const shot=document.getElementById('picture'),profile="""+data+""";
let moment=0;
const clock={get frameTime(){return moment},set frameTime(v){moment=v;drawFilm(shot,profile,v)}};
const edit=gsap.timeline({paused:true});
edit.to(clock,{frameTime:18,duration:18,ease:'none'},0);
window.__timelines=window.__timelines||{};window.__timelines.root=edit;
document.fonts.ready.then(()=>{clock.frameTime=moment});
""")
(p/'index.html').write_text("""<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Keykin • 2026</title>
<style>"""+fonts+"""body{margin:0;background:#fff7ef}#root{width:720px;height:1280px;position:relative;overflow:hidden}canvas{display:block}#warm{position:absolute;opacity:0;font:50px Display}</style></head>
<body><main id="root" data-composition-id="root" data-width="720" data-height="1280" data-start="0" data-duration="18" data-fps="24"><div id="warm">2026 <span style="font-family:Type">CODEX</span><span style="font-family:DM">TOKENS</span></div>
<canvas id="picture" width="720" height="1280"></canvas>
<audio id="music" class="clip" src="score.wav" data-start="0" data-duration="18" data-track-index="0" data-volume="1" preload="auto"></audio></main><script src="./gsap.min.js"></script><script src="./kin.js"></script><script src="./film.js"></script></body></html>""")
