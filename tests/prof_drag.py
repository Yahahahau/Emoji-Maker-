import sys,collections,json
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
  b=p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg=b.new_page(viewport={'width':1440,'height':900})
  pg.route('**/fonts.*/**', lambda r: r.abort())
  pg.goto('file://'+__import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__),'..','dist','index.html'))); pg.wait_for_function('window.APP_READY'); pg.evaluate('window.APP_READY')
  flt = sys.argv[1]=='flt'
  pg.evaluate("""(flt)=>{ DOC.setItems([]); const ids=AS.allMetas().filter(m=>/^noto-1f9|^tw-1f6/.test(m.id)).slice(0,16).map(m=>m.id);
    ids.forEach((id,i)=>{ const it=DOC.addAsset(id,60+(i%4)*120,60+Math.floor(i/4)*120,110); if(flt&&i%3==0){ it.style={flt:{blur:1,bright:1.1,sat:1.2,hue:10}}; } });
    DOC.commit(); DOC.emit('all'); DOC.select(DOC.items.map(i=>i.id)); }""", flt)
  pg.wait_for_timeout(600)
  cdp=pg.context.new_cdp_session(pg)
  c=pg.evaluate("""(()=>{const r=document.querySelector('#items g[data-top]').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()""")
  cdp.send('Profiler.enable'); cdp.send('Profiler.start')
  cdp.send('Input.dispatchMouseEvent',{'type':'mousePressed','x':c[0],'y':c[1],'button':'left','clickCount':1})
  for i in range(60): cdp.send('Input.dispatchMouseEvent',{'type':'mouseMoved','x':c[0]+i*2,'y':c[1]+i,'button':'left','buttons':1})
  cdp.send('Input.dispatchMouseEvent',{'type':'mouseReleased','x':c[0]+120,'y':c[1]+60,'button':'left','clickCount':1})
  prof=cdp.send('Profiler.stop')['profile']
  nodes={n['id']:n for n in prof['nodes']}; dt=collections.Counter()
  for s,d in zip(prof['samples'],prof['timeDeltas']): n=nodes[s]['callFrame']; dt[(n['functionName'] or '(anon)')+':'+str(n['lineNumber'])]+=d/1000
  tot=sum(dt.values()); print('total ms',round(tot))
  for k,v in dt.most_common(14): print(round(v,1),k)
  b.close()
