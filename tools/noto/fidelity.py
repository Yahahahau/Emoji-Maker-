import json,io,re,sys
from PIL import Image
import numpy as np
from playwright.sync_api import sync_playwright
A=json.load(open('all_opt.json')); bad=[]
with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path='/usr/bin/google-chrome'); pg=b.new_page(viewport={'width':1280,'height':1024})
  ks=list(A); N=80
  def shot(get,ks,mode):
    H=''.join(f'<img width=128 height=128 src="{get(k)}">' for k in ks) if mode=='img' else ''.join(f'<span>{get(k)}</span>' for k in ks)
    open('fid.html','w').write('<style>body{margin:0;display:grid;grid-template-columns:repeat(10,128px);background:#8ad}img,span,span svg{display:block;width:128px;height:128px}</style>'+H); pg.goto('file:///tmp/noto/fid.html'); pg.wait_for_timeout(150)
    return np.asarray(Image.open(io.BytesIO(pg.screenshot())).convert('RGB')).astype(float)
  def inl(k):
    s=A[k]; pre='u'+k+'_'; s=re.sub(r'\bid="([^"]+)"',lambda m:f'id="{pre}{m[1]}"',s); s=re.sub(r'url\(#([^)]+)\)',lambda m:f'url(#{pre}{m[1]})',s); return re.sub(r'href="#([^"]+)"',lambda m:f'href="#{pre}{m[1]}"',s)
  for i in range(0,len(ks),N):
    q=ks[i:i+N]; x=shot(lambda k:f'svg/emoji_u{k}.svg',q,'img'); y=shot(inl,q,'inline')
    for j,k in enumerate(q):
      r,c=divmod(j,10); d=np.abs(x[r*128:r*128+128,c*128:c*128+128]-y[r*128:r*128+128,c*128:c*128+128]).mean()
      if d>1.2: bad.append((round(d,1),k))
  b.close()
bad.sort(reverse=True); print(len(bad),bad[:60]); json.dump([k for _,k in bad],open('bad.json','w'))
