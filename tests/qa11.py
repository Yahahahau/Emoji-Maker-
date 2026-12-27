# Phones / Sekai-sized frames: an open bottom sheet must not hide the artboard
import os
from playwright.sync_api import sync_playwright
R=[]
def ok(n,c,i=''): R.append((n,bool(c))); print(('PASS' if c else 'FAIL'),n,'' if c else i)
with sync_playwright() as p:
  b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
  for dist in ('dist','dist-sekai'):
    for vw,vh in ((400,695),(360,600),(430,880)):
      pg=b.new_page(viewport={'width':vw,'height':vh},has_touch=True,is_mobile=True,device_scale_factor=2); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
      pg.route('**/fonts.*/**', lambda r: r.abort())
      pg.goto('file://'+os.path.abspath(dist+'/index.html')); pg.wait_for_function('window.APP_READY'); pg.evaluate('window.APP_READY')
      geo="(()=>{const a=document.getElementById('artboard').getBoundingClientRect(),t=document.getElementById('topbar').getBoundingClientRect();const s=[...document.querySelectorAll('#library.open,#inspector.open')][0];return {top:a.top,bottom:a.bottom,h:a.height,tb:t.bottom,sheet:s?s.getBoundingClientRect().top:null}})()"
      pg.tap('#nLib'); pg.wait_for_timeout(1300); g=pg.evaluate(geo)
      tag=f'{dist} {vw}x{vh}'
      ok(f'{tag}: library open, artboard fully above sheet and below top bar', g['sheet'] and g['bottom']<=g['sheet']+1 and g['top']>=g['tb'], g)
      ok(f'{tag}: artboard still a usable size (>=100px)', g['h']>=100, g)
      t=pg.locator('#libBody .tile >> nth=0'); pg.evaluate("document.querySelector('#libBody .tile').scrollIntoView({block:'center'})"); pg.wait_for_timeout(200); t.click(); pg.wait_for_timeout(1300); pg.evaluate("document.getElementById('library').classList.contains('open') && document.getElementById('nLib').click()"); pg.wait_for_timeout(1300)
      g2=pg.evaluate(geo); ok(f'{tag}: closing the sheet recentres the artboard', g2['sheet'] is None and g2['h']>g['h'], g2)
      pg.tap('#nInsp'); pg.wait_for_timeout(1300); g3=pg.evaluate(geo)
      ok(f'{tag}: inspector open, artboard above it', g3['bottom']<=g3['sheet']+1, g3)
      if vw==400: pg.screenshot(path=f'/tmp/lift_{dist}.png')
      ok(f'{tag}: no errors', not errs, errs); pg.close()
  b.close()
print(sum(c for _,c in R),'/',len(R))
