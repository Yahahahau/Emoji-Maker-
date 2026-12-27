import json,re
from playwright.sync_api import sync_playwright
P=json.load(open('parts.json')); K={}
for p in P: K.setdefault(p['kind'],[]).append(p)
n=0
def fx(s,pre):
  s=re.sub(r'\bid="([^"]+)"',lambda m:f'id="{pre}{m[1]}"',s); s=re.sub(r'url\(#([^)]+)\)',lambda m:f'url(#{pre}{m[1]})',s); return re.sub(r'href="#([^"]+)"',lambda m:f'href="#{pre}{m[1]}"',s)
with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path='/usr/bin/google-chrome')
  for name,ks in (('A',['eyes','brows']),('B',['mouth','tears','cheeks','hands']),('C',['base','wear','hair','extra'])):
    h=''
    for k in ks:
      h+=f'<h3>{k} {len(K[k])}</h3><div class=g>'
      for p in K[k]:
        n+=1; h+=f'<div><svg xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="{" ".join(map(str,p["vb"]))}">{fx(p["s"],f"z{n}_")}</svg><b>{p["hex"][:14]}{p["key"][1:]}</b><i>{len(p.get("from",[1]))}x {len(p["s"])/1000:.1f}k</i></div>'
      h+='</div>'
    pg=b.new_page(viewport={'width':1500,'height':900}); pg.set_content('<style>body{font:10px sans-serif;margin:6px;background:#fff}.g{display:grid;grid-template-columns:repeat(15,1fr);gap:4px}.g div{display:flex;flex-direction:column;align-items:center;background:#d5e6ee;border-radius:6px;padding:4px}svg{width:84px;height:64px}h3{margin:6px 0 3px}i{color:#456}</style>'+h); pg.screenshot(path=f'P{name}.png',full_page=True)
  b.close()
