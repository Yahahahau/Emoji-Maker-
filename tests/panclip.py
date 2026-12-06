import sys
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
  b=p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg=b.new_page(viewport={'width':1200,'height':800})
  pg.route('**/fonts.*/**', lambda r: r.abort())
  pg.goto('file://'+__import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__),'..','dist','index.html'))); pg.wait_for_function('window.APP_READY'); pg.evaluate('window.APP_READY')
  pg.evaluate("()=>{ DOC.setItems([]); DOC.addAsset('tw-1f97a',256,256,500); DOC.commit(); DOC.emit('items'); DOC.select([]); }")
  pg.evaluate("ED.zoomAt(3,600,400)"); pg.wait_for_timeout(400)   # zoomed in: emoji larger than view
  # pan right by 300px in fast mode and capture before commit
  pg.evaluate("()=>{ ED.vp.tx+=300; ED.zoomAt(1,600,400); }")
  pg.evaluate("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
  pg.screenshot(path=f'/tmp/pan_{sys.argv[1]}.png')
  b.close()
