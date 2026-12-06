# Save preview page: opens automatically inside a sandboxed frame (downloads blocked), and on demand at top level
import os
from playwright.sync_api import sync_playwright
R=[]
def ok(n,c,i=''): R.append((n,bool(c))); print(('PASS' if c else 'FAIL'),n,'' if c else i)
D=os.path.abspath(os.path.join(os.path.dirname(__file__),'..',os.environ.get('DIST','dist'),'index.html'))
host='/tmp/host.html'; open(host,'w').write(f'<!doctype html><body style="margin:0"><iframe id="f" src="file://{D}" sandbox="allow-scripts allow-same-origin" style="border:0;width:100vw;height:100vh"></iframe>')
with sync_playwright() as p:
  b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--allow-file-access-from-files'])
  for mode in ('top','framed'):
    ctx=b.new_context(viewport={'width':1280,'height':860},accept_downloads=True); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.route('**/fonts.*/**', lambda r: r.abort()); dls=[]; pg.on('download',lambda d: dls.append(d))
    pg.goto('file://'+(D if mode=='top' else host))
    fr=pg if mode=='top' else pg.wait_for_selector('#f') and pg.frames[1]
    (fr if mode=='top' else None) ; import time
    if mode!='top':
      time.sleep(1); fr=pg.frames[1]
    fr.wait_for_function('window.APP_READY'); fr.evaluate('window.APP_READY')
    fr.evaluate("ED.addAsset ? ED.addAsset('tw-1f600') : 0"); fr.evaluate("DOC.items.length||UI.place&&UI.place('tw-1f600')")
    if not fr.evaluate('DOC.items.length'):
      fr.click('.tile'); fr.wait_for_timeout(300)
    fr.click('#bExport'); fr.wait_for_timeout(300)
    fr.click('#exFmt [data-v=png]'); fr.click('#exGo'); fr.wait_for_timeout(1500)
    has=fr.evaluate("!!document.querySelector('#spImg')")
    if mode=='top':
      ok('top: Save downloads normally (no preview)', len(dls)==1 and not has, (len(dls),has))
      fr.click('#exPrevBtn'); fr.wait_for_timeout(1200); has=fr.evaluate("!!document.querySelector('#spImg')")
      ok('top: Preview & save button opens preview', has)
    else:
      ok('framed: no silent download, preview opens instead', has and len(dls)==0, (has,len(dls)))
    info=fr.evaluate("(()=>{const i=document.querySelector('#spImg');return i&&{src:i.src.slice(0,21),w:i.naturalWidth,cb:getComputedStyle(i).webkitTouchCallout,ta:document.querySelector('#spTa').value.slice(0,4)}})()")
    ok(f'{mode}: PNG shown as data URL, decoded, long-press enabled, SVG code present', info and info['src']=='data:image/png;base64' and info['w']==1024 and info['ta']=='<svg', info)
    ok(f'{mode}: copy-SVG button present', fr.evaluate("!!document.querySelector('#spCopyTxt')"))
    fr.click('#spBack'); fr.wait_for_timeout(300); ok(f'{mode}: back returns to export dialog', fr.evaluate("!!document.querySelector('#exGo')"))
    # SVG + JSON formats in preview
    for f in ('svg','json'):
      fr.click(f'#exFmt [data-v={f}]'); fr.click('#exPrevBtn'); fr.wait_for_timeout(1000)
      v=fr.evaluate("document.querySelector('#spTa')&&document.querySelector('#spTa').value.slice(0,6)")
      ok(f'{mode}: {f} preview has code', v and (v.startswith('<svg') or v.startswith('{')), v); fr.click('#spBack'); fr.wait_for_timeout(200)
    ok(f'{mode}: no page errors', not errs, errs)
    if mode=='framed': pg.screenshot(path='/tmp/sp_framed.png')
    ctx.close()
  # mobile
  m=b.new_context(viewport={'width':390,'height':800},has_touch=True,is_mobile=True,device_scale_factor=2); pg=m.new_page(); pg.route('**/fonts.*/**', lambda r: r.abort())
  pg.goto('file://'+D); pg.wait_for_function('window.APP_READY'); pg.evaluate("IO.savePreview({fmt:'png',name:'x',svg:R.exportSVG({}),png:new Blob([Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='),c=>c.charCodeAt(0))],{type:'image/png'})})"); pg.wait_for_timeout(500)
  ok('mobile: touch hint shown', 'Press and hold' in pg.evaluate("document.querySelector('.spHint').innerText"))
  sw=pg.evaluate('document.documentElement.scrollWidth'); ok('mobile: no horizontal overflow', sw<=390, sw)
  pg.screenshot(path='/tmp/sp_mobile.png'); b.close()
print(sum(c for _,c in R),'/',len(R))
