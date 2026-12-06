import sys,json
from playwright.sync_api import sync_playwright
DIST=sys.argv[1] if len(sys.argv)>1 else 'dist'
with sync_playwright() as p:
  b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
  pg=b.new_page(viewport={'width':1440,'height':900})
  pg.route('**/fonts.*/**', lambda r: r.abort())
  pg.goto(f'file://'+__import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__),'..',DIST,'index.html'))+''); pg.wait_for_function('window.APP_READY'); pg.evaluate('window.APP_READY')
  pg.evaluate("""()=>{ DOC.setItems([]); const ids=AS.allMetas().filter(m=>/^noto-1f9|^tw-1f6/.test(m.id)).slice(0,16).map(m=>m.id);
    ids.forEach((id,i)=>{ const it=DOC.addAsset(id,60+(i%4)*120,60+Math.floor(i/4)*120,110); if(i%3==0){ it.style=it.style||{}; it.style.flt={blur:1,bright:1.1,sat:1.2,hue:10}; } });
    DOC.commit(); DOC.emit('all'); DOC.select([DOC.items[0].id]); }""")
  pg.wait_for_timeout(800)
  cdp=pg.context.new_cdp_session(pg); cdp.send('Emulation.setCPUThrottlingRate',{'rate':4})
  def run(kind):
    pg.evaluate("""()=>{ window.__f=[]; window.__lt=0; const tick=t=>{ __f.push(t); if(__f.length<400) requestAnimationFrame(tick); }; requestAnimationFrame(tick);
      window.__long=0; try{ new PerformanceObserver(l=>l.getEntries().forEach(e=>__long+=e.duration)).observe({type:'longtask',buffered:false}); }catch(e){} }""")
    for i in range(90):
      if kind=='zoom': cdp.send('Input.dispatchMouseEvent',{'type':'mouseWheel','x':700,'y':450,'deltaX':0,'deltaY':(-4 if i<45 else 4),'modifiers':2})
      else: cdp.send('Input.dispatchMouseEvent',{'type':'mouseWheel','x':700,'y':450,'deltaX':3,'deltaY':(3 if i<45 else -3)})
    pg.wait_for_timeout(600)
    f=pg.evaluate('__f'); d=[f[i+1]-f[i] for i in range(len(f)-1)]
    d=d[:min(len(d),120)]
    import statistics
    return dict(frames=len(d), p50=round(statistics.median(d),1), p95=round(sorted(d)[int(len(d)*.95)],1), max=round(max(d),1), longtask=round(pg.evaluate('__long')))
  # time per event synchronously
  t=pg.evaluate("""()=>{ const t0=performance.now(); for(let i=0;i<40;i++){ ED.zoomAt(i%2?1.02:1/1.02); } return (performance.now()-t0)/40; }""")
  print('zoomAt sync ms/call', round(t,2))
  print('zoom', run('zoom')); print('pan', run('pan'))
  b.close()
