import json,sys
from playwright.sync_api import sync_playwright
VPS=[('phone-s',360,740,True),('phone-l',430,932,True),('ipad-p',820,1180,True),('ipad-l',1180,820,True),('desktop',1440,900,False)]
SETUP="()=>{ DOC.setItems([]); const a=DOC.addAsset('tw-1f97a',256,256,260); DOC.select([a.id]); DOC.commit(); DOC.emit('items'); }"
SC=[
 ('settings',"IO.settings()",'#modalBox'),
 ('export',"IO.exportDialog()",'#modalBox'),
 ('projects',"IO.projects()",'#modalBox'),
 ('credits',"IO.credits()",'#modalBox'),
 ('dedup',"DDUI.open()",'#modalBox'),
 ('check',"(async()=>{ ED.setMode && 0; const it=DOC.selected()[0]; await EXT.extractSelected(); const g=DOC.selected()[0]; await UI.checkDialog(g); })()",'#modalBox'),
 ('inspectAsset',"UI.inspectItem(DOC.selected()[0])",'#modalBox'),
 ('menuMore',"document.getElementById('bMore').click()",'#pop'),
 ('ctxMenu',"UI.contextMenu(200,300,DOC.selected()[0].id)",'#pop'),
 ('penPanel',"document.getElementById(UI.isMobile()?'tPen':'tPen').click()",'#penPop'),
 ('penAdv',"(()=>{document.getElementById('tPen').click(); setTimeout(()=>{const d=document.querySelector('#penPop .ppAdv'); d.open=true;},150);})()",'#penPop'),
 ('shapePanel',"document.getElementById('tShape').click()",'#penPop'),
 ('colorStudio',"CS.open({color:'#ff8800',title:'Test',anchor:document.getElementById('bExport')})",'#cstudio'),
 ('inspector',"UI.showInspector('props')",'#inspector'),
 ('layers',"UI.showInspector('layers')",'#inspector'),
 ('library',"(()=>{ if(UI.isMobile()) document.querySelector('#mNav [data-nav=lib], #mNav button').click(); })()",'#library'),
 ('nodesBar',"ED.setMode('nodes')",'#modeBar'),
 ('warpBar',"ED.setMode('warp')",'#modeBar'),
]
ONLY=sys.argv[1] if len(sys.argv)>1 else None
MEASURE="""(sel)=>{
 const vw=innerWidth, vh=innerHeight, root=document.querySelector(sel); const out={issues:[]};
 if(!root){ out.missing=true; return out; }
 const vis=e=>{const s=getComputedStyle(e); if(s.display==='none'||s.visibility==='hidden'||+s.opacity===0) return false; const r=e.getBoundingClientRect(); return r.width>0&&r.height>0;};
 if(!vis(root)){ out.hidden=true; return out; }
 const R=root.getBoundingClientRect(); out.box=[Math.round(R.x),Math.round(R.y),Math.round(R.width),Math.round(R.height)];
 if(R.left<-1||R.right>vw+1) out.issues.push('container off-screen horizontally '+Math.round(R.left)+'..'+Math.round(R.right));
 if(R.top<-1||R.bottom>vh+1) out.issues.push('container off-screen vertically '+Math.round(R.top)+'..'+Math.round(R.bottom));
 const clipAnc=e=>{ for(let p=e.parentElement;p&&p!==document.body;p=p.parentElement){ const s=getComputedStyle(p); if(/(auto|scroll|hidden|clip)/.test(s.overflowX)) return p; } return null; };
 root.querySelectorAll('*').forEach(e=>{ if(!vis(e)) return; const r=e.getBoundingClientRect(); const s=getComputedStyle(e);
   if((e.scrollWidth>e.clientWidth+2) && /(auto|scroll)/.test(s.overflowX) && !e.matches('.chips,.chipRow,.libTabs,.catRow,[data-hscroll]') ) out.issues.push('h-scroll: '+(e.id||e.className||e.tagName).toString().slice(0,40)+' '+e.scrollWidth+'>'+e.clientWidth);
   const a=clipAnc(e); const ar=a?a.getBoundingClientRect():{left:0,right:vw,top:0,bottom:vh};
   if(!a && (r.right>vw+1||r.left<-1)) out.issues.push('off-screen: '+(e.id||e.className||e.tagName).toString().slice(0,40)+' '+Math.round(r.left)+'..'+Math.round(r.right));
   if(e.matches('button,[role=button],input[type=checkbox],summary,a[href]') && !e.closest('.swatches,.csSw,.palRow')){
     if(r.right<ar.left||r.left>ar.right) return;
     const m=Math.min(r.width,r.height); if(m<28) out.issues.push('small target '+Math.round(r.width)+'x'+Math.round(r.height)+': '+(e.getAttribute('aria-label')||e.dataset.act||e.textContent.trim()||e.className||e.outerHTML.slice(0,60)).toString().slice(0,60));
   }
   // text clipping: single-line elements whose text overflows without ellipsis
   if(e.children.length===0 && e.textContent.trim() && e.scrollWidth>e.clientWidth+2 && s.overflow==='hidden' && s.textOverflow!=='ellipsis') out.issues.push('clipped text: '+e.textContent.trim().slice(0,30));
 });
 // overlapping buttons
 const bs=[...root.querySelectorAll('button')].filter(vis).map(b=>[b,b.getBoundingClientRect()]);
 for(let i=0;i<bs.length;i++)for(let j=i+1;j<bs.length;j++){ const [a,p]=bs[i],[c,q]=bs[j]; if(a.contains(c)||c.contains(a)) continue; const ox=Math.min(p.right,q.right)-Math.max(p.left,q.left), oy=Math.min(p.bottom,q.bottom)-Math.max(p.top,q.top); if(ox>4&&oy>4) out.issues.push('overlap: '+(a.textContent.trim()||a.getAttribute('aria-label')||'').slice(0,18)+' / '+(c.textContent.trim()||c.getAttribute('aria-label')||'').slice(0,18)); }
 out.pageH=document.documentElement.scrollWidth>vw+1?'PAGE H-SCROLL '+document.documentElement.scrollWidth:'';
 out.issues=[...new Set(out.issues)];
 return out; }"""
