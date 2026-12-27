"""How each reviewed emoji comes apart into whole pieces: hex -> 'kind:leaves[@islands]' in paint order.
Leaves are counted in the optimised drawing (all_opt.json); a file whose leaf count changed there is left out."""
import json,re
from extract import keyed,D,L
from overrides import *
from playwright.sync_api import sync_playwright
A=json.load(open('animals.json')); L.update(A['leaves']); O=json.load(open('all_opt.json'))
KIND=dict(b='base',e='eyes',w='brows',m='mouth',c='cheeks',t='tears',h='hands',k='wear',r='hair',x='extra')
rng=lambda v:','.join(f'{a}-{b}' if b>a else f'{a}' for a,b in runs(v))
def runs(v):
  out=[]
  for i in sorted(v):
    if out and i==out[-1][1]+1: out[-1][1]=i
    else: out.append([i,i])
  return out
JS="s=>{const d=document.createElement('div');d.innerHTML=s;document.body.replaceChildren(d);return [...d.querySelectorAll('path,circle,ellipse,rect,polygon,polyline,line,use')].filter(e=>!e.closest('defs,clipPath,mask,symbol,pattern')).map(e=>{const b=e.getBBox();return [b.x,b.y,b.width,b.height].map(v=>Math.round(v))})}"
res={}; bad=[]
with sync_playwright() as p:
  b=p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg=b.new_page()
  for f,e,lab,sg in D['faces']+[x for x in A['faces'] if x[0][7:] in OV]:
    h=f[7:]
    if h in SKIP: continue
    raw=pg.evaluate(JS,open(f'svg/{f}.svg').read()); opt=pg.evaluate(JS,O[h])
    lost=[]
    if len(raw)!=len(opt): # an invisible leaf was removed by the optimiser: find which one and renumber
      j=0
      for i,r in enumerate(raw):
        if j<len(opt) and all(abs(a-b)<3 for a,b in zip(r,opt[j])): j+=1
        else: lost.append(i)
      if len(raw)-len(lost)!=len(opt): bad.append((h,len(raw),len(opt),lost)); continue
      print('renumbered',h,lost)
    new=lambda i:i-sum(x<i for x in lost)
    g,sp=keyed(f); comp,gone=together(h,g); units=[]
    for n in list(comp)+[k for k in g if k not in gone]:
      ks=comp.get(n,[n]); lv={i for k in ks for i in g[k]}; lv={new(i) for i in lv if i not in lost}
      isl={i:[j for j,k in enumerate(l) if k in ks] for i,l in sp.items()}; isl={int(i):j for i,j in isl.items() if j}; assert not (lost and isl)
      if not lv and not isl: continue
      units.append((min(lv|set(isl)),KIND[n[0]]+':'+','.join(filter(None,[rng(lv)]+[f'{i}@'+'.'.join(map(str,j))+f'/{len(sp[str(i)])}' for i,j in isl.items()]))))
    units.sort(); res[h]=' '.join(u for _,u in units)
  b.close()
json.dump(res,open('units.json','w'),separators=(',',':')); print(len(res),'bad',bad); print({k:res[k] for k in list(res)[:3]+['1f436','1f9d0','1f978','1f62e_200d_1f4a8'] if k in res}, len(json.dumps(res)))
