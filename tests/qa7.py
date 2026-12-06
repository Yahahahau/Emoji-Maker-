import math,random,re,json
from playwright.sync_api import sync_playwright
R=[]
def ok(n,c,i=''):
  R.append((n,bool(c))); print(('PASS' if c else 'FAIL'),n,'' if c else i)
random.seed(3)
def anchors(d): return len(re.findall(r'C',d))+1
with sync_playwright() as p:
  b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
  pg=b.new_page(viewport={'width':1440,'height':900}); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
  pg.route('**/fonts.*/**', lambda r: r.abort())
  pg.goto('file://'+__import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__),'..','dist','index.html'))); pg.wait_for_function('window.APP_READY'); pg.evaluate('window.APP_READY')
  cdp=pg.context.new_cdp_session(pg)
  pg.evaluate("()=>{ DOC.setItems([]); DOC.commit(); DOC.emit('items'); }")
  def draw(pts, ptype='mouse', force=None, setup=None):
    pg.evaluate("ED.setTool('pen')")
    if setup: pg.evaluate(setup)
    ev=lambda t,x,y,f: cdp.send('Input.dispatchMouseEvent',dict({'type':t,'x':x,'y':y,'button':'left','buttons':1 if t!='mouseReleased' else 0,'clickCount':1,'pointerType':ptype}, **({'force':f} if f is not None else {})))
    ev('mousePressed',*pts[0], force[0] if force else None)
    for i,q in enumerate(pts[1:],1): ev('mouseMoved',*q, force[i] if force else None)
    ev('mouseReleased',*pts[-1], force[-1] if force else None)
    pg.wait_for_timeout(120)
    return pg.evaluate("(()=>{const it=DOC.items[DOC.items.length-1]; return it && {s:it.s, ink:it.ink, n:DOC.items.length, id:it.id}})()")
  circ=[(700+120*math.cos(t/90*2*math.pi)+random.uniform(-2,2), 420+120*math.sin(t/90*2*math.pi)+random.uniform(-2,2)) for t in range(0,92)]
  for pre in ['off','low','medium','high']:
    pg.evaluate(f"()=>{{ ED.pen.set=Object.assign({{}},INK.PRESETS['{pre}']); ED.pen.auto=true; }}")
    it=draw(circ); d=re.search(r'd="([^"]+)"',it['s']).group(1)
    print('   ',pre,'anchors',anchors(d))
    if pre=='medium': med=anchors(d)
    if pre=='off': off=anchors(d)
  ok('vector path with Bézier curves (C commands)', 'C' in d and 'stroke-width' in it['s'])
  ok('smoothing reduces anchors (off > medium)', off>med*2, (off,med))
  ok('medium circle compact (<=14 anchors)', med<=14, med)
  ok('stroke stores samples for re-smoothing', it['ink'] and len(it['ink']['raw'])>20)
  # sharp corner preserved: V shape
  pg.evaluate("()=>{ ED.pen.set=Object.assign({},INK.PRESETS.medium); }")
  V=[(500+i*3+random.uniform(-.8,.8),300+i*4) for i in range(40)]+[(620+i*3+random.uniform(-.8,.8),460-i*4) for i in range(1,40)]
  it=draw(V); 
  corner=pg.evaluate("""(id)=>{ const it=DOC.find(id); const r=INK.refine(it.ink.raw,it.ink.set,it.ink.u); return r.corners; }""", it['id'])
  ok('sharp V corner preserved', corner==1, corner)
  # fast vs slow drawing give similar anchor counts
  slow=[(400+i*1.5, 600+30*math.sin(i/25)) for i in range(200)]; fast=slow[::8]
  a1=anchors(re.search(r'd="([^"]+)"',draw(slow)['s']).group(1)); a2=anchors(re.search(r'd="([^"]+)"',draw(fast)['s']).group(1))
  ok('speed-consistent (slow vs fast anchors close)', abs(a1-a2)<=2, (a1,a2))
  # tiny detail / dot
  it=draw([(900,200),(900.4,200.2)]); ok('tap makes a dot', '<circle' in it['s'])
  # long continuous stroke performance
  long=[(300+ (i%600), 250+ (i//600)*40 + 15*math.sin(i/15)) for i in range(2400)]
  t=pg.evaluate("performance.now()"); it=draw(long); t2=pg.evaluate("performance.now()")
  ok('long stroke (2400 samples) completes', it and anchors(re.search(r'd="([^"]+)"',it['s']).group(1))<200)
  fin=pg.evaluate("""(id)=>{ const it=DOC.find(id); const t=performance.now(); INK.build(it.ink.raw,{set:it.ink.set,u:it.ink.u,width:8,color:'#000',pressure:false}); return performance.now()-t; }""", it['id'])
  ok('final refinement fast (<60ms)', fin<60, fin)
  # undo / redo
  n=pg.evaluate('DOC.items.length'); pg.evaluate("ED.setTool('select')"); pg.keyboard.press('Control+z'); pg.wait_for_timeout(80)
  ok('undo removes stroke', pg.evaluate('DOC.items.length')==n-1); pg.keyboard.press('Control+Shift+z'); pg.wait_for_timeout(80)
  ok('redo restores stroke', pg.evaluate('DOC.items.length')==n)
  # re-smoothing an existing stroke + undo
  pg.evaluate("()=>{ ED.pen.set=Object.assign({},INK.PRESETS.off); }"); it=draw(circ); pg.evaluate("ED.setTool('select')")
  pg.evaluate(f"DOC.select(['{it['id']}'])"); pg.wait_for_timeout(150)
  s0=pg.evaluate(f"DOC.find('{it['id']}').s"); xy0=pg.evaluate(f"(()=>{{const i=DOC.find('{it['id']}');return [i.x,i.y,i.w,i.h]}})()")
  pg.click('[data-inkp=high]'); pg.wait_for_timeout(100); s1=pg.evaluate(f"DOC.find('{it['id']}').s")
  ok('inspector re-smooth (Off→High) rebuilds path', anchors(s1)<anchors(s0)/3, (anchors(s0),anchors(s1)))
  pg.keyboard.press('Control+z'); pg.wait_for_timeout(100)
  ok('undo restores original stroke', pg.evaluate(f"DOC.find('{it['id']}').s")==s0)
  pg.keyboard.press('Control+Shift+z'); pg.wait_for_timeout(100)
  ok('redo re-applies smoothing', pg.evaluate(f"DOC.find('{it['id']}').s")==s1)
  # width change keeps position
  PT="""(id)=>{ const i=DOC.find(id), vb=i.vb.split(' ').map(Number), p=i.ink.raw[0]; const [ox,oy]=TF.ap(TF.linear(i),(p[0]-vb[0]-vb[2]/2)*i.w/vb[2],(p[1]-vb[1]-vb[3]/2)*i.h/vb[3]); return [i.x+ox,i.y+oy,i.w]; }"""
  q0=pg.evaluate(PT,it['id']); pg.evaluate(f"ED.inkApply(DOC.find('{it['id']}'),{{w:30}})"); q1=pg.evaluate(PT,it['id'])
  ok('wider stroke grows box without moving the artwork', abs(q1[0]-q0[0])<0.05 and abs(q1[1]-q0[1])<0.05 and q1[2]>q0[2], (q0,q1))
  # inspector width slider present & color button
  ok('inspector has pen stroke section', pg.locator('[data-f=inkW]').count()==1 and pg.locator('[data-cpick=ink]').count()==1)
  # manual smoothing of a non-pen path
  pg.evaluate("()=>{ const it=DOC.addAsset('tw-2b50',300,300,200); DOC.select([it.id]); }"); pg.wait_for_timeout(100)
  if pg.evaluate("document.querySelector('[data-sechead=paths]').getAttribute('aria-expanded')")=='false': pg.click('[data-sechead=paths]'); pg.wait_for_timeout(200)
  pg.click('[data-sp=high]'); pg.wait_for_timeout(100)
  ok('smooth path on an asset converts + refits', pg.evaluate("!!DOC.selected()[0].geo"))
  # node editing drops stale samples
  pg.evaluate(f"DOC.select(['{it['id']}'])"); pg.evaluate("ED.setMode('nodes')"); pg.evaluate("ED.applyMode()")
  ok('node-edited stroke keeps path, drops stale samples', pg.evaluate(f"(()=>{{const i=DOC.find('{it['id']}');return !!i.geo && !i.ink}})()"))
  # export + re-import
  svg=pg.evaluate("R.exportSVG({})")
  ok('export available', svg is not None, 'no export fn')
  if svg:
    ok('export contains vector paths', svg.count('<path')>3 and 'C' in svg)
    rid=pg.evaluate("""(svg)=>{ const d=new DOMParser().parseFromString(svg,'image/svg+xml').documentElement; const m=AS.addUpload('reimport',d.getAttribute('viewBox'),d.innerHTML); return DOC.addAsset(m.id,256,256,200).id; }""", svg)
    pg.wait_for_timeout(150)
    re_ok=pg.evaluate("id=>{ const g=R.nodes.get(id); const n=g?g.g.querySelectorAll('path').length:0; DOC.remove([id]); return n; }", rid)
    ok('exported SVG re-imports with its paths', re_ok>3, re_ok)
  # pressure: pen pointer with varying force → filled outline
  pg.evaluate("()=>{ ED.pen.set=Object.assign({},INK.PRESETS.medium); ED.pen.pressure=true; ED.pen.width=16; }")
  wave=[(300+i*4, 700+20*math.sin(i/8)) for i in range(80)]; force=[0.1+0.85*abs(math.sin(i/25)) for i in range(80)]
  it=draw(wave,'pen',force)
  ok('stylus pressure → variable-width filled outline', it['ink']['pr'] and 'fill="' in it['s'] and 'stroke-width' not in it['s'], it['s'][:120])
  it=draw(wave,'mouse')
  ok('mouse → constant width (no fake pressure)', not it['ink']['pr'] and 'stroke-width' in it['s'])
  it=draw(wave,'pen',[0.5]*80)
  ok('pen without pressure variation → constant width', not it['ink']['pr'])
  pg.evaluate("()=>{ ED.pen.pressure=false; }"); it=draw(wave,'pen',force)
  ok('pressure toggle off respected', not it['ink']['pr'])
  # auto smoothing off keeps original
  pg.evaluate("()=>{ ED.pen.auto=false; ED.pen.set=Object.assign({},INK.PRESETS.high); }"); it=draw(circ)
  ok('auto-smoothing off → original detail kept', anchors(re.search(r'd="([^"]+)"',it['s']).group(1))>40)
  pg.evaluate("()=>{ ED.pen.auto=true; }")
  # save + reload keeps ink data
  pg.evaluate("IO.quickSave && IO.quickSave()"); pg.wait_for_timeout(600)
  pg.reload(); pg.wait_for_function('window.APP_READY'); pg.evaluate('window.APP_READY'); pg.wait_for_timeout(300)
  ok('reload keeps pen strokes + samples', pg.evaluate("DOC.items.some(i=>i.ink && i.ink.raw.length>10)"))
  # pen panel UI
  pg.click('#tPen'); pg.wait_for_timeout(250)
  ok('pen panel: presets + preview', pg.locator('#penPop [data-penpre]').count()==5 and pg.evaluate("document.querySelector('#penPop .penPrev svg .res path')!==null"))
  a_med=pg.evaluate("document.querySelector('#penPop .penPrev .note').textContent")
  pg.click('#penPop [data-penpre=off]'); a_off=pg.evaluate("document.querySelector('#penPop .penPrev .note').textContent")
  ok('preview updates with preset', a_med!=a_off, (a_med,a_off))
  pg.click('#penPop .ppAdv summary'); pg.wait_for_timeout(100)
  ok('advanced sliders (5) visible', pg.locator('#penPop [data-inkset]').count()==5 and pg.locator('#penPop [data-inkset=smooth]').is_visible())
  pg.fill('#penPop [data-inkset=smooth]','63'); pg.dispatch_event('#penPop [data-inkset=smooth]','input')
  ok('editing a slider switches to Custom', pg.evaluate("ED.pen.preset")=='custom' and pg.evaluate("document.querySelector('#penPop [data-penpre=custom]').classList.contains('on')"))
  ok('no page errors', not errs, errs)
  b.close()
print(f"\n{sum(1 for _,v in R if v)}/{len(R)} passed")
