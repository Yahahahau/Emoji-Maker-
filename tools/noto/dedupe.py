import json,re,io,base64
from PIL import Image
import numpy as np
from playwright.sync_api import sync_playwright
P=json.load(open('parts_opt.json'))
def inner(s): 
  s=re.sub(r' xml:space="[^"]*"','',s); m=re.match(r'<svg[^>]*>(.*)</svg>$',s,re.S); return m[1]
for p in P:
  x0,y0,x1,y1=p['box']; pad=.8; p['s']=inner(p['svg']); p['vb']=[round(x0-pad,2),round(y0-pad,2),round(x1-x0+2*pad,2),round(y1-y0+2*pad,2)]
# Some emoji draw their face smaller or off-centre (the cowboy's is 13% smaller and 11 units lower). Their parts are
# moved by the same amount that brings that face onto the standard one, so a hat fits every head.
HEADS={r['hex']:r['box'] for r in P if r['kind']=='base'}; S=HEADS['1f600']; ANIM={x[0][7:] for x in json.load(open('animals.json'))['faces']}
exec(open('overrides.py').read())
OWN=set('1f479 1f47a 1f47b 1f47d 1f480 1f4a9 1f916 1fae0 1f631 1f976 1f92f 1f648 1f649 1f64a'.split())
for p in P:
  b=HEADS.get(p['hex'])
  if not b or p['hex'] in OWN or p['hex'] in WHOLE or p['hex'] in ANIM: continue
  k=(S[2]-S[0])/(b[2]-b[0]); cx,cy=(b[0]+b[2])/2,(b[1]+b[3])/2; X,Y=(S[0]+S[2])/2,(S[1]+S[3])/2
  if abs(k-1)<.015: k=1
  if k==1 and abs(X-cx)<1 and abs(Y-cy)<1: continue
  tx,ty=X-cx*k,Y-cy*k; p['s']=f'<g transform="translate({tx:.2f} {ty:.2f})'+(f' scale({k:.3f})' if k!=1 else '')+'">'+p['s']+'</g>'
  v=p['vb']; p['vb']=[round(v[0]*k+tx,2),round(v[1]*k+ty,2),round(v[2]*k,2),round(v[3]*k,2)]
with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path='/usr/bin/google-chrome'); pg=b.new_page(viewport={'width':100,'height':100})
  for i,p in enumerate(P):
    pre=f'a{i}_'; s=re.sub(r'\bid="([^"]+)"',lambda m:f'id="{pre}{m[1]}"',p['s']); s=re.sub(r'url\(#([^)]+)\)',lambda m:f'url(#{pre}{m[1]})',s); s=re.sub(r'href="#([^"]+)"',lambda m:f'href="#{pre}{m[1]}"',s)
    vb=p['vb']; pg.set_content(f'<body style="margin:0;background:transparent"><svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="64" height="64" preserveAspectRatio="none" viewBox="{" ".join(map(str,vb))}">{s}</svg>')
    im=Image.open(io.BytesIO(pg.screenshot(omit_background=True,clip=dict(x=0,y=0,width=64,height=64)))).convert('RGBA'); a=np.asarray(im).astype(float); a[...,:3]*=a[...,3:]/255; p['px']=a
  b.close()
exec(open('overrides.py').read())
keep=[]
for p in P:
  p['id']=p['kind']+'-'+p['hex']+('-'+p['key'][1:] if p['key'][1:].strip('*') else '')
  if p['px'][...,3].mean()<.5: print('EMPTY',p['hex'],p['key']); continue
  dup=None
  for q in keep:
    if q['kind']!=p['kind']: continue
    
    if q['id'] in DROP: continue
    w,h=p['vb'][2:],q['vb'][2:]
    if abs(w[0]-h[0])/max(w[0],h[0])<.06 and abs(w[1]-h[1])/max(w[1],h[1])<.08 and np.abs(p['px']-q['px']).mean()<(6 if p['kind']!='base' else 5): dup=q; break
  if dup: dup.setdefault('from',[dup['hex']]).append(p['hex']); dup.setdefault('grp',[dup]).append(p)
  else: keep.append(p)
import collections,statistics
# the same drawing in several emoji can sit a little higher or lower: the member in the middle speaks for the group
for i,q in enumerate(keep):
  G=q.pop('grp',None)
  if not G: continue
  c=lambda p:(p['vb'][0]+p['vb'][2]/2,p['vb'][1]+p['vb'][3]/2)
  mx,my=statistics.median(c(p)[0] for p in G),statistics.median(c(p)[1] for p in G); r=min(G,key=lambda p:(round(abs(c(p)[0]-mx)+abs(c(p)[1]-my),0),G.index(p)))
  if r is not q and abs(c(r)[1]-c(q)[1])+abs(c(r)[0]-c(q)[0])>4: print('moved',q['id'],'->',r['id'],[round(a-b,1) for a,b in zip(c(r),c(q))]); r['from']=[r['hex']]+[h for h in q['from'] if h!=r['hex']]; keep[i]=r
unknown=DROP-{p['id'] for p in P}; print('unknown drop',unknown); keep=[p for p in keep if p['id'] not in DROP]
print(len(P),'->',len(keep),collections.Counter(p['kind'] for p in keep), sum(len(p['s']) for p in keep)//1000,'KB')
for p in keep: p.pop('px'); p.pop('svg')
json.dump(keep,open('parts.json','w'),ensure_ascii=False)
