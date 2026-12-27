import json,sys
from classify import *
COL=dict(b='#888',e='#2456e6',w='#7a3bd6',m='#c2185b',c='#e8862e',t='#0aa',h='#8a5a00',x='#111',k='#0a7a2a',z='#c00')
from playwright.sync_api import sync_playwright
def sheets(faces,per,out,cell=66):
  with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome'); n=0
    for s in range(0,len(faces),per):
      pg=b.new_page(viewport={'width':1560,'height':900}); H=''
      for f,e,lab,sg in faces[s:s+per]:
        r=final(f); H+=f'<div class=row data-f="{f}"><div class=o><img src="svg/{f}.svg" width=84><b>{f[7:]}</b></div>'+''.join(f'<div class=c style="border-color:{COL[r[l["i"]]]}"><div class=v data-i={l["i"]}></div><i style="background:{COL[r[l["i"]]]}">{l["i"]} {r[l["i"]]}</i></div>' for l in L[f]['out'])+'</div>'
      open('sheet.html','w').write('<style>body{margin:4px;font:11px sans-serif;background:#fff}.row{display:flex;flex-wrap:wrap;gap:3px;border-bottom:1px solid #999;padding:2px;align-items:center}.o{width:88px;text-align:center}.o b{display:block;font-size:10px}.c{width:%dpx;border:2px solid;border-radius:5px;position:relative;background:#dfe6ea}.v svg{display:block;width:%dpx;height:%dpx}.c i{position:absolute;left:0;bottom:0;color:#fff;font-style:normal;font-size:10px;padding:0 3px;border-radius:3px}</style>'%(cell,cell,cell)+H)
      pg.goto('file:///tmp/noto/sheet.html')
      pg.evaluate("""(S)=>{for(const row of document.querySelectorAll('.row')){const t=S[row.dataset.f];for(const v of row.querySelectorAll('.v')){const i=+v.dataset.i;const pre='q'+row.dataset.f+'_'+i+'_';let x=t.replace(/id="/g,'id="'+pre).replace(/url\\(#/g,'url(#'+pre).replace(/href="#/g,'href="#'+pre).replace(/<\\?xml[^>]*>/,'');v.innerHTML=x;const root=v.querySelector('svg');const G='path,circle,ellipse,rect,polygon,polyline,line,use';[...root.querySelectorAll(G)].filter(e=>!e.closest('defs,clipPath,mask,symbol,pattern')).forEach((e,j)=>{if(j!==i)e.style.visibility='hidden'});root.insertAdjacentHTML('afterbegin','<circle cx="64" cy="64" r="57" fill="#c4ced4"/>')}}}""",{f:open(f'svg/{f}.svg').read() for f,*_ in faces[s:s+per]})
      n+=1; pg.screenshot(path=f'{out}{n}.png',full_page=True); pg.close()
    b.close(); print(n)
if __name__=='__main__': sheets(D['faces'],17,'/tmp/noto/s')
