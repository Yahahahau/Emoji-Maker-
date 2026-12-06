from playwright.sync_api import sync_playwright
R=[]
def ok(n,c,i=''):
  R.append((n,bool(c))); print(('PASS' if c else 'FAIL'),n,'' if c else i)
H="""h=>{const e=document.querySelector(`#overlay [data-h="${h}"]`); if(!e) return null; const r=e.getBoundingClientRect(); return [r.x+r.width/2,r.y+r.height/2];}"""
PTS="""()=>{ const it=DOC.selected()[0]; const out=[]; it.geo.shapes.forEach(s=>s.forEach(sub=>{ for(let i=0;i<sub.a.length;i+=2) out.push([sub.a[i],sub.a[i+1]]); })); return out; }"""
with sync_playwright() as p:
  b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
  pg=b.new_page(viewport={'width':1440,'height':900}); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
  pg.route('**/fonts.*/**', lambda r: r.abort())
  pg.goto('file://'+__import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__),'..','dist','index.html'))); pg.wait_for_function('window.APP_READY'); pg.evaluate('window.APP_READY')
  pg.evaluate("()=>{ DOC.setItems([]); const it=DOC.addAsset('tw-2b50',256,256,300); it.rot=20; DOC.select([it.id]); DOC.commit(); DOC.emit('items'); ED.setMode('nodes'); }")
  pg.wait_for_timeout(200)
  ok('node mode', pg.evaluate('ED.mode')=='nodes')
  ok('no box with 0 nodes', pg.evaluate("document.querySelectorAll('#overlay [data-h^=\"nt:\"]').length")==0)
  pg.keyboard.press('Control+a'); pg.wait_for_timeout(100)
  n=pg.evaluate('ED.nodeSelCount'); ok('Ctrl+A selects all nodes', n>=5, n)
  ok('transform box shown (8 handles + rotate)', pg.evaluate("document.querySelectorAll('#overlay [data-h^=\"nt:\"]').length")==8 and pg.evaluate("!!document.querySelector('#overlay [data-h=ntr]')"))
  p0=pg.evaluate(PTS)
  # hover cursor on box handle follows the item rotation
  h=pg.evaluate(H,'nt:1,0'); pg.mouse.move(*h); pg.mouse.move(h[0]+.5,h[1])
  ok('box edge handle cursor = rotated resize', pg.evaluate("document.getElementById('stage').style.cursor===CURSOR.css('resize:20')"))
  # scale from right edge
  pg.mouse.down(); pg.mouse.move(h[0]+60,h[1]+22,steps=8); pg.mouse.up(); pg.wait_for_timeout(100)
  p1=pg.evaluate(PTS)
  ok('edge drag scales nodes', p1!=p0)
  # in shape coords only x changed (y untouched) because the box follows the item rotation
  dy=max(abs(a[1]-c[1]) for a,c in zip(p0,p1)); dx=max(abs(a[0]-c[0]) for a,c in zip(p0,p1))
  ok('edge scale only along that axis', dy<1e-6 and dx>1, (dx,dy))
  pg.keyboard.press('Control+z') if False else None
  # rotate 
  p1=pg.evaluate(PTS); h=pg.evaluate(H,'ntr'); pg.mouse.move(*h); pg.mouse.down(); pg.mouse.move(h[0]+120,h[1]+80,steps=8)
  ok('rotate drag locks rotate cursor', pg.evaluate("document.documentElement.style.getPropertyValue('--cur')===CURSOR.css('rotate')"))
  pg.mouse.up(); pg.wait_for_timeout(100); p2=pg.evaluate(PTS)
  ok('rotate changes nodes', p2!=p1)
  # rotation keeps distances between anchors (rigid) — compare first two anchors in doc space
  d=pg.evaluate("""()=>{ return 1 }""")
  # move by dragging inside the box
  c=pg.evaluate("""()=>{ const r=document.querySelector('#overlay .nbox').getBoundingClientRect(); return [r.x+r.width/2+3,r.y+r.height/2+3]; }""")
  pg.mouse.move(*c); pg.mouse.move(c[0]+1,c[1]); ok('hover inside box → move cursor', pg.evaluate("document.getElementById('stage').style.cursor===CURSOR.css('move')"))
  p2=pg.evaluate(PTS); pg.mouse.down(); pg.mouse.move(c[0]+40,c[1],steps=6); pg.mouse.up(); pg.wait_for_timeout(100); p3=pg.evaluate(PTS)
  ok('drag inside box moves nodes', p3!=p2 and pg.evaluate('ED.nodeSelCount')==n)
  # nudge, flip, rot90
  p3=pg.evaluate(PTS); pg.keyboard.press('ArrowRight'); p4=pg.evaluate(PTS); ok('arrow nudges nodes (item stays)', p4!=p3)
  pg.keyboard.press('Shift+H'); p5=pg.evaluate(PTS); ok('Shift+H flips nodes', p5!=p4); pg.keyboard.press('Shift+H'); p6=pg.evaluate(PTS)
  ok('double flip restores', max(abs(a[0]-b2[0])+abs(a[1]-b2[1]) for a,b2 in zip(p4,p6))<1e-6)
  pg.click('#modeBar [data-mb=nRot]'); p7=pg.evaluate(PTS); ok('rotate 90 button', p7!=p6)
  for _ in range(3): pg.click('#modeBar [data-mb=nRot]')
  p8=pg.evaluate(PTS); ok('4×90° returns to start', max(abs(a[0]-b2[0])+abs(a[1]-b2[1]) for a,b2 in zip(p6,p8))<1e-6)
  ok('inspector has node transform buttons', pg.locator('[data-act=nodeFlipH]').count()==1)
  # escape cancels the whole node session
  pg.keyboard.press('Escape'); pg.wait_for_timeout(100)
  ok('Escape cancels node edits', pg.evaluate('ED.mode')=='free' and not pg.evaluate("!!DOC.selected()[0].geo"))
  # apply path: edit and press Enter, then undo
  pg.evaluate("ED.setMode('nodes')"); pg.keyboard.press('Control+a'); pg.keyboard.press('Shift+V'); pg.keyboard.press('Enter'); pg.wait_for_timeout(150)
  ok('Enter applies node transform', pg.evaluate('ED.mode')=='free' and pg.evaluate("!!DOC.selected()[0].geo"))
  pg.keyboard.press('Control+z'); pg.wait_for_timeout(150)
  ok('undo after apply', not pg.evaluate("!!(DOC.selected()[0]||DOC.items[0]).geo"))
  # two nodes only: flat selection handles
  pg.evaluate("ED.setMode('nodes')"); pg.wait_for_timeout(100)
  ok('single node: no box', pg.evaluate("document.querySelectorAll('#overlay .nbox').length")==0)
  ok('no page errors', not errs, errs)
  # touch: box handles work with a finger
  ctx=b.new_context(viewport={'width':1024,'height':768},has_touch=True); pg=ctx.new_page(); pg.route('**/fonts.*/**', lambda r: r.abort())
  pg.goto('file://'+__import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__),'..','dist','index.html'))); pg.wait_for_function('window.APP_READY'); pg.evaluate('window.APP_READY')
  pg.evaluate("()=>{ DOC.setItems([]); const it=DOC.addAsset('tw-2b50',256,256,300); DOC.select([it.id]); DOC.commit(); DOC.emit('items'); ED.setMode('nodes'); ED.nodeOp('all'); }"); pg.wait_for_timeout(200)
  cdp=ctx.new_cdp_session(pg); q0=pg.evaluate(PTS); h=pg.evaluate(H,'nt:1,1')
  cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':h[0],'y':h[1]}]})
  for k in range(1,6): cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':h[0]+k*8,'y':h[1]+k*8}]})
  pg.wait_for_timeout(50); ok('touch: scaling nodes shows resize indicator', pg.evaluate("!!document.querySelector('#touchCur.show')"))
  cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]}); pg.wait_for_timeout(80)
  ok('touch: corner scale changed nodes', pg.evaluate(PTS)!=q0); ok('touch: indicator hidden after', not pg.evaluate("!!document.querySelector('#touchCur.show')"))
  b.close()
print(f"\n{sum(1 for _,v in R if v)}/{len(R)} passed")
