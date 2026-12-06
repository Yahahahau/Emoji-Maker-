from playwright.sync_api import sync_playwright
with sync_playwright() as p:
  b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
  pg=b.new_page(viewport={'width':1440,'height':900}); errs=[]
  pg.on('pageerror',lambda e: errs.append(str(e))); pg.on('console',lambda m: m.type=='error' and errs.append(m.text))
  pg.route('**/fonts.*/**', lambda r: r.abort())
  pg.goto('file://'+__import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__),'..','dist','index.html'))); pg.wait_for_function('window.APP_READY'); pg.evaluate('window.APP_READY')
  print('ready',pg.evaluate('CURSOR.ready'),'setFn',pg.evaluate('CURSOR._debug.setFn()'),'names',len(pg.evaluate('CURSOR.names()')))
  print('vars', pg.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--cur-select').slice(0,60)"))
  for s in ['select','resize:30','resize:90','skew:10','rotate','na','draw']:
    v=pg.evaluate(f"CURSOR.css('{s}')"); print(s, v[:30], '...', v[-40:], pg.evaluate("v=>CSS.supports('cursor',v)",v))
  print('errs',errs)
  b.close()