res={}
with sync_playwright() as p:
  b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
  for name,w,h,touch in VPS:
    ctx=b.new_context(viewport={'width':w,'height':h},has_touch=touch,is_mobile=touch and w<600,device_scale_factor=2)
    pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.route('**/fonts.*/**', lambda r: r.abort())
    pg.goto('file://'+__import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__),'..','dist','index.html'))); pg.wait_for_function('window.APP_READY'); pg.evaluate('window.APP_READY')
    for sc,js,sel in SC:
      if ONLY and ONLY not in sc: continue
      pg.keyboard.press('Escape'); pg.evaluate("()=>{ try{IO.closeModal()}catch(e){} try{UI.closeFloating()}catch(e){} try{ED.cancelMode()}catch(e){} try{CS.close&&CS.close()}catch(e){} }")
      pg.evaluate(SETUP); pg.wait_for_timeout(80)
      try: pg.evaluate(js)
      except Exception as e: res[(name,sc)]={'err':str(e)[:100]}; continue
      pg.wait_for_timeout(500)
      m=pg.evaluate(MEASURE,sel); res[(name,sc)]=m
      if ONLY: pg.screenshot(path=f'/tmp/au_{name}_{sc}.png')
      pg.evaluate("()=>{ try{IO.closeModal()}catch(e){} try{UI.closeFloating()}catch(e){} try{ED.cancelMode()}catch(e){} try{CS.cancel?CS.cancel():(CS.close&&CS.close())}catch(e){} }"); pg.wait_for_timeout(60)
    if errs: print(name,'ERRORS',errs[:3])
    ctx.close()
  b.close()
for (v,sc),m in res.items():
  iss=m.get('issues') or []
  flag='hidden' if m.get('hidden') else 'missing' if m.get('missing') else m.get('err','')
  if iss or flag or m.get('pageH'): print(f'{v:8s} {sc:13s} {flag} {m.get("pageH","")} box={m.get("box")}', *iss[:8], sep='\n   ' if iss else ' ')
print('scenarios',len(res))
