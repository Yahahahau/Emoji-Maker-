import json,os,sys
sys.path.insert(0,'/home/claude/emoji-maker-/tests')
from playwright.sync_api import sync_playwright
en=json.load(open('eb/package/en/data.json'))
JS=r"""
(txt)=>{
 const d=new DOMParser().parseFromString(txt,'image/svg+xml'); const root=document.importNode(d.documentElement,true); document.body.replaceChildren(root); root.setAttribute('width',128);root.setAttribute('height',128);
 const vb=root.viewBox.baseVal, out=[]; const G='path,circle,ellipse,rect,polygon,polyline,line,use';
 const list=[...root.querySelectorAll(G)].filter(e=>!e.closest('defs,clipPath,mask,symbol,pattern'));
 list.forEach((e,i)=>{ let b; try{b=e.getBBox()}catch(x){return} const m=e.getCTM(); const P=[[b.x,b.y],[b.x+b.width,b.y],[b.x,b.y+b.height],[b.x+b.width,b.y+b.height]].map(([x,y])=>[m.a*x+m.c*y+m.e,m.b*x+m.d*y+m.f]);
  const cs=getComputedStyle(e); const xs=P.map(p=>p[0]),ys=P.map(p=>p[1]); let sw=cs.stroke!=='none'?parseFloat(cs.strokeWidth)||0:0;
  let op=1; for(let a=e;a&&a!==root.parentNode;a=a.parentNode) if(a.nodeType===1) op*=parseFloat(getComputedStyle(a).opacity);
  const path=[];for(let a=e.parentNode;a&&a!==root;a=a.parentNode)path.unshift([...a.parentNode.children].indexOf(a)+(a.id?'#'+a.id:''));
  let clip=''; for(let a=e;a&&a!==root;a=a.parentNode){const c=getComputedStyle(a).clipPath;if(c&&c!=='none')clip=c}
  out.push({i,t:e.tagName,x0:Math.min(...xs)-sw/2,y0:Math.min(...ys)-sw/2,x1:Math.max(...xs)+sw/2,y1:Math.max(...ys)+sw/2,fill:cs.fill,stroke:cs.stroke,sw,op,g:path.join('/'),clip,id:e.id}); });
 return {vb:[vb.x,vb.y,vb.width,vb.height],out}; }
"""
def run(files):
  res={}
  with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg=b.new_page(); pg.set_content('<body style="margin:0"></body>')
    for f in files: res[f]=pg.evaluate(JS,open(f'svg/{f}.svg').read())
    b.close()
  return res
if __name__=='__main__':
  fs=[]
  for e in en:
    if e.get('subgroup') is not None and e['subgroup']<=13:
      f='emoji_u'+'_'.join(p for p in e['hexcode'].lower().split('-') if p!='fe0f')
      if os.path.exists(f'svg/{f}.svg'): fs.append((f,e['emoji'],e['label'],e['subgroup']))
  r=run([f for f,*_ in fs]); json.dump({'faces':fs,'leaves':r},open('faces.json','w'))
  import collections
  print(len(fs), sum(len(v['out']) for v in r.values()), max((len(v['out']),k) for k,v in r.items())); print(collections.Counter(tuple(v['vb']) for v in r.values()))
  print([(k[7:],len(v['out'])) for k,v in r.items()])
  for k in ('emoji_u1f602','emoji_u1f917'):
    print(k); [print({a:(round(v,1) if isinstance(v,float) else v) for a,v in o.items() if a not in('t','id','stroke') or v not in('none','')}) for o in r[k]['out']]
