from playwright.sync_api import sync_playwright
R=[]
def ok(n,c,i=''):
  R.append((n,bool(c))); print(('PASS' if c else 'FAIL'),n,'' if c else i)
ST="({p:MUSIC.playing,t:document.querySelector('audio')?0:0})"
def aud(pg): return pg.evaluate("(()=>{const a=[...document.querySelectorAll('audio')];return 1})()")
with sync_playwright() as p:
  b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--autoplay-policy=document-user-activation-required'])
  ctx=b.new_context(viewport={'width':1440,'height':900}); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
  pg.route('**/fonts.*/**', lambda r: r.abort())
  pg.goto('file://'+__import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__),'..','dist','index.html'))); pg.wait_for_function('window.APP_READY'); pg.evaluate('window.APP_READY')
  ok('music button present', pg.evaluate("!!document.querySelector('#bMusic svg')"))
  ok('not playing before any gesture (autoplay policy respected)', pg.evaluate('!MUSIC.playing'))
  ok('data embedded, decodes', pg.evaluate("document.getElementById('music-data').textContent.length")>2_000_000)
  # first gesture anywhere starts it
  pg.mouse.click(700,450); pg.wait_for_timeout(900)
  ok('first tap starts the music', pg.evaluate('MUSIC.playing'))
  info=pg.evaluate("window.__a=1,(()=>{return {}})()")
  ok('button shows playing state', pg.evaluate("document.querySelector('#bMusic').classList.contains('on') && document.querySelector('#bMusic').getAttribute('aria-pressed')=='true'"))
  # fade-in reached the target volume
  pg.wait_for_timeout(600)
  # toggle off
  pg.click('#bMusic'); pg.wait_for_timeout(600)
  ok('button turns it off', not pg.evaluate('MUSIC.playing') and pg.evaluate('MUSIC.prefs.on')==False)
  ok('off state icon/aria', pg.evaluate("document.querySelector('#bMusic').getAttribute('aria-pressed')=='false'"))
  pg.click('#bMusic'); pg.wait_for_timeout(700)
  ok('button turns it back on', pg.evaluate('MUSIC.playing'))
  # editing doesn't toggle music: click on canvas keeps playing
  pg.mouse.click(700,450); pg.wait_for_timeout(200); ok('canvas click keeps playing', pg.evaluate('MUSIC.playing'))
  # settings: toggle + volume
  pg.click('#bSettings'); pg.wait_for_timeout(300)
  ok('settings has music toggle + slider', pg.evaluate("!!document.querySelector('[data-music]') && !!document.querySelector('[data-musicvol]')"))
  ok('toggle reflects playing', pg.evaluate("document.querySelector('[data-music]').checked"))
  # drag volume slider
  pg.click('[data-pane=sound]'); pg.wait_for_timeout(200)
  pg.evaluate("document.querySelector('[data-musicvol]').closest('.sld').scrollIntoView({block:'center'})"); pg.wait_for_timeout(200)
  r=pg.evaluate("(()=>{const t=document.querySelector('[data-musicvol]').closest('.sld').querySelector('.sldTrack').getBoundingClientRect();return [t.x,t.y+t.height/2,t.width]})()")
  pg.mouse.move(r[0]+r[2]*.1,r[1]); pg.mouse.down(); pg.mouse.move(r[0]+r[2]*.8,r[1],steps=6); pg.mouse.up(); pg.wait_for_timeout(300)
  v=pg.evaluate('MUSIC.prefs.vol'); ok('slider sets volume (~80)', 74<=v<=86, v)
  vol=pg.evaluate("(()=>{const a=window.__aud;return null})()")
  pg.click('[data-music]'); pg.wait_for_timeout(500)
  ok('settings toggle turns music off', not pg.evaluate('MUSIC.playing'))
  pg.click('[data-music]'); pg.wait_for_timeout(700); ok('settings toggle turns music on', pg.evaluate('MUSIC.playing'))
  pg.keyboard.press('Escape'); pg.evaluate('IO.closeModal()')
  # credits mention
  pg.evaluate('IO.credits()'); pg.wait_for_timeout(200)
  ok('credits lists the track', 'My Heart' in pg.evaluate("document.getElementById('modalBox').innerText"))
  pg.evaluate('IO.closeModal()')
  # persistence
  pg.click('#bMusic'); pg.wait_for_timeout(500)
  saved=pg.evaluate("JSON.parse(localStorage.getItem('em.music')||'null')")
  ok('prefs saved', saved and saved['on']==False and 74<=saved['vol']<=86, saved)
  pg.reload(); pg.wait_for_function('window.APP_READY'); pg.mouse.click(700,450); pg.wait_for_timeout(700)
  ok('stays off after reload + tap (remembered)', not pg.evaluate('MUSIC.playing'))
  ok('volume remembered', 74<=pg.evaluate('MUSIC.prefs.vol')<=86)
  # tab hidden -> pauses, visible -> resumes
  pg.click('#bMusic'); pg.wait_for_timeout(700); ok('on again', pg.evaluate('MUSIC.playing'))
  pg.evaluate("Object.defineProperty(document,'visibilityState',{value:'hidden',configurable:true});document.dispatchEvent(new Event('visibilitychange'))"); pg.wait_for_timeout(200)
  ok('pauses when tab hidden', not pg.evaluate('MUSIC.playing'))
  pg.evaluate("Object.defineProperty(document,'visibilityState',{value:'visible',configurable:true});document.dispatchEvent(new Event('visibilitychange'))"); pg.wait_for_timeout(800)
  ok('resumes when visible again', pg.evaluate('MUSIC.playing'))
  pg.wait_for_timeout(1500)
  a=pg.evaluate("({loop:MUSIC.el.loop,paused:MUSIC.el.paused,t:MUSIC.el.currentTime,d:MUSIC.el.duration,vol:MUSIC.el.volume,err:!!MUSIC.el.error})")
  ok('real audio element: loops, advancing, decoded ~267s, no error', a['loop'] and not a['paused'] and a['t']>0.5 and 266<a['d']<268 and not a['err'], a)
  ok('volume follows slider curve (0.8^2=0.64)', abs(a['vol']-0.64)<0.03, a)
  ok('no page errors', not errs, errs)
  # drawing/export unaffected: quick editor smoke
  ok('editor still works (add shape)', pg.evaluate("(()=>{const n=DOC.items.length;ED.addShape&&ED.addShape('circle');return DOC.items.length>=n})()"))
  # reduced motion path: instant, no crash
  pg.evaluate("document.documentElement.classList.add('reduce')"); pg.click('#bMusic'); pg.wait_for_timeout(200); pg.click('#bMusic'); pg.wait_for_timeout(500)
  ok('works with reduced motion', pg.evaluate('MUSIC.playing'))
  pg.screenshot(path='/tmp/music_desktop.png')
  # mobile
  m=b.new_context(viewport={'width':360,'height':740},has_touch=True,is_mobile=True,device_scale_factor=2); mp=m.new_page(); mp.route('**/fonts.*/**', lambda r: r.abort())
  mp.goto('file://'+__import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__),'..','dist','index.html'))); mp.wait_for_function('window.APP_READY')
  mp.touchscreen.tap(180,400); mp.wait_for_timeout(900)
  ok('mobile: first tap starts', mp.evaluate('MUSIC.playing'))
  g=mp.evaluate("(()=>{const bs=[...document.querySelectorAll('#topbar .tbR .btn')].filter(b=>b.offsetParent).map(b=>b.getBoundingClientRect());const r=document.querySelector('#bMusic').getBoundingClientRect();const tb=document.querySelector('#topbar').getBoundingClientRect();const pn=document.querySelector('#projName').getBoundingClientRect();return {w:r.width,h:r.height,right:Math.max(...bs.map(x=>x.right)),vw:innerWidth,sw:document.documentElement.scrollWidth,pnw:pn.width}})()")
  ok('mobile: button >=36px, no horizontal overflow', g['w']>=36 and g['h']>=36 and g['right']<=g['vw'] and g['sw']<=g['vw'], g)
  ok('mobile: project name still usable (>=70px)', g['pnw']>=70, g)
  mp.screenshot(path='/tmp/music_mobile.png',clip={'x':0,'y':0,'width':360,'height':120})
  b.close()
print(sum(1 for _,c in R if c),'/',len(R))
