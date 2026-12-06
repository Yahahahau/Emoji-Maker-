import sys,time
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
  b=p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg=b.new_page(viewport={'width':1440,'height':900})
  pg.route('**/fonts.*/**', lambda r: r.abort())
  pg.goto('file://'+__import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__),'..','dist','index.html'))); pg.wait_for_function('window.APP_READY'); pg.evaluate('window.APP_READY')
  pg.evaluate("""()=>{ DOC.setItems([]); const ids=AS.allMetas().filter(m=>/^noto-1f9|^tw-1f6/.test(m.id)).slice(0,16).map(m=>m.id);
    ids.forEach((id,i)=>{ DOC.addAsset(id,60+(i%4)*120,60+Math.floor(i/4)*120,110); }); DOC.commit(); DOC.emit('all'); DOC.select([DOC.items[0].id]); }""")
  pg.wait_for_timeout(500)
  def bench(label):
    t=pg.evaluate("""async()=>{ const it=DOC.items[0]; const t0=performance.now(); for(let i=0;i<30;i++){ it.x+=1; R.transformOnly(it); await new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0))); } return (performance.now()-t0)/30; }""")
    print(f'{label:28s} {t:.1f} ms/frame')
  bench('baseline')
  pg.evaluate("document.getElementById('artboard').removeAttribute('filter')"); bench('no artboard shadow')
  pg.evaluate("document.getElementById('gridLayer').style.display='none'"); bench('+ no grid')
  pg.evaluate("document.getElementById('artboard').setAttribute('fill','#fff')"); bench('+ no checker')
  b.close()
