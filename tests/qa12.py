# Layers panel: Duplicate button (toolbar), undo, groups, mobile overflow; both builds
import os
from playwright.sync_api import sync_playwright
R=[]
def ok(n,c,i=''): R.append((n,bool(c))); print(('PASS' if c else 'FAIL'),n,'' if c else i)
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'..'))
with sync_playwright() as p:
  b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--allow-file-access-from-files'])
  for dist in ('dist','dist-sekai'):
    for name,vp,touch in (('desk',{'width':1280,'height':860},False),('phone',{'width':360,'height':640},True)):
      ctx=b.new_context(viewport=vp,has_touch=touch,is_mobile=touch); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
      pg.route('**/fonts.*/**', lambda r: r.abort()); pg.goto('file://'+os.path.join(ROOT,dist,'index.html')); pg.wait_for_function('window.APP_READY')
      t=f'{dist}/{name}'
      pid=pg.evaluate("[...document.querySelectorAll('#libBody .tile')].slice(0,2).map(t=>t.dataset.id)")
      pg.evaluate("([a,b])=>{ DOC.setItems([]); DOC.addAsset(a,150,256,150); DOC.addAsset(b,350,256,150); DOC.commit(); }", pid)
      n0=pg.evaluate('DOC.items.length'); ok(f'{t}: two layers added', n0==2, n0)
      pg.evaluate("UI.showInspector('layers')"); pg.wait_for_timeout(500)
      btn=pg.locator('.ltool [data-act=dup]'); ok(f'{t}: Duplicate button in layer toolbar', btn.count()==1)
      ok(f'{t}: toolbar fits (no overflow)', pg.evaluate("(()=>{const e=document.querySelector('.ltool');return e.scrollWidth<=e.clientWidth+1})()"))
      first=pg.evaluate('DOC.items[0].id'); pg.evaluate(f"DOC.select(['{first}'])"); pg.wait_for_timeout(200)
      pg.locator('.ltool [data-act=dup]').click(); pg.wait_for_timeout(300)
      n1=pg.evaluate('DOC.items.length'); sel=pg.evaluate('DOC.sel'); 
      ok(f'{t}: click duplicates (+1)', n1==3, n1)
      ok(f'{t}: copy is selected, inserted right above original', len(sel)==1 and pg.evaluate("DOC.items.findIndex(i=>i.id==='%s')"%sel[0])==1 and pg.evaluate('DOC.items[0].id')==first)
      rows=pg.evaluate("document.querySelectorAll('.layers .layer').length"); ok(f'{t}: layer list shows 3 rows', rows==3, rows)
      pg.evaluate("DOC.undo ? DOC.undo() : H.undo()") if pg.evaluate("typeof DOC.undo==='function'") else pg.keyboard.press('Control+z'); pg.wait_for_timeout(300)
      ok(f'{t}: undo removes the copy', pg.evaluate('DOC.items.length')==2, pg.evaluate('DOC.items.length'))
      # group: duplicate a group of two
      pg.evaluate("DOC.select(DOC.items.map(i=>i.id)); DOC.group()"); pg.wait_for_timeout(200)
      gid=pg.evaluate('DOC.items[0].id'); pg.evaluate(f"DOC.select(['{gid}'])"); pg.wait_for_timeout(200)
      pg.locator('.ltool [data-act=dup]').click(); pg.wait_for_timeout(300)
      g=pg.evaluate("DOC.items.map(i=>[i.kind,(i.children||[]).length,i.id])")
      ok(f'{t}: duplicating a folder copies its children with new ids', len(g)==2 and g[0][1]==2 and g[1][1]==2 and g[0][2]!=g[1][2] and pg.evaluate("(()=>{const a=DOC.items[0].children.map(c=>c.id),b=DOC.items[1].children.map(c=>c.id);return a.every(x=>!b.includes(x))})()"), g)
      # nothing selected -> disabled
      pg.evaluate("DOC.select([])"); pg.wait_for_timeout(300)
      ok(f'{t}: disabled with nothing selected', 'disabled' in (pg.locator('.ltool [data-act=dup]').get_attribute('class') or ''))
      if name=='phone': pg.screenshot(path=f'/tmp/qa12_{dist}.png')
      ok(f'{t}: no page errors', not errs, errs); ctx.close()
  b.close()
print(sum(c for _,c in R),'/',len(R))
