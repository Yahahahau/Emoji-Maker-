"""2.0: themes, starter tray, dice, sheets, version history, crash guard, storage fallback, command search, paste project. Both builds."""
import json
from lib import *
from playwright.sync_api import sync_playwright
R=[]
def ok(n,c,i=''): R.append((n,bool(c))); print(('PASS' if c else 'FAIL'),n,'' if c else i)
def drag(pg,panel,dy,steps=10,gap=12):
  pg.evaluate("""async([p,dy,n,gap])=>{const g=document.querySelector(p+' .grabZone'),r=g.getBoundingClientRect();g.setPointerCapture=()=>{};const f=(t,y)=>g.dispatchEvent(new PointerEvent(t,{bubbles:true,pointerId:7,clientX:r.x+60,clientY:y,pointerType:'touch'}));f('pointerdown',r.y+8);for(let i=1;i<=n;i++){await new Promise(k=>setTimeout(k,gap));f('pointermove',r.y+8+dy*i/n)}f('pointerup',r.y+8+dy)}""",[panel,dy,steps,gap])
with sync_playwright() as p:
  b=launch(p)
  for dist in ('dist','dist-sekai'):
    errs=[]; pg=page(b,{'width':1280,'height':800},dist=dist,errs=errs); pg.wait_for_timeout(700)
    ok(f'{dist}: tray shows 12 templates on an empty artboard', pg.evaluate("document.querySelectorAll('#starter.show .tpl').length")==12)
    for t in pg.evaluate('THEME.list'):
      pg.evaluate(f"THEME.set('{t}')"); pg.wait_for_timeout(420)
      ok(f'{dist}: theme {t} applies', pg.evaluate('document.documentElement.dataset.theme')==t)
    for i in range(24): pg.evaluate(f"THEME.set(THEME.list[{i%7}])"); pg.wait_for_timeout(50+i*12)
    pg.wait_for_timeout(700); ok(f'{dist}: quick theme switching survives', pg.evaluate("document.documentElement.dataset.theme===THEME.active && !document.querySelector('.themeWipe')"))
    bad=pg.evaluate("STARTER.TPL.filter(([id,p])=>STARTER.build(p).length!==p.length).map(x=>x[0])"); ok(f'{dist}: every template part exists', not bad, bad)
    pg.click('[data-tpl=cool]'); pg.wait_for_timeout(1100)
    ok(f'{dist}: template placed, tray gone, artboard refit', pg.evaluate("DOC.items.length===3 && document.querySelector('#starter').hidden"))
    ok(f'{dist}: pop-in ends on the exact transform', pg.evaluate("DOC.items.every(i=>R.nodes.get(i.id).g.getAttribute('transform')===TF.svgTransform(i))"))
    o=pg.evaluate("(()=>{const a=document.getElementById('artboard').getBoundingClientRect(),d=document.getElementById('toolDock').getBoundingClientRect(),t=document.getElementById('topbar').getBoundingClientRect();return [a.top,a.bottom,d.top,t.bottom]})()"); ok(f'{dist}: artboard between top bar and dock', o[0]>=o[3] and o[1]<=o[2], o)
    sig=set()
    for _ in range(40):
      pg.evaluate('STARTER.roll()'); sig.add(pg.evaluate("DOC.items.map(i=>i.ref).join()"))
    ok(f'{dist}: dice gives varied faces', len(sig)>=36, len(sig))
    pg.wait_for_timeout(500); ok(f'{dist}: no leftover animated nodes', pg.evaluate("document.querySelectorAll('#fxLayer>*').length===0 && document.querySelectorAll('#items>g').length===DOC.items.length"))
    # hand-made work: replaced only with a way back
    pg.evaluate("DOC.items[0].x+=9;DOC.commit();DOC.emit('all')"); before=pg.evaluate('JSON.stringify(DOC.items)'); pg.keyboard.press('r'); pg.wait_for_timeout(200)
    ok(f'{dist}: replacing edited work offers Undo', pg.evaluate("!!document.querySelector('.toast.show .tAct')")); pg.click('.toast .tAct'); ok(f'{dist}: Undo brings it back exactly', pg.evaluate('JSON.stringify(DOC.items)')==before)
    ok(f'{dist}: and it is in version history', pg.evaluate("SAFE.list().length")>=1)
    # crash guard
    n=pg.evaluate('SAFE.list().length'); pg.evaluate("DOC.items[0].x+=5;DOC.commit();let once=1;DOC.on(()=>{if(once){once=0;throw new Error('test-crash')}});DOC.emit('all')"); pg.wait_for_timeout(200)
    ok(f'{dist}: a failing listener is contained, work versioned', pg.evaluate("SAFE.log.some(l=>l.msg==='test-crash')") and pg.evaluate('SAFE.list().length')==n+1)
    errs[:]=[e for e in errs if 'test-crash' not in e]
    pg.evaluate("SAFE.open()"); pg.wait_for_timeout(400); pg.locator('[data-ver]').nth(1).click(); pg.wait_for_timeout(500); ok(f'{dist}: restore a version', pg.evaluate('JSON.stringify(DOC.items)')==before)
    # paste project code
    code=pg.evaluate("JSON.stringify(IO.projectData('pasted'))"); pg.evaluate("DOC.setItems([]);IO.projects()"); pg.click('#pPaste'); pg.fill('#ptTa','{bad'); pg.click('#ptOk'); ok(f'{dist}: bad code refused, dialog stays', pg.evaluate("!!document.querySelector('#ptTa')"))
    pg.fill('#ptTa',code); pg.click('#ptOk'); pg.wait_for_timeout(400); ok(f'{dist}: pasted project opens', pg.evaluate('JSON.stringify(DOC.items)')==before)
    # command search
    pg.keyboard.press('Control+k'); pg.wait_for_timeout(300); pg.fill('#cmdQ', 'ธีม' if dist=='dist' else 'theme'); pg.keyboard.press('Enter'); pg.wait_for_timeout(500); ok(f'{dist}: command search runs a command', pg.evaluate("document.querySelectorAll('#modalBox .thCard').length")==8)
    ok(f'{dist}: desktop no errors', not errs, errs[:4]); pg.context.close()
    # phone
    errs=[]; pg=page(b,{'width':390,'height':700},dist=dist,touch=True,errs=errs); pg.wait_for_timeout(600)
    ok(f'{dist}: phone no sideways overflow', pg.evaluate('document.documentElement.scrollWidth')<=390)
    pg.tap('#nDice'); pg.wait_for_timeout(700); pg.tap('#nLib'); pg.wait_for_timeout(700)
    top=lambda s: pg.evaluate(f"document.querySelector('{s}').getBoundingClientRect().top")
    half=top('#library'); drag(pg,'#library',-260); pg.wait_for_timeout(800); full=top('#library'); ok(f'{dist}: throw up = full height', full<half-100 and 55<=full<=70,(half,full))
    drag(pg,'#library',200); pg.wait_for_timeout(1300); ok(f'{dist}: drag down = back to half', abs(top('#library')-half)<2, (top('#library'),half))
    ok(f'{dist}: last tiles reachable at half height', pg.evaluate("(()=>{const b=document.getElementById('libBody');b.scrollTop=1e6;const l=[...b.querySelectorAll('.tile')].pop().getBoundingClientRect(),f=document.querySelector('.pFoot').getBoundingClientRect();b.scrollTop=0;return l.bottom<=f.top+1&&f.bottom<=innerHeight+1})()"))
    drag(pg,'#library',330,steps=6); pg.wait_for_timeout(700); ok(f'{dist}: throw down = closed', pg.evaluate("!document.querySelector('#library').classList.contains('open') && getComputedStyle(document.querySelector('#library')).visibility==='hidden'"))
    small=pg.evaluate("[...document.querySelectorAll('#topbar button,#mNav button')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&(r.width<36||r.height<36)}).map(e=>e.id)"); ok(f'{dist}: bar buttons are finger sized', not small, small)
    pg.set_viewport_size({'width':1000,'height':700}); pg.wait_for_timeout(500); ok(f'{dist}: rotate/resize to wide layout restores side panels', pg.evaluate("(()=>{const r=document.querySelector('#library').getBoundingClientRect();return r.left<20&&r.width>200&&r.top<90})()"))
    ok(f'{dist}: phone no errors', not errs, errs[:4]); pg.context.close()
  # storage (main build only)
  errs=[]; pg=page(b,{'width':1100,'height':700},errs=errs); pg.evaluate("DOC.addAsset('tw-1f600',256,256,200);SAFE.backup('auto')"); pg.wait_for_timeout(1000)
  pg.evaluate("window.__good=JSON.stringify(DOC.items)"); good=pg.evaluate('window.__good')
  pg.add_init_script("if(!window.__done){localStorage.setItem('em.autosave','{broken')}"); pg.reload(); pg.wait_for_function('window.APP_READY'); pg.evaluate('window.APP_READY'); ok('damaged autosave: newest version opens', pg.evaluate('JSON.stringify(DOC.items)')==good)
  c2=page(b,{'width':1100,'height':700}); c2.evaluate("(()=>{let s='x'.repeat(1<<20);try{for(let i=0;;i++)localStorage.setItem('fill'+i,s)}catch(e){}try{for(let i=0;;i++)localStorage.setItem('f'+i,'x'.repeat(2000))}catch(e){}})()")
  c2.evaluate("(()=>{DOC.addAsset('tw-1f600',256,256,200);for(let i=0;i<14;i++)DOC.addAsset('tw-1f601',20*i,99,90)})()"); c2.wait_for_timeout(1100); n=c2.evaluate('DOC.items.length'); c2.reload(); c2.wait_for_function('window.APP_READY'); c2.evaluate('window.APP_READY'); ok('storage full: autosave moves to the database and reopens', c2.evaluate('DOC.items.length')==n, c2.evaluate('DOC.items.length'))
  # old saves keep working
  c3=b.new_context(); pg=c3.new_page(); fonts(pg); pg.add_init_script("localStorage.getItem('em.projects')||localStorage.setItem('em.projects',JSON.stringify([{id:'old1',name:'Old one',updated:1,data:{app:'svg-emoji-maker',version:3,name:'Old one',items:[{id:'a1',kind:'asset',ref:'tw-1f600',x:200,y:200,w:100,h:100}],assets:{}}}]))")
  pg.goto('file://'+ROOT+'/dist/index.html'); pg.wait_for_function('window.APP_READY'); pg.evaluate('window.APP_READY'); pg.evaluate('IO.projects()'); pg.click('[data-pid=old1]'); pg.wait_for_timeout(300); ok('projects saved by 1.x still open', pg.evaluate("DOC.items.length===1&&DOC.items[0].x===200"))
  b.close()
print(sum(c for _,c in R),'/',len(R))
