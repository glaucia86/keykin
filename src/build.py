"""Assemble the offline application with its typefaces, icons and video muxer."""
from pathlib import Path
import base64
import json
import re

ROOT = Path(__file__).resolve().parent
ASSETS = ROOT / 'assets'
BUILD = ROOT.parent / '.build'
MODULES = ROOT.parent / 'node_modules'
def read(f):
    return f.read_text(encoding='utf-8')

def build(footer='',nav='',landing=False):
    fonts=''
    for name,weight,file in [('Display',400,'bricolagegrotesque800'),('DM',400,'dmsans400'),('DM',700,'dmsans700'),('Type',400,'spacemono400'),('Serif',400,'Serif'),('Italic',400,'Italic')]:
        b64=base64.b64encode((ASSETS/(file+'.ttf')).read_bytes()).decode()
        fonts+=f'@font-face{{font-family:{name};font-weight:{weight};font-display:swap;src:url(data:font/ttf;base64,{b64}) format("truetype")}}\n'
    petals=''.join(f'<ellipse rx="5.6" ry="20" fill="none" stroke="currentColor" stroke-width="1.25" transform="rotate({n*18})"/>' for n in range(10))
    text=read(ROOT/'index.html')
    if not (BUILD / 'engine.js').is_file():
        raise SystemExit('Compile the TypeScript sources first with npm ci and npm run build.')
    frame = (read(ROOT / 'isolate.html')
             .replace('/*ZSTD*/', read(MODULES / 'fzstd/umd/index.js'))
             .replace('/*READER*/', read(BUILD / 'reader.js'))
             .replace('/*BRIDGE*/', read(BUILD / 'isolate.js')))
    private=read(BUILD/'import.js').replace("'KEYKIN_ISOLATED_HTML'",json.dumps(frame).replace('<',r'\u003c'))
    parts={'ENGINE':read(BUILD/'engine.js').replace('</script','<\\/script'),'IMPORT':private,'FORM':read(ROOT/'import.html'),'TYPE':fonts,'CSS':''.join(read(ROOT/f) for f in ['style.css','direct.css','cinema.css','kin.css','home.css','hardware.css','rushFx.css','impacts.css','mobile.css','modal.css','holo.css']),'MUX':read(MODULES/'mp4-muxer/build/mp4-muxer.js'),'MARK':petals,'NAV':nav,'FOOT':footer}
    parts.update({'HOME':'','TWINS':read(ROOT/'twins.html'),'TWINSJS':read(BUILD/'twins.js'),'HOMEJS':read(BUILD/'home.js')})
    if landing:
        brand=text.split('aria-label="Keykin home">')[1].split('</button>')[0]
        cast=''.join(f'<button aria-label="Meet {n}" aria-pressed="{str(i==0).lower()}"><img alt="" width="260" height="260" src="art/pal{i}.webp"><span>{n}</span></button>' for i,n in enumerate(['Piko','Numa','Mizu','Texi','Zuro','Lubi']))
        parts['HOME']=read(ROOT/'home.html').replace('/*BRAND*/',brand).replace('/*SOURCE*/',nav).replace('/*CAST*/',cast)
        text=text.replace('<body>','<body class="atHome">')
    for k in ['public','app' ,'film','art','score','player','play','rush','hardware','impacts','tactileSynth','loupe','bench','kinLink','holo']:
        parts[k.upper()]=read(BUILD/(k+'.js'))
    parts['AAC']=base64.b64encode((ASSETS/'score.aac').read_bytes()).decode()
    for k,v in parts.items():
        text=text.replace('/*'+k+'*/',v)
    if 'KEYKIN_ISOLATED_HTML' in text or '/*AAC*/' in text:
        raise ValueError('An embedded asset was not resolved.')
    def icon(match):
        svg=read(ASSETS/'icons'/(match[1]+'.svg'))
        return re.sub(r'\s+',' ',svg.replace('<svg','<svg aria-hidden="true"')).strip()
    text=re.sub(r'\[\[([a-z0-9/-]+)\]\]',icon,text)
    licenses='\n'.join(read(f) for f in sorted(ASSETS.glob('*.txt')))
    return text+'\n<!--\n'+licenses.replace('--','- -')+'\n-->\n'


def design(path,site):
    def luminance(code):
        values=[int(code[n:n+2],16)/255 for n in (0,2,4)]
        return sum(w*(c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4) for c,w in zip(values,(.2126,.7152,.0722)))
    fonts=''
    for name,weight,file in [('Display',400,'bricolagegrotesque800'),('DM',400,'dmsans400'),('DM',700,'dmsans700'),('Type',400,'spacemono400')]:
        dt=base64.b64encode((ASSETS/(file+'.ttf')).read_bytes()).decode()
        fonts+=f'@font-face{{font-family:{name};font-weight:{weight};font-display:swap;src:url(data:font/ttf;base64,{dt}) format("truetype")}}'
    page=read(ROOT/'guide.html').replace('/*SITE*/',site).replace('/*TYPE*/',fonts)
    for key,dark,light in [('INK','191a23','fbfaf5'),('BODY','484a59','fbfaf5'),('BLUE','3047ee','ffffff')]:
        ratio=(luminance(light)+.05)/(luminance(dark)+.05)
        assert ratio>4.5
        page=page.replace('/*'+key+'*/',f'{ratio:.2f}')
    path.mkdir(parents=True,exist_ok=True)
    (path/'index.html').write_text(page,encoding='utf-8')

if __name__=='__main__':
    design(ROOT/'design','../keykin.html')
    (ROOT/'studio.html').write_text(build(),encoding='utf-8')
    (ROOT/'keykin.html').write_text(build(landing=True),encoding='utf-8')
