import sys,json,collections
from playwright.sync_api import sync_playwright
N=int(sys.argv[1])
with sync_playwright() as p:
  b=p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg=b.new_page(viewport={'width':1440,'height':900})
  pg.route('**/fonts.*/**', lambda r: r.abort())
  pg.goto('file://'+__import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__),'..','dist','index.html'))); pg.wait_for_function('window.APP_READY'); pg.evaluate('window.APP_READY')
  pg.evaluate("""(N)=>{ DOC.setItems([]); const ids=AS.allMetas().filter(m=>/^noto-1f9|^tw-1f6/.test(m.id)).slice(0,16).map(m=>m.id);
    ids.forEach((id,i)=>DOC.addAsset(id,60+(i%4)*120,60+Math.floor(i/4)*120,110)); DOC.commit(); DOC.emit('all'); DOC.select(DOC.items.slice(0,N).map(i=>i.id)); }""",N)
  pg.wait_for_timeout(500)
  c=pg.evaluate("""(()=>{const r=document.querySelector('#items g[data-top]').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()""")
  b.start_tracing(page=pg, categories=['devtools.timeline','disabled-by-default-devtools.timeline'])
  pg.mouse.move(*c); pg.mouse.down(); pg.mouse.move(c[0]+200,c[1]+100,steps=60); pg.mouse.up()
  pg.wait_for_timeout(200)
  t=json.loads(b.stop_tracing())
  ev=t['traceEvents'] if isinstance(t,dict) else t
  agg=collections.Counter()
  for e in ev:
    if e.get('ph')=='X' and e.get('dur'): agg[e['name']]+=e['dur']/1000
  for k,v in agg.most_common(14): print(round(v,1),k)
  b.close()
