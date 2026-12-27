import json,re,glob
from playwright.sync_api import sync_playwright
R='/home/claude/emoji-maker-/data/'
idx=json.load(open(R+'index.json'))['index']; al=json.load(open(R+'dedup.json'))['aliases']
S={i:(vb,s) for f in glob.glob(R+'chunk_*.json') for i,vb,s in json.load(open(f))}
L=[e for e in idx if e[0].startswith('part-') and 'legacy' not in e[6] and e[0] not in al]; print(len(L))
from collections import defaultdict
K=defaultdict(list); [K[e[7]].append(e) for e in L]; print({k:len(v) for k,v in K.items()})
json.dump({k:[e[0] for e in v] for k,v in K.items()},open('tw_order.json','w'))
with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path='/usr/bin/google-chrome')
  for nm,ks in (('T1',['eyes']),('T2',['mouth']),('T3',['extra','top','base'])):
    h=''
    for k in ks:
      h+=f'<h3>{k}</h3><div class=g>'+''.join(f'<div><svg viewBox="0 0 36 36"><circle cx=18 cy=18 r=18 fill="#e7eef2"/>{S[e[0]][1]}</svg><b>{n} {e[2]}</b></div>' for n,e in enumerate(K[k]))+'</div>'
    pg=b.new_page(viewport={'width':1400,'height':900}); pg.set_content('<style>body{font:11px sans-serif;margin:6px;background:#fff}.g{display:grid;grid-template-columns:repeat(15,1fr);gap:3px}.g div{display:flex;flex-direction:column;align-items:center;background:#d5e6ee;border-radius:6px;padding:3px}svg{width:80px;height:80px;overflow:visible}h3{margin:6px 0 3px}</style>'+h); pg.screenshot(path=nm+'.png',full_page=True)
  b.close()
