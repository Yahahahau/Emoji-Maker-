"""Low-detail zoom, and saving a picture inside Sekai (mock host + the style Sekai really injects)."""
from lib import *
from playwright.sync_api import sync_playwright
R=[]
def ok(n,c,i=''): R.append((n,bool(c))); print(('PASS' if c else 'FAIL'),n,'' if c else i)
T=os.path.join(ROOT,'tests')
game=open(ROOT+'/dist-sekai/index.html').read().replace('<head>','<head>'+open(T+'/sekai_injected.html').read(),1); open('/tmp/sekai_game.html','w').write(game)
HOST="""<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0"><iframe id="f" sandbox="allow-scripts allow-same-origin allow-popups allow-downloads" style="border:0;width:100vw;height:100vh;display:block"></iframe><script>
window.mode='ok';window.calls=[];fetch('sekai_game.html').then(r=>r.text()).then(t=>{f.src=URL.createObjectURL(new Blob([t],{type:'text/html'}))});
addEventListener('message',e=>{const m=e.data;if(!m||m.origin!=='sekai_gaming_iframe_api'||m.type!=='upload_image')return;calls.push(m);const d=mode==='ok'?{hostUrl:'https://prod-data.sekai.chat/u/x.png'}:{error:'no'};setTimeout(()=>e.source.postMessage({origin:'sekai_gaming_iframe_api',type:'receive_upload_image',taskId:m.taskId,data:d},'*'),80)})</script>"""
open('/tmp/sekai_host.html','w').write(HOST)
import threading,http.server,functools
class H(http.server.SimpleHTTPRequestHandler):
  def log_message(s,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',8791),functools.partial(H,directory='/tmp')); threading.Thread(target=srv.serve_forever,daemon=True).start()
def same(pg):  # is the bitmap exactly over the place where the SVG artboard belongs?
  return pg.evaluate("(()=>{const w=document.getElementById('canvasWrap').getBoundingClientRect(),[x,y]=ED.toScr(0,0),v=ED.vp.z,c=document.getElementById('lod').getBoundingClientRect();return [c.left-w.left<=x+.6,c.top-w.top<=y+.6,c.width>=512*v-1.5]})()")
with sync_playwright() as p:
  b=launch(p)
  for dist in ('dist','dist-sekai'):
    errs=[]; pg=page(b,{'width':1180,'height':820},dist=dist,errs=errs); pg.click('[data-tpl=cat]'); pg.wait_for_timeout(1700)
    ok(f'{dist}: bitmap ready when idle', pg.evaluate('LOD.fresh && !LOD.on')); z0=pg.evaluate('ED.vp.z')
    pg.mouse.move(590,400); pg.keyboard.down('Control')
    for _ in range(6): pg.mouse.wheel(0,-60); pg.wait_for_timeout(16)
    pg.wait_for_timeout(30); st=pg.evaluate("[LOD.on,document.getElementById('stage').style.opacity,document.getElementById('ovl').style.opacity]")
    ok(f'{dist}: zooming shows only the bitmap', st==[True,'0','0'], st); ok(f'{dist}: bitmap sits where the artboard is', all(same(pg)), same(pg)); pg.screenshot(path=f'/tmp/lod_on_{dist}.png')
    pg.keyboard.up('Control'); pg.wait_for_timeout(500); ok(f'{dist}: sharp SVG back after the gesture', pg.evaluate("!LOD.on && !document.getElementById('lod').classList.contains('on') && document.getElementById('stage').style.opacity==='' && ED.vp.z>%f"%z0)); pg.screenshot(path=f'/tmp/lod_off_{dist}.png')
    # a tap that lands while the view is still gliding picks what is under the finger
    pg.evaluate("ED.fit(0,true)"); pg.wait_for_timeout(330); x,y=pg.evaluate("(()=>{const w=document.getElementById('canvasWrap').getBoundingClientRect(),[a,b]=ED.toScr(256,60);return [w.left+a,w.top+b]})()"); pg.mouse.click(x,y); pg.wait_for_timeout(200)
    ok(f'{dist}: tap during a glide selects the crown', pg.evaluate("DOC.selected()[0]&&DOC.selected()[0].ref")=='na-1f451', pg.evaluate("DOC.selected().map(i=>i.ref)"))
    pg.evaluate("DOC.items[0].x+=30;DOC.commit();DOC.emit('all')"); ok(f'{dist}: an edit marks the bitmap old', not pg.evaluate('LOD.fresh')); pg.wait_for_timeout(1200); ok(f'{dist}: and it is repainted', pg.evaluate('LOD.fresh'))
    # dialogs keep the keyboard focus
    pg.focus('#bExport'); pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
    for _ in range(40): pg.keyboard.press('Tab')
    ok(f'{dist}: Tab stays in the dialog', pg.evaluate("document.querySelector('#modalBox').contains(document.activeElement)")); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    ok(f'{dist}: Escape closes it, focus returns', pg.evaluate("document.activeElement.id==='bExport' && !document.querySelector('#modal').classList.contains('show')"), pg.evaluate('document.activeElement.id'))
    noname=pg.evaluate("[...document.querySelectorAll('button,input,a')].filter(e=>e.offsetParent&&!(e.getAttribute('aria-label')||e.textContent.trim()||e.labels&&e.labels.length)).map(e=>e.outerHTML.slice(0,90))"); ok(f'{dist}: every control has a name', not noname, noname[:3])
    ok(f'{dist}: no errors', not errs, errs[:3]); pg.context.close()
  for w,h in ((320,640),(768,1024),(1024,768),(1440,900)):
    pg=page(b,{'width':w,'height':h},touch=w<1000); pg.wait_for_timeout(900); ok(f'{w}px: nothing wider than the screen', pg.evaluate("document.documentElement.scrollWidth<=innerWidth && ['.tbL','.tbM','.tbR','#starter'].every(s=>{const r=document.querySelector(s).getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1})")); pg.screenshot(path=f'/tmp/w{w}.png'); pg.context.close()
  # inside Sekai
  c=b.new_context(viewport={'width':390,'height':700},has_touch=True,is_mobile=True,device_scale_factor=2,permissions=['clipboard-read','clipboard-write']); pg=c.new_page(); fonts(pg); pg.route('https://prod-data.sekai.chat/**',lambda r:r.fulfill(body='img')); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
  pg.goto('http://127.0.0.1:8791/sekai_host.html'); pg.wait_for_function("document.getElementById('f').src"); 
  fr=None
  for _ in range(60):
    pg.wait_for_timeout(100); fr=next((f for f in pg.frames if f.url.startswith('blob:')),None)
    if fr and fr.evaluate('!!window.APP_READY'): break
  fr.evaluate('window.APP_READY'); pg.wait_for_timeout(700); fr.evaluate("STARTER.useTpl('cool')"); pg.wait_for_timeout(1000)
  fr.click('#nLib'); pg.wait_for_timeout(1300); g=fr.evaluate("(()=>{const L=document.getElementById('library').getBoundingClientRect(),F=document.querySelector('.pFoot').getBoundingClientRect(),A=document.getElementById('artboard').getBoundingClientRect(),V=getComputedStyle(document.getElementById('library')).visibility;return [L.top,F.bottom,A.bottom,innerHeight,V]})()")
  ok('Sekai style injected: sheet still opens at half, footer on screen, artboard above', 200<g[0]<330 and abs(g[1]-g[3])<3 and g[2]<=g[0]+1 and g[4]=='visible', g); pg.screenshot(path='/tmp/sk_sheet.png')
  fr.click('#library [data-close-sheet]'); pg.wait_for_timeout(900); ok('Sekai style injected: sheet closes', fr.evaluate("getComputedStyle(document.getElementById('library')).visibility")=='hidden')
  fr.click('#bExport'); pg.wait_for_timeout(500); fr.click('#exGo'); pg.wait_for_timeout(1200); pg.screenshot(path='/tmp/sk_save.png')
  ok('save opens the picture page, app stays', fr.evaluate("!!document.querySelector('#spFull')&&DOC.items.length===3"))
  fr.click('#spFull'); pg.wait_for_timeout(700); r=fr.evaluate("(()=>{const i=document.querySelector('#picView img'),q=i.getBoundingClientRect(),s=getComputedStyle(i);const t=document.elementFromPoint(q.x+q.width/2,q.y+q.height/2)===i;return [q.left>=0&&q.right<=innerWidth&&q.top>=0&&q.bottom<=innerHeight,q.width,t,i.naturalWidth,s.userSelect,s.touchAction,i.src.slice(0,5)]})()")
  ok('full-screen picture fits, is on top, can be held', r[0] and r[1]>300 and r[2] and r[3]>=1024 and r[4]=='auto' and r[5]=='auto', r); pg.screenshot(path='/tmp/sk_full.png')
  ok('nothing cancels press-and-hold', fr.evaluate("(()=>{const i=document.querySelector('#picView img');return ['touchstart','contextmenu','pointerdown'].every(t=>i.dispatchEvent(new (t==='contextmenu'?MouseEvent:t==='pointerdown'?PointerEvent:Event)(t,{bubbles:true,cancelable:true})))})()"))
  fr.click('#pvBack'); pg.wait_for_timeout(400); ok('Back returns to the save page with the work intact', fr.evaluate("!document.querySelector('#picView')&&!!document.querySelector('#spFull')&&DOC.items.length===3"))
  pg.evaluate("window.mode='bad'"); fr.click('#spLink'); pg.wait_for_timeout(500); ok('link refused: message and retry', fr.evaluate("!document.querySelector('#spLink').disabled && !document.querySelector('#spOpen')"))
  pg.evaluate("window.mode='ok'"); fr.click('#spLink'); pg.wait_for_timeout(500); ok('link: opens and copies', fr.evaluate("document.querySelector('#spOpen').href")=='https://prod-data.sekai.chat/u/x.png' and pg.evaluate("calls.length===2&&calls[1].data.image.startsWith('data:image/png;base64')")); pg.screenshot(path='/tmp/sk_link.png')
  ok('Sekai frame: no errors', not errs, errs[:3]); b.close()
print(sum(c for _,c in R),'/',len(R))
