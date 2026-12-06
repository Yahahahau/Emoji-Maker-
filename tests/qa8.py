from playwright.sync_api import sync_playwright
R=[]
def ok(n,c,i=''):
  R.append((n,bool(c))); print(('PASS' if c else 'FAIL'),n,'' if c else i)
CNT="document.querySelectorAll('.rpl').length"
def center(pg,sel): return pg.evaluate(f"(()=>{{const r=document.querySelector('{sel}').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2,r.width,r.height]}})()")
with sync_playwright() as p:
  b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
  pg=b.new_page(viewport={'width':1440,'height':900}); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
  pg.route('**/fonts.*/**', lambda r: r.abort())
  pg.goto('file://'+__import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__),'..','dist','index.html'))); pg.wait_for_function('window.APP_READY'); pg.evaluate('window.APP_READY')
  # icon button, pressed at an off-centre point
  x,y,w,h=center(pg,'#bZoomIn'); z0=pg.evaluate('ED.vp.z')
  pg.mouse.move(x-6,y+4); pg.mouse.down(); pg.wait_for_timeout(60)
  info=pg.evaluate("""(()=>{const r=document.querySelector('#bZoomIn .rpl'); if(!r) return null; const b=document.querySelector('#bZoomIn').getBoundingClientRect(), q=r.getBoundingClientRect(), L=document.querySelector('#bZoomIn .rplL'); return {cx:q.x+q.width/2-b.x, cy:q.y+q.height/2-b.y, w:b.width, ov:getComputedStyle(L).overflow, br:getComputedStyle(L).borderRadius, pe:getComputedStyle(L).pointerEvents};})()""")
  ok('ripple appears at the pointer position (mouse)', info and abs(info['cx']-(w/2-6))<2 and abs(info['cy']-(h/2+4))<2, info)
  ok('ripple clipped to button shape', info and info['ov']=='hidden' and info['br']!='0px', info)
  ok('ripple does not take pointer events', info and info['pe']=='none')
  pg.mouse.up(); pg.wait_for_timeout(150)
  ok('button action still fires', pg.evaluate('ED.vp.z')>z0)
  pg.wait_for_timeout(900); ok('ripple removed after release', pg.evaluate(CNT)==0)
  # other shapes: primary (export), segmented control, library tile, round toggle-able tool btn
  for sel in ['#bExport','.libTabs button','.tile','#tPen']:
    try:
      x,y,_,_=center(pg,sel); pg.mouse.move(x,y); pg.mouse.down(); pg.wait_for_timeout(40)
      has=pg.evaluate(f"!!document.querySelector('{sel} .rpl')"); pg.mouse.up(); pg.keyboard.press('Escape'); pg.wait_for_timeout(50)
      ok(f'ripple on {sel}', has)
    except Exception as e: ok(f'ripple on {sel}', False, str(e)[:80])
  pg.evaluate("IO.closeModal()"); pg.evaluate("UI.closeFloating && UI.closeFloating()"); pg.wait_for_timeout(900)
  # rapid repeated clicks
  x,y,_,_=center(pg,'#bZoomOut')
  for i in range(12): pg.mouse.click(x+(i%3)-1,y)
  ok('rapid clicks: at most 4 ripples alive', pg.evaluate("document.querySelectorAll('#bZoomOut .rpl').length")<=4)
  pg.wait_for_timeout(1300); ok('rapid clicks: all cleaned up', pg.evaluate(CNT)==0)
  # disabled button
  x,y,_,_=center(pg,'#bRedo'); pg.mouse.click(x,y); ok('no ripple on disabled button', pg.evaluate("!document.querySelector('#bRedo .rpl')") or not pg.evaluate("document.querySelector('#bRedo').disabled"))
  # not on canvas / sliders
  pg.mouse.click(700,450); ok('no ripple on canvas', pg.evaluate(CNT)==0)
  # keyboard
  pg.focus('#bZoomIn'); pg.keyboard.press('Enter'); pg.wait_for_timeout(30)
  k=pg.evaluate("""(()=>{const r=document.querySelector('#bZoomIn .rpl'); if(!r) return null; const b=document.querySelector('#bZoomIn').getBoundingClientRect(), q=r.getBoundingClientRect(); return [q.x+q.width/2-b.x-b.width/2, q.y+q.height/2-b.y-b.height/2];})()""")
  ok('keyboard activation → centred ripple', k and abs(k[0])<1.5 and abs(k[1])<1.5, k)
  # app reduce-motion setting
  pg.wait_for_timeout(900); pg.evaluate("ED.setOpt('reduce',true)"); x,y,_,_=center(pg,'#bZoomIn'); pg.mouse.move(x,y); pg.mouse.down()
  ok('app "Reduce motion" → no ripple', pg.evaluate(CNT)==0); pg.mouse.up(); pg.evaluate("ED.setOpt('reduce',false)")
  ok('no page errors', not errs, errs); pg.close()
  # system reduced motion
  ctx=b.new_context(reduced_motion='reduce'); pg=ctx.new_page(); pg.route('**/fonts.*/**', lambda r: r.abort())
  pg.goto('file://'+__import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__),'..','dist','index.html'))); pg.wait_for_function('window.APP_READY'); pg.evaluate('window.APP_READY')
  x,y,_,_=center(pg,'#bZoomIn'); pg.mouse.move(x,y); pg.mouse.down(); ok('system reduced-motion → no ripple', pg.evaluate(CNT)==0); pg.mouse.up(); ctx.close()
  # touch
  ctx=b.new_context(viewport={'width':820,'height':1180},has_touch=True); pg=ctx.new_page(); pg.route('**/fonts.*/**', lambda r: r.abort())
  pg.goto('file://'+__import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__),'..','dist','index.html'))); pg.wait_for_function('window.APP_READY'); pg.evaluate('window.APP_READY')
  cdp=ctx.new_cdp_session(pg); x,y,_,_=center(pg,'#bZoomIn')
  cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x+3,'y':y}]}); pg.wait_for_timeout(50)
  ok('touch tap → ripple', pg.evaluate(CNT)>=1)
  cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]}); pg.wait_for_timeout(1000)
  ok('touch: ripple fades out', pg.evaluate(CNT)==0)
  b.close()
print(f"\n{sum(1 for _,v in R if v)}/{len(R)} passed")
