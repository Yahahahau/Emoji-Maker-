# runs the app's own DEDUP module over the whole built-in library in headless Chrome → dedup.json
import json,subprocess,os,time
from playwright.sync_api import sync_playwright
env=dict(os.environ,NODEDUP='1'); subprocess.run(['python3','build.py','main'],env=env,check=True)
with sync_playwright() as p:
  b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
  pg=b.new_page(); pg.on('pageerror',lambda e: print('PE',e))
  pg.route('**/fonts.*/**', lambda r: r.abort()); pg.add_init_script("localStorage.clear()")
  pg.goto('file://'+os.path.abspath('dist/index.html')+''); pg.wait_for_function('window.APP_READY'); pg.evaluate('window.APP_READY')
  t=time.time()
  res=pg.evaluate("""async()=>{
    const metas=AS.allMetas().filter(m=>m.src!=='mine'); const items=[]; const sig={};
    for(const m of metas){ const a=AS.get(m.id); const s=await DEDUP.signature(a.vb,a.s); sig[m.id]=s; if(!m.cats.includes('legacy')) items.push({m,sig:s}); }
    const r=await DEDUP.analyse(items,{});
    r.auto=r.auto.filter(x=>!x.drop.startsWith('np-')); // face parts were reviewed by eye and may differ only in where they sit
    const aliases={}; r.auto.forEach(x=>aliases[x.drop]=x.keep);
    const name=id=>{const m=AS.meta(id);return m?m.n+' ['+m.src+(m.cats.includes('legacy')?', legacy':'')+']':id};
    return {sig, aliases, review:r.review.map(x=>[x.a,x.b,x.kind,+x.score.toFixed(2)]), report:Object.assign(r.report,{when:new Date().toISOString().slice(0,10)}),
      autoList:r.auto.map(x=>[x.kind,name(x.drop),'->',name(x.keep)]), reviewList:r.review.slice(0,60).map(x=>[x.kind,x.score.toFixed(1),name(x.a),name(x.b)])};
  }""")
  print('secs',round(time.time()-t,1))
  b.close()
old=json.load(open('data/dedup.json'))['aliases']; res['aliases']={**res['aliases'],**old}  # ids merged in earlier versions stay merged
auto=res.pop('autoList'); rl=res.pop('reviewList')
json.dump(res,open('data/dedup.json','w'),separators=(',',':'))
print(json.dumps(res['report']))
print('AUTO',len(auto)); [print(' ',*a) for a in auto[:40]]
print('REVIEW',len(res['review'])); [print(' ',*a) for a in rl]
subprocess.run(['python3','build.py','main'],check=True)
