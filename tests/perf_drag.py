import sys,statistics
N=int(sys.argv[2]); THR=int(sys.argv[3]); FLT=sys.argv[4]=='1'
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
  b=p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg=b.new_page(viewport={'width':1440,'height':900})
  pg.route('**/fonts.*/**', lambda r: r.abort())
  pg.goto('file://'+__import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__),'..',sys.argv[1],'index.html'))); pg.wait_for_function('window.APP_READY'); pg.evaluate('window.APP_READY')
  pg.evaluate("""()=>{ DOC.setItems([]); const ids=AS.allMetas().filter(m=>/^noto-1f9|^tw-1f6/.test(m.id)).slice(0,16).map(m=>m.id);
    ids.forEach((id,i)=>{ const it=DOC.addAsset(id,60+(i%4)*120,60+Math.floor(i/4)*120,110); if(FLT&&i%3==0){ it.style={flt:{blur:1,bright:1.1,sat:1.2,hue:10}}; } });
    DOC.commit(); DOC.emit('all'); DOC.select(DOC.items.slice(0,N).map(i=>i.id)); }""".replace('FLT',str(FLT).lower()).replace('N)',str(N)+')'))
  pg.wait_for_timeout(600)
  import os
  if os.environ.get('NOOV'): pg.evaluate("document.getElementById('overlay').style.display='none'")
  if os.environ.get('CHECKLIFT'): pg.evaluate("window.__lift=0; new MutationObserver(()=>{ if(document.querySelector('.liftLayer')) __lift=1 }).observe(document.getElementById('canvasWrap'),{childList:true})")
  cdp=pg.context.new_cdp_session(pg); cdp.send('Emulation.setCPUThrottlingRate',{'rate':THR})
  c=pg.evaluate("""(()=>{const r=document.querySelector('#items g[data-top]').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()""")
  pg.evaluate("""()=>{ window.__f=[]; const tick=t=>{ __f.push(t); if(__f.length<300) requestAnimationFrame(tick); }; requestAnimationFrame(tick); window.__long=0; new PerformanceObserver(l=>l.getEntries().forEach(e=>__long+=e.duration)).observe({type:'longtask'}); }""")
  cdp.send('Input.dispatchMouseEvent',{'type':'mousePressed','x':c[0],'y':c[1],'button':'left','clickCount':1})
  for i in range(120): cdp.send('Input.dispatchMouseEvent',{'type':'mouseMoved','x':c[0]+i*2,'y':c[1]+i,'button':'left','buttons':1})
  cdp.send('Input.dispatchMouseEvent',{'type':'mouseReleased','x':c[0]+240,'y':c[1]+120,'button':'left','clickCount':1})
  pg.wait_for_timeout(500)
  f=pg.evaluate('__f'); d=[f[i+1]-f[i] for i in range(len(f)-1)][:100]
  print(sys.argv[1:], dict(p50=round(statistics.median(d),1), p95=round(sorted(d)[95],1), max=round(max(d),1), longtask=round(pg.evaluate('__long'))))
  if os.environ.get('CHECKLIFT'): print('lift used', pg.evaluate('__lift'))
  b.close()
