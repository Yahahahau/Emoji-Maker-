"""Brush performance in desktop Chrome, software rendering, with and without 4x CPU slow-down.
   work = our own drawing time per animation frame; delay = pointer event -> its pixels handed to the canvas; lift = everything done when the pen lifts."""
import sys, os, math; sys.path.insert(0,os.path.dirname(__file__))
from lib import *
from playwright.sync_api import sync_playwright
B=[('graphite',None),('charcoal',None),('hardround',None),('hardround',300),('softair',None),('spray',None),('watercolor',None),('oilbristle',None),('fingersmudge',None),('inkpen',None),('softeraser',None)]
with sync_playwright() as p:
  b=launch(p); pg=page(b,{'width':1366,'height':860},lang='en'); cdp=pg.context.new_cdp_session(pg)
  have=pg.evaluate("()=>BRUSH.all().map(b=>[b.id,b.eng,b.cat])"); ids={h[0] for h in have}
  pick=lambda n: n if n in ids else next(h[0] for h in have if (h[1]=='s' if 'smudge' in n else h[2]=='erase' if 'eraser' in n else 'bristle' in h[0]))
  pg.evaluate("()=>{const f=PAINT.up;window.__fr=[];const o=requestAnimationFrame}")
  for rate in (1,4):
    cdp.send('Emulation.setCPUThrottlingRate',{'rate':rate}); print(f'--- CPU {"as is" if rate==1 else "4x slower"}'); print(f'{"brush":16}{"size":>6}{"layer":>7}{"work ms":>9}{"worst":>7}{"delay ms":>10}{"lift ms":>9}{"dabs":>8}')
    for res in (1024,2048):
      for name,size in (B if res==1024 else B[2:4]+B[6:8]):
        id=pick(name)
        pg.evaluate("([i,s,r])=>{DOC.setItems([]);DOC.emit('all');BRUSH.S.eraseOn='paint';BRUSH.S.color='#cc3355';STUDIO.pick('hardround');BRUSH.reset('hardround');PAINT.addLayer(r);if(s!==0)BRUSH.set('hardround',{size:120})}",[id,size,res]); pg.wait_for_timeout(700)
        x,y,w,h=pg.evaluate("()=>{const r=document.getElementById('artboard').getBoundingClientRect();return [r.left,r.top,r.width,r.height]}")
        def go(k=60):
          pg.mouse.move(x+w*.15,y+h*.5); pg.mouse.down()
          for i in range(1,k+1): pg.mouse.move(x+w*(.15+.7*i/k),y+h*(.5+.2*math.sin(i/k*6.283)))
          t=pg.evaluate("()=>{window.__t=0;addEventListener('pointerup',()=>{const a=performance.now();queueMicrotask(()=>0);window.__t0=a},{capture:true,once:true});addEventListener('pointerup',()=>{window.__t=performance.now()-window.__t0},{once:true})}"); pg.mouse.up(); pg.wait_for_timeout(120)
        go(12); pg.evaluate("([i,s])=>{BRUSH.reset('hardround');STUDIO.pick(i);if(s)BRUSH.set(i,{size:s})}",[id,size]); pg.wait_for_timeout(400); go(20); pg.evaluate("PAINT.resetStats()"); [go() for _ in range(3)]
        s=pg.evaluate("()=>{const s=PAINT.stats;return {w:s.frames?s.ms/s.frames:0,m:s.max,l:s.latN?s.lat/s.latN:0,d:s.dabs/3,z:PAINT.brush().size,t:window.__t}}"); print(f'{id:16}{s["z"]:>6}{res:>7}{s["w"]:>9.1f}{s["m"]:>7.1f}{s["l"]:>10.1f}{s["t"]:>9.1f}{s["d"]:>8.0f}'); pg.evaluate("i=>BRUSH.reset(i)",id)
  cdp.send('Emulation.setCPUThrottlingRate',{'rate':1})
  # a long session: 400 strokes with undo in between
  pg.evaluate("()=>{DOC.setItems([]);DOC.emit('all');BRUSH.S.eraseOn='auto';STUDIO.pick('charcoal');PAINT.addLayer(1024)}"); pg.wait_for_timeout(600); cdp.send('HeapProfiler.enable'); mem=[]
  for k in range(400):
    a=k%17/17; pg.mouse.move(x+w*(.1+.6*a),y+h*(.1+.8*(k%11)/11)); pg.mouse.down(); pg.mouse.move(x+w*(.3+.5*a),y+h*(.1+.8*(k%7)/7),steps=6); pg.mouse.up()
    if k%25==24: pg.keyboard.press('Control+z')
    if k%100==99: pg.wait_for_timeout(2500); cdp.send('HeapProfiler.collectGarbage'); m=pg.evaluate("()=>[performance.memory.usedJSHeapSize/1e6|0,PAINT.memory().undo/1e6|0,PAINT.memory().versions,DOC.pictureRefs().length,(PAINT.stats.ms/PAINT.stats.frames).toFixed(1)]"); mem.append((k+1,*m))
  print('strokes, heap MB, undo MB, pictures kept, undo steps, work ms/frame'); [print('  ',m) for m in mem]
  r=pg.evaluate("async()=>{const t=performance.now();const f=await PAINT.png(1024,null);const a=performance.now()-t;await PAINT.prepare();const s=R.exportSVG();return {png1024_ms:a|0,png_kb:f.size>>10,svg_kb:s.length>>10,svg_ms:performance.now()-t-a|0,grain_and_tip_kb:PAINT.memory().tips>>10}}"); print(r); b.close()
