from playwright.sync_api import sync_playwright
_p=sync_playwright().start(); _b=_p.chromium.launch(); _g=_b.new_page()
class cairosvg:
    @staticmethod
    def svg2png(bytestring=None,write_to=None,url=None):
        s=bytestring.decode()
        import re
        w,h=[int(re.search(a+'="(\\d+)"',s).group(1)) for a in ('width','height')]
        _g.set_viewport_size({'width':w,'height':h}); _g.set_content('<body style="margin:0">'+s); _g.screenshot(path=write_to,omit_background=True)
def lamp(c): return f'<g fill="{c}"><path d="M10 43c0-5 9-7 18-7 6 0 10 1.500 13 3.500l10-3c3-1 5 1 4 4-3 8-13 13.500-27 13.500-11 0-18-5-18-11z"/><rect x="19" y="55.500" width="18" height="3" rx="1.500"/></g><path d="M11 40C2 36 1 49 12 48" fill="none" stroke="{c}" stroke-width="3" stroke-linecap="round"/>'
def drop(x,y,s,c,extra=''): return f'<path transform="translate({x} {y}) scale({s})" fill="{c}" fill-rule="evenodd" d="M0-24C5-15 9-11 9-6A9 9 0 0 1-9-6C-9-11-5-15 0-24Z{extra}"/>'
def mark(k,ink,fl):
    if k=='a': f=''.join(f'<rect x="{x}" y="{t}" width="3.400" height="{u-t}" rx="1.700" fill="{fl}"/>' for x,t,u in [(43,22,30),(47.5,14,33),(52,3,34),(56.5,12,33),(61,21,30)]); return f'<g transform="translate(-1 1)">{lamp(ink)}{f}</g>'
    if k=='b': f=drop(52,35,.9,fl)+f'<g fill="none" stroke="{fl}" stroke-width="2.600" stroke-linecap="round"><path d="M41 17q-5 8 0 16M37 12q-9 13 0 26"/></g>'; return f'<g transform="translate(1 1)">{lamp(ink)}{f}</g>'
    if k=='c': return lamp(ink)+drop(49,35,1.25,fl,'M-3-11L-3-1L5-6Z')
    return lamp(ink)+f'<path d="M51 31L13 24H45Z" fill="{fl}" opacity=".3"/><rect x="11" y="5" width="36" height="20" rx="3" fill="none" stroke="{ink}" stroke-width="3"/>'+drop(52,36,.55,fl)
LIGHT=('#2b211c','#d97000'); DARK=('#f3eadc','#ffb02e')
def svg(b,vb='0 0 66 64',w=264): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}" width="{w}" height="{w}">{b}</svg>'
def icon(k): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024"><rect x="100" y="100" width="824" height="824" rx="185" fill="#221b26"/><g transform="translate(182 190) scale(10)">{mark(k,*DARK)}</g></svg>'
names={'a':'A  Flame levels','b':'B  Sounding flame','c':'C  Play flame','d':'D  Projection'}
sheet='<rect width="900" height="1000" fill="#fff"/><rect x="460" width="220" height="1000" fill="#17141a"/>'
for i,k in enumerate('abcd'):
    for n,c in (('light',LIGHT),('dark',DARK)): open(f'design/logo/{k}-{n}.svg','w').write(svg(mark(k,*c)))
    cairosvg.svg2png(bytestring=icon(k).encode(),write_to=f'design/logo/{k}-icon.png')
    y=i*250+25
    sheet+=f'<text x="30" y="{y+105}" font-family="Helvetica" font-size="24" fill="#222">{names[k]}</text><g transform="translate(240 {y}) scale(3)">{mark(k,*LIGHT)}</g><g transform="translate(470 {y}) scale(3)">{mark(k,*DARK)}</g><g transform="translate(690 {y}) scale(.2)">{icon(k).split(">",1)[1].rsplit("</svg>",1)[0]}</g>'
cairosvg.svg2png(bytestring=f'<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1000">{sheet}</svg>'.encode(),write_to='design/logo/options.png')
# default: A
for n in ('light','dark'): open(f'docs/images/logo-{n}.svg','w').write(open(f'design/logo/a-{n}.svg').read())
s='<style>:root{--i:#2b211c;--f:#d97000}@media(prefers-color-scheme:dark){:root{--i:#f3eadc;--f:#ffb02e}}</style>'
open('public/logo.svg','w').write(svg(s+mark('a','var(--i)','var(--f)').replace('fill="var(','style="fill:var(').replace('style="fill:var(--i)" d="M11','d="M11')))
open('public/logo.svg','w').write(svg(s+mark('a','#111111','#222222').replace('fill="#111111"','class="i"').replace('fill="#222222"','class="f"').replace('stroke="#111111"','class="s"')).replace('</style>','.i{fill:var(--i)}.f{fill:var(--f)}.s{stroke:var(--i)}</style>'))
open('/home/claude/inline.svg','w').write('<svg viewBox="0 0 66 64" width="26" height="26" aria-hidden="true" style="flex:none;margin-right:-4px">'+mark('a','currentColor','#e8890c')+'</svg>')
cairosvg.svg2png(url='design/logo/a-icon.png' if False else None,bytestring=icon('a').encode(),write_to='src-tauri/icon.png')
# Dock icon for light mode (the dark one is icon.png)
cairosvg.svg2png(bytestring=icon('a').replace('#221b26','#f6f1e8').replace(DARK[0],LIGHT[0]).replace(DARK[1],LIGHT[1]).encode(),write_to='src-tauri/icon-light.png')
