from playwright.sync_api import sync_playwright
INK="()=>{ DOC.setItems([]); ED.setTool('select'); const pts=[]; for(let i=0;i<120;i++) pts.push([150+i*2, 250+40*Math.sin(i/12), .5]); const B=INK.build(pts,{set:INK.PRESETS.medium,u:1,width:8,color:'#6b4bff',pressure:false}); const b=B.bbox; const it=DOC.addShape({nameKey:'shape.stroke', vb:`0 0 ${b.x1-b.x0} ${b.y1-b.y0}`, s:B.markup(b.x0,b.y0), x:(b.x0+b.x1)/2, y:(b.y0+b.y1)/2, w:b.x1-b.x0, h:b.y1-b.y0, ink:{raw:pts.map(p=>[p[0]-b.x0,p[1]-b.y0,.5]), w:8, c:'#6b4bff', pr:false, u:1, set:Object.assign({},INK.PRESETS.medium)}}); DOC.select([it.id]); DOC.emit('items'); }"
SC=[('pen',"document.getElementById('tPen').click()"),
    ('penadv',"(()=>{document.getElementById('tPen').click(); setTimeout(()=>{document.querySelector('#penPop .ppAdv').open=true;},100);})()"),
    ('ink',INK+";UI.showInspector('props')"),
    ('settings',"IO.settings()"),
    ('cs',"CS.open({color:'#ff8800',title:'Fill',anchor:document.getElementById('bExport')})")]
with sync_playwright() as p:
  b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
  for (vn,w,h,t) in [('phone',360,740,True),('ipad',820,1180,True),('desk',1440,900,False)]:
    for sc,js in SC:
      c=b.new_context(viewport={'width':w,'height':h},has_touch=t,device_scale_factor=1); pg=c.new_page(); pg.route('**/fonts.*/**', lambda r: r.abort())
      pg.goto('file://'+__import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__),'..','dist','index.html'))); pg.wait_for_function('window.APP_READY'); pg.evaluate('window.APP_READY')
      if sc=='ink': pg.evaluate(INK)
      pg.evaluate(js); pg.wait_for_timeout(600)
      if sc=='ink':
        pg.evaluate("(()=>{const s=document.querySelector('[data-sec=ink]'); s && s.scrollIntoView({block:'start'});})()"); pg.wait_for_timeout(200)
      pg.screenshot(path=f'/home/claude/curprev/sh_{vn}_{sc}.png'); c.close()
  b.close()
