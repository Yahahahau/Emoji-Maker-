import json,re,subprocess,io
from classify import *
from playwright.sync_api import sync_playwright
exec(open('overrides.py').read())
import sys; sys.path.insert(0,'/home/claude/emoji-maker-/tools')
KIND=dict(b='base',e='eyes',w='brows',m='mouth',c='cheeks',t='tears',h='hands',k='wear',r='hair',x='extra')
JS=r"""
([txt,groups,splits,comp])=>{ // groups: {key:[leaf indexes]}, splits:{leaf:[key per island, top to bottom]}
 txt=txt.replace(/<\?xml[^>]*>/,'').replace(/<!DOCTYPE[\s\S]*?\]>/,'').replace(/<!DOCTYPE[^>]*>/,'');
 const NS='http://www.w3.org/2000/svg', G='path,circle,ellipse,rect,polygon,polyline,line,use', out={};
 const fresh=()=>{const d=document.createElement('div');d.innerHTML=txt.slice(txt.indexOf('<svg'));const r=d.querySelector('svg');r.setAttribute('width',128);r.setAttribute('height',128);document.body.replaceChildren(r);
   return [r,[...r.querySelectorAll(G)].filter(e=>!e.closest('defs,clipPath,mask,symbol,pattern'))]};
 const islands=e=>{ // independent closed outlines of one path, joined when their boxes overlap
   const d=e.getAttribute('d'); const probe=document.createElementNS(NS,'path'); e.parentNode.appendChild(probe);
   let subs=[],cur=null; (window.svgpath||window.SVGPath||SvgPath)(d).abs().segments.forEach(g=>{ if(g[0]==='M'){cur=[];subs.push(cur)} cur.push(g[0]+g.slice(1).join(' ')) });
   subs=subs.map(a=>a.join(' ')); const bb=subs.map(q=>{probe.setAttribute('d',q);const b=probe.getBBox();return b}); probe.remove();
   const p=subs.map((_,i)=>i), f=i=>p[i]===i?i:(p[i]=f(p[i]));
   for(let i=0;i<subs.length;i++)for(let j=i+1;j<subs.length;j++){const a=bb[i],b=bb[j];const inn=(p,q)=>p.x>=q.x-.01&&p.y>=q.y-.01&&p.x+p.width<=q.x+q.width+.01&&p.y+p.height<=q.y+q.height+.01;if(inn(a,b)||inn(b,a))p[f(i)]=f(j)}
   const g={};subs.forEach((q,i)=>(g[f(i)]=g[f(i)]||[]).push(i));
   return Object.values(g).map(ix=>({d:ix.map(i=>subs[i]).join(' '),cy:ix.reduce((s,i)=>s+bb[i].y+bb[i].height/2,0)/ix.length})).sort((a,b)=>a.cy-b.cy) };
 for(const key in groups){
   const [root,leaves]=fresh(); const keep=new Set(groups[key]);
   for(const L in splits){ const isl=islands(leaves[L]), ks=splits[L]; if(isl.length!==ks.length) return {error:'islands '+L+' '+isl.length+' vs '+ks.length+' '+isl.map(i=>i.cy.toFixed(1))}; const mine=isl.filter((_,i)=>(ks[i]===key||(comp[key]||[]).includes(ks[i]))); if(mine.length){keep.add(+L);leaves[L].setAttribute('d',mine.map(m=>m.d).join(' '))}else keep.delete(+L) }
   leaves.forEach((e,i)=>{if(!keep.has(i))e.remove()});
   let n; do{ n=0; root.querySelectorAll('g').forEach(g=>{if(!g.children.length){g.remove();n++}}) }while(n);
   let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
   leaves.filter((_,i)=>keep.has(i)).forEach(e=>{const b=e.getBBox(),m=e.getCTM(),cs=getComputedStyle(e),sw=cs.stroke!=='none'?(parseFloat(cs.strokeWidth)||0)*Math.sqrt(Math.abs(m.a*m.d-m.b*m.c))/2:0;[[b.x,b.y],[b.x+b.width,b.y],[b.x,b.y+b.height],[b.x+b.width,b.y+b.height]].forEach(([x,y])=>{const X=m.a*x+m.c*y+m.e,Y=m.b*x+m.d*y+m.f;x0=Math.min(x0,X-sw);x1=Math.max(x1,X+sw);y0=Math.min(y0,Y-sw);y1=Math.max(y1,Y+sw)})});
   root.querySelectorAll('*').forEach(e=>{if(e.tagName.includes(':')||/^(metadata|foreignobject|switch)$/i.test(e.tagName))e.replaceWith(...(e.tagName.toLowerCase()==='switch'?e.children:[]))});
   root.removeAttribute('width');root.removeAttribute('height');
   out[key]={svg:new XMLSerializer().serializeToString(root),box:[x0,y0,x1,y1]};
 }
 return {out};
}"""
# getPathData polyfill-free: Chrome has no getPathData, so normalise with svgelements beforehand for split leaves
from svgelements import Path as SP
def norm(txt,leaf_idx): return txt
def keyed(f):
  r=cls(f); sp={}
  for tok in (OV.get(f[7:]) or '').split():
    idx,k=tok.split('=')
    if k[0]=='@': sp[idx]=list(k[1:]); r.pop(int(idx),None); continue
    for p in idx.split(','):
      a,_,b=p.partition('-')
      for i in range(int(a),int(b or a)+1): r[i]=k
  g={}
  for i,k in r.items(): g.setdefault(k,[]).append(i)
  for ks in sp.values():
    for k in ks: g.setdefault(k,[])
  return g,sp
if __name__=='__main__':
  res=[]
  with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg=b.new_page(); pg.set_content('<body></body>')
    v=open('/home/claude/emoji-maker-/vendor/svgpath.min.js').read(); pg.add_script_tag(content='var module={exports:{}},exports=module.exports;'+v+';window.svgpath=window.svgpath||(typeof module.exports==="function"?module.exports:module.exports.default)'); print(pg.evaluate('typeof window.svgpath'))
    A=json.load(open('animals.json')); L.update(A['leaves'])
    for f,e,lab,sg in D['faces']+[x for x in A['faces'] if x[0][7:] in OV]:
      if f[7:] in SKIP: continue
      g,sp=keyed(f); comp,gone=together(f[7:],g); also=set(ALSO.get(f[7:],'').split())
      for n,ks in comp.items(): g[n]=sorted({i for k in ks for i in g[k]})
      for k in gone-also: g.pop(k)
      r=pg.evaluate(JS,[open(f'svg/{f}.svg').read(),g,sp,comp])
      if r.get('error'): print(f,r['error']); continue
      for k,v in r['out'].items(): res.append(dict(hex=f[7:],e=e,label=lab,kind=KIND[k[0]],key=k,svg=v['svg'],box=v['box']))
    b.close()
  json.dump(res,open('parts_raw.json','w'),ensure_ascii=False); 
  import collections; print(len(res),collections.Counter(r['kind'] for r in res))
