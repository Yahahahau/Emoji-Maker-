"""Shortcuts: written per device, hidden without a keyboard, work on a Thai layout. Plus the 2.2 layouts."""
from lib import *
from playwright.sync_api import sync_playwright
R=[]
def ok(n,c,i=''): R.append((n,bool(c))); print(('PASS' if c else 'FAIL'),n,'' if c else i)
IPAD='Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
def fits(pg): return pg.evaluate("""[...document.querySelectorAll('#modalBox .seg button,#modeSeg button,.srcBtn,.setNav button,.mFoot .btn,.helpCard .btn')].filter(b=>b.offsetParent&&b.scrollWidth>b.clientWidth+1).map(b=>b.textContent)""")
with sync_playwright() as p:
  b=launch(p)
  pg=page(b,{'width':1194,'height':834}); pg.wait_for_timeout(500); pg.evaluate("STARTER.useTpl('cat')"); pg.wait_for_timeout(900)
  pg.click('#bMore'); pg.wait_for_timeout(700); t=pg.locator('#pop').inner_text(); ok('PC menu: Ctrl+S', 'Ctrl+S' in t, t); ok('no tooltip over the open menu', not pg.evaluate("document.querySelector('#tip').classList.contains('show')"))
  pg.evaluate("DOC.select([DOC.items[1].id])"); pg.keyboard.press('Escape'); pg.wait_for_timeout(200); ok('Escape closes the menu and keeps the selection', pg.evaluate("DOC.sel.length")==1)
  c=pg.evaluate("(()=>{const a=document.getElementById('ctx').getBoundingClientRect(),b=document.getElementById('artboard').getBoundingClientRect();return [a.bottom,b.top]})()"); ok('part toolbar sits above the artboard', c[0]<=c[1], c)
  key=lambda k,code,**m: pg.evaluate("([k,c,m])=>document.body.dispatchEvent(new KeyboardEvent('keydown',Object.assign({key:k,code:c,bubbles:true,cancelable:true},m)))",[k,code,m])
  key('ย','KeyP'); ok('Thai layout: P picks the pen', pg.evaluate('ED.tool')=='pen'); key('อ','KeyV'); ok('Thai layout: V picks select', pg.evaluate('ED.tool')=='select')
  pg.evaluate("DOC.select([DOC.items[1].id])"); i=pg.evaluate("DOC.sel[0]"); key('}','BracketRight',shiftKey=True); ok('Shift ] brings to front', pg.evaluate("DOC.items.at(-1).id")==i); key('ผ','KeyZ',ctrlKey=True); ok('Thai layout: Ctrl Z undoes', pg.evaluate("DOC.items[1].id")==i)
  pg.evaluate("KEYS.open()"); pg.wait_for_timeout(500); ok('list has 6 groups, no scrolling on iPad size', pg.evaluate("document.querySelectorAll('.keysGrid section').length===6 && modalBox.scrollHeight<=modalBox.clientHeight+1"), pg.evaluate("[modalBox.scrollHeight,modalBox.clientHeight]")); pg.screenshot(path='/tmp/k1.png')
  pg.keyboard.press('Control+d'); pg.wait_for_timeout(100); ok('pressed shortcut lights its row only', pg.evaluate("[...document.querySelectorAll('.hit')].map(x=>x.querySelector('.keys').dataset.combo).join()==='Ctrl D' && DOC.items.length===4")); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
  for lang in ('th','en'):
    pg.evaluate(f"I18N.setLang('{lang}');IO.exportDialog()"); pg.wait_for_timeout(400); ok(f'{lang}: export labels fit', not fits(pg), fits(pg)); pg.evaluate("IO.settings()")
    for t in ('look','canvas','cursor','sound'): pg.click(f'[data-pane={t}]'); pg.wait_for_timeout(120); ok(f'{lang}: settings/{t} fits', not fits(pg), fits(pg))
    pg.evaluate("IO.closeModal()")
  pg.context.close()
  # iPad without, then with, a keyboard
  c=b.new_context(viewport={'width':1194,'height':834},has_touch=True,is_mobile=True,user_agent=IPAD,device_scale_factor=1); pg=c.new_page(); fonts(pg); pg.goto('file://'+ROOT+'/dist/index.html'); pg.wait_for_function('window.APP_READY'); pg.evaluate('window.APP_READY'); pg.wait_for_timeout(400)
  pg.tap('#bMore'); pg.wait_for_timeout(300); ok('iPad, no keyboard: no shortcuts in menus', not pg.evaluate("[...document.querySelectorAll('#pop .k')].some(k=>k.offsetParent)")); pg.evaluate('UI.closeFloating()')
  pg.keyboard.press('Meta+a'); pg.tap('#bMore'); pg.wait_for_timeout(300); ok('iPad, keyboard used: ⌘S', '⌘S' in pg.locator('#pop').inner_text()); pg.evaluate('UI.closeFloating()'); ok('iPad redo is ⇧⌘Z', pg.evaluate("KEYS.text('Ctrl Shift Z')")=='⇧⌘Z'); pg.evaluate("KEYS.open()"); pg.wait_for_timeout(600); pg.screenshot(path='/tmp/k2.png'); c.close()
  for w,h,l in ((390,800,'th'),(320,640,'en')):
    pg=page(b,{'width':w,'height':h},touch=True,lang=l); pg.wait_for_timeout(400); pg.evaluate("STARTER.useTpl('nerd')"); pg.wait_for_timeout(700); n=0
    for f in ("IO.exportDialog()","IO.settings()","IO.settings();document.querySelector('[data-pane=canvas]').click()","KEYS.open()"):
      pg.evaluate(f); pg.wait_for_timeout(700); ok(f'{w}px {f[:22]}: fits', not fits(pg) and pg.evaluate("modalBox.scrollWidth<=modalBox.clientWidth+1"), fits(pg)); n+=1; pg.screenshot(path=f'/tmp/p{w}_{n}.png')
    pg.context.close()
  pg=page(b,{'width':1194,'height':834},dist='dist-sekai'); pg.evaluate("STARTER.useTpl('cat')"); pg.wait_for_timeout(1300); ok('Sekai build does not claim the work is saved', pg.evaluate("document.querySelector('#saveState .st').textContent")=='Not saved after closing', pg.evaluate("document.querySelector('#saveState .st').textContent")); pg.screenshot(path='/tmp/k3.png'); b.close()
print(sum(c for _,c in R),'/',len(R))
