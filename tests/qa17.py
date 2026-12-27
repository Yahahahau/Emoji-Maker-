"""3.0 brushes: every brush, layers, undo, saving, files, erasing, pen input, presets, layout. Desktop Chrome with synthetic input."""
import sys, os, json, math; sys.path.insert(0,os.path.dirname(__file__))
from lib import *
from playwright.sync_api import sync_playwright
DIST=sys.argv[1] if len(sys.argv)>1 else 'dist'
ok=n=0
def T(name,c,info=''):
  global ok,n; n+=1; ok+=bool(c); print(('ok  ' if c else 'FAIL'),name,info if not c or info else '')
JS=r"""()=>{window.Q={
 art(){const r=document.getElementById('artboard').getBoundingClientRect();return [r.left,r.top,r.width,r.height]},
 use(id,o){STUDIO.pick(id);if(o)BRUSH.set(id,o);return PAINT.brush().id},
 color(c){BRUSH.S.color=c}, layer(){return PAINT.target()},
 px(v){const c=(()=>{const V=PAINT.versions.get(v);const o=new Uint8ClampedArray(V.w*V.h*4),cols=Math.ceil(V.w/128);V.tiles.forEach((d,i)=>{if(!d)return;const x0=i%cols*128,y0=(i/cols|0)*128,n=Math.min(128,V.w-x0),m=Math.min(128,V.h-y0);for(let y=0;y<m;y++)o.set(d.subarray(y*n*4,(y+1)*n*4),((y0+y)*V.w+x0)*4)});return {w:V.w,h:V.h,d:o}})();return c},
 hash(v){const {d}=Q.px(v);let h=2166136261;for(let i=0;i<d.length;i++){h^=d[i];h=Math.imul(h,16777619)}return h>>>0},
 stat(v){const {w,h,d}=Q.px(v);let n=0,s=0,x0=w,y0=h,x1=0,y1=0;for(let i=0;i<w*h;i++){const a=d[i*4+3];if(a>8){n++;s+=a;const x=i%w,y=i/w|0;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}}return {n,mean:n?s/n:0,box:[x0,y0,x1,y1]}},
 at(v,x,y){const {w,d}=Q.px(v),i=(Math.round(y)*w+Math.round(x))*4;return [...d.slice(i,i+4)]},
 async pic(px,o){const u=URL.createObjectURL(o.blob);const im=new Image();await new Promise((y,n)=>{im.onload=y;im.onerror=n;im.src=u});const c=document.createElement('canvas');c.width=c.height=px;const g=c.getContext('2d');g.drawImage(im,0,0,px,px);return g.getImageData(0,0,px,px)},
 /* what the eye sees: over white and over black, largest difference of any channel (PNG rounds the hidden colour of faint pixels) */
 snap(v){window._s=Q.px(v)}, seen(v){const a=window._s.d,b=Q.px(v).d;let m=0;for(let i=0;i<a.length;i+=4){const p=a[i+3]/255,q=b[i+3]/255;m=Math.max(m,Math.abs(a[i+3]-b[i+3]));for(let c=0;c<3;c++)m=Math.max(m,Math.abs(a[i+c]*p-b[i+c]*q),Math.abs(a[i+c]*p+255*(1-p)-b[i+c]*q-255*(1-q)))}return Math.round(m*10)/10},
 clear(){DOC.setItems([]);DOC.commit&&DOC.commit();DOC.emit('all')}
}}"""
def art(pg): return pg.evaluate('Q.art()')
def stroke(pg,pts,steps=1):
  x,y,w,h=art(pg); P=[(x+a*w,y+b*h) for a,b in pts]; pg.mouse.move(*P[0]); pg.mouse.down()
  for q in P[1:]: pg.mouse.move(*q,steps=steps)
  pg.mouse.up(); pg.wait_for_timeout(30)
wave=lambda x0=.12,x1=.88,yc=.5,amp=.12,k=36:[(x0+(x1-x0)*i/k,yc+amp*math.sin(i/k*6.283)) for i in range(k+1)]
def open_(b,vp={'width':1366,'height':860},**k): pg=page(b,vp,dist=DIST,**k); pg.evaluate(JS); return pg
with sync_playwright() as p:
  b=launch(p); errs=[]; pg=open_(b,errs=errs,lang='en')
  pg.evaluate("()=>{const i=DOC.make({ref:'na-1f600',x:256,y:256,w:300,h:300});DOC.items.push(i);DOC.commit();DOC.emit('all')}")
  # ---- every brush, in the app, with its own settings
  ids=pg.evaluate("()=>BRUSH.all().map(b=>[b.id,b.cat,b.eng,!!b.erase])"); T('built-in brushes',len(ids)>=40,len(ids)); bad=[]; slow=[]
  pg.keyboard.press('b'); pg.wait_for_timeout(300); T('B picks up the brush',pg.evaluate("ED.tool")=='brush')
  pg.evaluate("Q.use('round',{});Q.color('#2f7de1')"); pg.evaluate("()=>{PAINT.addLayer()}"); base=None
  for id,cat,eng,er in ids:
    pg.evaluate("([i,er])=>{Q.use(i);if(er)BRUSH.S.eraseOn='paint'}",[id,er])
    if (er or eng=='s') and not base:
      pg.evaluate("()=>{BRUSH.S.eraseOn='auto'}"); pg.evaluate("Q.use('round')"); pg.evaluate("Q.use('round',{size:120,hard:100})"); L=pg.evaluate("()=>{const l=PAINT.live();DOC.select([l[l.length-1].id]);return l.length}"); stroke(pg,[(.1,.5),(.5,.5),(.9,.5)],6); pg.evaluate("BRUSH.reset('round')"); base=True; pg.evaluate("([i,er])=>{Q.use(i);if(er)BRUSH.S.eraseOn='paint'}",[id,er])
    a=pg.evaluate("()=>{PAINT.resetStats();const t=PAINT.target();return [DOC.items.length,t&&Q.hash(t.v),t&&Q.stat(t.v).n]}"); stroke(pg,wave()); c=pg.evaluate("()=>{const t=PAINT.target();return [DOC.items.length,t&&Q.hash(t.v),t&&Q.stat(t.v).n,PAINT.stats.frames?PAINT.stats.ms/PAINT.stats.frames:0,PAINT.stats.max,(DOC.items[DOC.items.length-1].s||'').length]}")
    good = c[0]==a[0]+1 and c[5]>40 if eng=='v' else (c[1]!=a[1] and (c[2]<a[2] if er and id!='softeraser' else True))
    if not good: bad.append((id,a,c))
    if c[4]>24: slow.append((id,round(c[3],1),round(c[4],1)))
    if eng=='r' and not er: pg.evaluate("PAINT.clearLayer(PAINT.target())")
  T('every brush leaves its mark on the right kind of layer',not bad,bad); print('     frames above 24 ms:',slow)
  T('paint layers and paths live side by side',pg.evaluate("()=>{const k=new Set(DOC.items.map(i=>i.kind));return k.has('paint')&&k.has('shape')&&k.has('asset')}"))

  # ---- undo and redo are exact; one stroke is one step
  pg.evaluate("()=>{Q.clear();BRUSH.S.eraseOn='auto';Q.use('watercolor');PAINT.addLayer()}"); H=[pg.evaluate("Q.hash(PAINT.target().v)")]
  for k,(id,col) in enumerate([('watercolor','#2f7de1'),('charcoal','#1d2a5a'),('bristle','#e8436a'),('softair','#ffb020')]):
    pg.evaluate("([i,c])=>{Q.use(i);Q.color(c)}",[id,col]); stroke(pg,wave(yc=.3+k*.12)); H.append(pg.evaluate("Q.hash(PAINT.target().v)"))
  T('four strokes, four pictures',len(set(H))==5)
  back=[]; 
  for k in range(4): pg.keyboard.press('Control+z'); pg.wait_for_timeout(60); back.append(pg.evaluate("[Q.hash(PAINT.target().v),PAINT.session&&PAINT.session.v===PAINT.target().v]"))
  T('undo returns each earlier picture bit for bit',[q[0] for q in back]==H[:4][::-1],back); T('the visible canvas follows undo',all(q[1] for q in back) and pg.evaluate("()=>{const s=PAINT.session,d=s.g.getImageData(0,0,s.cv.width,s.cv.height).data;return !d.some(v=>v)}"))
  fw=[]
  for k in range(4): pg.keyboard.press('Control+Shift+z'); pg.wait_for_timeout(60); fw.append(pg.evaluate("Q.hash(PAINT.target().v)"))
  T('redo brings them back',fw==H[1:],fw)
  sh=pg.evaluate("()=>{const a=PAINT.versions,l=DOC.pictureRefs().filter(v=>a.get(v)).map(v=>a.get(v).tiles);const last=l[l.length-1];let s=0,t=0;for(let i=1;i<l.length;i++)l[i].forEach((q,k)=>{if(q){t++;if(q===l[i-1][k])s++}});return [s,t]}"); T('steps share the tiles they have in common',sh[0]>0,sh)

  # ---- order: emoji < paint < shape, on screen, in PNG and in SVG
  pg.evaluate("()=>{Q.clear();const i=DOC.make({ref:'na-1f600',x:256,y:256,w:400,h:400});DOC.items.push(i);DOC.commit();DOC.emit('all');Q.use('hardround',{size:90});Q.color('#0000ff');PAINT.addLayer()}"); stroke(pg,[(.2,.5),(.5,.5),(.8,.5)],8)
  pg.evaluate("()=>{BRUSH.reset('hardround');DOC.addShape({vb:'0 0 60 200',s:'<rect width=\"60\" height=\"200\" fill=\"#00ff00\"/>',x:256,y:256,w:60,h:200});DOC.select([PAINT.live()[0].id])}"); pg.wait_for_timeout(400)
  x,y,w,h=art(pg); import io
  from PIL import Image
  def shot(): return Image.open(io.BytesIO(pg.screenshot())).convert('RGB')
  def at(im,a,c): return im.getpixel((int(x+a*w),int(y+c*h)))
  im=shot(); T('on screen while painting: paint covers the emoji',at(im,.3,.5)[2]>200 and at(im,.3,.5)[0]<40,at(im,.3,.5)); T('on screen while painting: the shape covers the paint',at(im,.5,.5)[1]>200 and at(im,.5,.5)[2]<60,at(im,.5,.5))
  pg.evaluate("ED.setTool('select')"); pg.wait_for_timeout(700); pg.evaluate("DOC.select([])"); pg.wait_for_timeout(200); im2=shot(); T('same picture after putting the brush down',at(im2,.3,.5)[2]>200 and at(im2,.5,.5)[1]>200 and pg.evaluate("!PAINT.session&&!document.getElementById('paintLive')"),(at(im2,.3,.5),at(im2,.5,.5)))
  r=pg.evaluate("""async()=>{const B=await PAINT.png(256,null),a=await Q.pic(256,{blob:B});await PAINT.prepare();const svg=R.exportSVG({size:256}),vec=R.exportSVG({size:256,vectorOnly:true});const s=await Q.pic(256,{blob:new Blob([svg],{type:'image/svg+xml'})}),v=await Q.pic(256,{blob:new Blob([vec],{type:'image/svg+xml'})});
    const g=(d,x,y)=>[...d.data.slice((y*256+x)*4,(y*256+x)*4+4)];let diff=0;for(let i=0;i<a.data.length;i+=4)if(Math.abs(a.data[i]-s.data[i])+Math.abs(a.data[i+1]-s.data[i+1])+Math.abs(a.data[i+2]-s.data[i+2])+Math.abs(a.data[i+3]-s.data[i+3])>48)diff++;
    return {png:[g(a,77,128),g(a,128,128),g(a,2,2)],svg:[g(s,77,128),g(s,128,128)],diff:diff/65536,img:(svg.match(/<image/g)||[]).length,data:/href="data:image\\/png;base64,/.test(svg),blob:/blob:/.test(svg),vimg:/<image/.test(vec),vpx:g(v,77,128)}}""")
  T('PNG: paint over emoji, shape over paint, clear corner',r['png'][0][2]>200 and r['png'][1][1]>200 and r['png'][2][3]==0,r['png']); T('SVG carries the paint layer inside the file',r['img']==1 and r['data'] and not r['blob'],r); T('SVG and PNG look the same',r['diff']<.01,r['diff']); T('vector-only SVG has no picture in it',not r['vimg'] and r['vpx'][0]>200,r['vpx'])
  # inside a group: order holds while painting
  pg.evaluate("()=>{DOC.select(DOC.items.map(i=>i.id));const g=DOC.group();DOC.select([PAINT.live()[0].id]);ED.setTool('brush')}"); pg.wait_for_timeout(400); im=shot(); T('inside a group the shape still covers the paint',at(im,.5,.5)[1]>200 and at(im,.3,.5)[2]>200,(at(im,.5,.5),at(im,.3,.5)))
  # a turned, scaled layer is painted where the pointer is
  pg.evaluate("()=>{Q.clear();ED.setTool('select');Q.use('hardround',{size:20});const l=PAINT.addLayer();Object.assign(l,{x:300,y:220,w:300,h:300,rot:30});DOC.commit();DOC.emit('all')}"); pg.wait_for_timeout(700); stroke(pg,[(.55,.45),(.56,.45)],2); q=pg.evaluate("()=>{const l=PAINT.target(),s=Q.stat(l.v).box,M=PAINT.pxToDoc(l);return TF.ap(M,(s[0]+s[2])/2,(s[1]+s[3])/2).map(v=>v/512)}"); T('a turned layer is painted under the pointer',abs(q[0]-.555)<.006 and abs(q[1]-.45)<.006,q)
  d=pg.evaluate("()=>{const s=Q.stat(PAINT.target().v).box,M=PAINT.pxToDoc(PAINT.target());return (s[2]-s[0])*Math.hypot(M[0],M[1])}"); T('brush size is measured on the artboard, not in layer pixels',19<d<30,d); pg.evaluate("BRUSH.reset('hardround')")

  # ---- erasing
  pg.evaluate("()=>{Q.clear();Q.use('hardround',{size:100});Q.color('#ff0000');PAINT.addLayer()}"); stroke(pg,[(.2,.5),(.8,.5)],10); pg.evaluate("()=>{BRUSH.reset('hardround');BRUSH.S.eraseOn='auto';ED.setTool('erase');Q.use('softeraser',{size:60})}"); stroke(pg,[(.5,.2),(.5,.8)],10)
  e=pg.evaluate("()=>{const v=PAINT.target().v;return [Q.at(v,512,512)[3],Q.at(v,512+38,512)[3],Q.at(v,300,512)[3]]}"); T('soft eraser: clear in the middle, partial at the rim, untouched beside',e[0]<70 and 5<e[1]<250 and e[2]>250,e)
  pg.evaluate("()=>{Q.clear();BRUSH.reset('softeraser');const i=DOC.make({ref:'na-1f600',x:256,y:256,w:400,h:400});DOC.items.push(i);DOC.commit();DOC.emit('all');DOC.select([]);ED.setTool('erase');Q.use('eraser',{size:40})}"); stroke(pg,[(.1,.5),(.9,.5)],20); e=pg.evaluate("""async()=>{const i=DOC.items[0],a=await Q.pic(128,{blob:await PAINT.png(128,null)}),svg=R.exportSVG({size:128}),s=await Q.pic(128,{blob:new Blob([svg],{type:'image/svg+xml'})}),g=(d,x,y)=>d.data[(y*128+x)*4+3];return {er:(i.er||[]).length,mid:g(s,64,64),low:g(s,64,90),kind:i.kind,ref:i.ref}}"""); T('eraser on a vector: hole in the picture, shape still whole',e['er']==1 and e['mid']==0 and e['low']>250 and e['ref']=='na-1f600',e)
  pg.evaluate("()=>PAINT.unerase(DOC.items[0])"); T('erased parts come back',pg.evaluate("()=>!DOC.items[0].er")); pg.keyboard.press('Control+z'); T('and undo erases again',pg.evaluate("()=>!!DOC.items[0].er")); pg.evaluate("BRUSH.reset('eraser')")
  sp=pg.evaluate("async()=>{ED.setTool('select');DOC.select([DOC.items[0].id]);const r=await UNITS.separateSelected();let n=0,m=0;DOC.walk(i=>{if(i.kind!=='group'){n++;if(i.er)m++}});return [r&&r.ok,n,m]}"); T('separating keeps what was erased',sp[0] and sp[1]>1 and sp[1]==sp[2],sp)

  # ---- smudge moves pixels instead of blurring them
  pg.evaluate("()=>{Q.clear();Q.use('hardround',{size:60});Q.color('#ff0000');PAINT.addLayer()}"); stroke(pg,[(.2,.3),(.2,.7)],10); pg.evaluate("()=>{BRUSH.reset('hardround');ED.setTool('smudge');Q.use('fingersmudge',{size:50,sStr:95})}") if pg.evaluate("()=>!!BRUSH.base('fingersmudge')") else pg.evaluate("()=>{BRUSH.reset('hardround');ED.setTool('smudge');const b=BRUSH.all().find(b=>b.eng==='s');Q.use(b.id,{size:50,sStr:95})}")
  a=pg.evaluate("Q.stat(PAINT.target().v).box"); stroke(pg,[(.2,.5),(.6,.5)],30); c=pg.evaluate("()=>{const v=PAINT.target().v,q=Q.at(v,Math.round(.36*1024),512);return {box:Q.stat(v).box,q,far:Q.at(v,820,512)[3]}}"); T('smudge drags colour well past its old edge',c['box'][2]-a[2]>120 and c['q'][0]>200 and c['q'][3]>30 and c['far']==0,(a,c)); pg.evaluate("()=>BRUSH.all().forEach(b=>BRUSH.reset(b.id))")

  # ---- blend modes
  m=pg.evaluate("""()=>{const out={};const mk=()=>{const S=RASTER.Surface(64,64);for(let i=0;i<4096;i++){S.L.set([200,120,40,255],i*4)}S.V.set(S.L);return S};RASTER.MODES.forEach(k=>{const S=mk(),B=Object.assign({},BRUSH.DEF,{size:40,hard:100,sp:10,blend:k}),P=STROKE.Proc(B,1,{pressure:false});for(let i=0;i<6;i++)P.push({x:20+i*4,y:32,p:.5,tl:0,az:0,tw:0,T:i*8});P.finish();const p=STROKE.Painter(S,B,{color:'#5080c0',k:1,seed:1,pen:false});p.paint(P.pts,1e15);p.end(P.pts);S.composite({op:1,mode:k,erase:false,col:p.base,multi:p.multi,edge:null});const i=(32*64+32)*4;out[k]=[...S.V.slice(i,i+4)]});return out}""")
  exp=dict(normal=(80,128,192),multiply=(63,60,30),screen=(217,188,202),darken=(80,120,40),lighten=(200,128,192),diff=(120,8,152),add=(255,248,232),behind=(200,120,40)); w=[(k,m[k],v) for k,v in exp.items() if any(abs(i-j)>3 for i,j in zip(m[k],v))]; T('blend modes match the W3C formulas',not w,w); T('all modes give an opaque, distinct result',len({tuple(v) for v in m.values()})>=11 and all(v[3]==255 for v in m.values()),m)

  # ---- hard cases: huge, tiny, one tap, sharp corner, very fast, very long
  pg.evaluate("()=>{Q.clear();PAINT.addLayer();Q.use('hardround',{size:400})}"); stroke(pg,[(.3,.3),(.7,.7)],4); big=pg.evaluate("Q.stat(PAINT.target().v).n"); pg.evaluate("()=>{PAINT.clearLayer(PAINT.target());BRUSH.set('hardround',{size:1})}"); stroke(pg,wave()); small=pg.evaluate("Q.stat(PAINT.target().v)"); pg.evaluate("()=>{PAINT.clearLayer(PAINT.target());BRUSH.set('hardround',{size:30})}"); stroke(pg,[(.5,.5)]); tap=pg.evaluate("Q.stat(PAINT.target().v).n")
  T('400 px, 1 px and a single tap all paint',big>300000 and small['n']>900 and 1500<tap<5200,(big,small['n'],tap))
  pg.evaluate("()=>{PAINT.clearLayer(PAINT.target());BRUSH.set('hardround',{size:12})}"); stroke(pg,[(.1,.5),(.5,.1),(.9,.5)]); gap=pg.evaluate("()=>{const v=PAINT.target().v,{w,d}=Q.px(v);let g=0;for(let x=130;x<890;x++){let hit=0;for(let y=60;y<640;y++)if(d[(y*w+x)*4+3]>100){hit=1;break}if(!hit)g++}return g}"); T('a very fast stroke (3 samples) has no gaps',gap==0,gap)
  pg.evaluate("()=>{PAINT.clearLayer(PAINT.target());BRUSH.reset('hardround');Q.use('graphite');PAINT.resetStats()}"); stroke(pg,[(.5+.38*math.cos(t/14)*t/900,.5+.38*math.sin(t/14)*t/900) for t in range(900)]); st=pg.evaluate("PAINT.stats"); T('a long stroke stays within frame budget',st['ms']/st['frames']<16,{k:round(v,1) if isinstance(v,float) else v for k,v in st.items() if k!='last'})
  # ---- input through the pen path of the browser (CDP pen events)
  cdp=pg.context.new_cdp_session(pg); x,y,w,h=art(pg)
  def pen(t,a,c,f=.5,tx=0,ty=0,tw=0): cdp.send('Input.dispatchMouseEvent',dict(type=t,x=x+a*w,y=y+c*h,button='left',buttons=0 if t=='mouseReleased' else 1,pointerType='pen',force=f,tiltX=tx,tiltY=ty,twist=tw,clickCount=1))
  def penline(yc,f0,f1,**k):
    pen('mousePressed',.15,yc,f0,**k)
    for i in range(1,31): pen('mouseMoved',.15+.7*i/30,yc,f0+(f1-f0)*i/30,**k)
    pen('mouseReleased',.85,yc,0,**k); pg.wait_for_timeout(40)
  wd="([x,y])=>{const {w,h,d}=Q.px(PAINT.target().v);let n=0;for(let i=0;i<h;i++)if(d[(i*w+(x*w|0))*4+3]>90&&Math.abs(i/h-y)<.12)n++;return n}"
  pg.evaluate("()=>{Q.clear();PAINT.addLayer();Q.use('round',{size_p:90,size:50});Q.color('#102030')}"); penline(.3,.1,1); a=[pg.evaluate(wd,[.25,.3]),pg.evaluate(wd,[.75,.3])]; T('pen pressure widens the line',a[1]>a[0]*1.7 and a[0]>0,a); s=pg.evaluate("PAINT.seen"); T('pressure is reported as seen only now',s['pen'] and s['pressure'] and not s['twist'],s)
  pg.evaluate("()=>BRUSH.set('round',{size_p:0,size_t:90,size:24})"); penline(.5,.6,.6); t0=pg.evaluate(wd,[.5,.5]); penline(.75,.6,.6,tx=60,ty=20); t1=pg.evaluate(wd,[.5,.75]); T('pen tilt changes the line',t1>t0*1.25,(t0,t1)); penline(.75,.6,.6,tw=90); s=pg.evaluate("PAINT.seen"); T('tilt and barrel roll are noticed',s['tilt'] and s['twist'],s); pg.evaluate("BRUSH.reset('round')")
  # palm: touches are ignored while the pen draws; afterwards one finger pans and two zoom
  tch=lambda t,pts: cdp.send('Input.dispatchTouchEvent',dict(type=t,touchPoints=[dict(x=x+a*w,y=y+c*h,id=i) for i,(a,c) in enumerate(pts)]))
  v0=pg.evaluate("[PAINT.stats.strokes,ED.vp.z,ED.vp.tx]"); pen('mousePressed',.2,.2,.5); pen('mouseMoved',.3,.2,.5); tch('touchStart',[(.6,.8)]); tch('touchMove',[(.7,.9)]); busy=pg.evaluate("[PAINT.busy,ED.vp.tx]"); tch('touchEnd',[]); pen('mouseMoved',.4,.2,.5); pen('mouseReleased',.4,.2,0); pg.wait_for_timeout(60); T('a resting palm neither draws nor moves the view',busy[0] and busy[1]==v0[2] and pg.evaluate("PAINT.stats.strokes")==v0[0]+1,busy)
  hh=pg.evaluate("Q.hash(PAINT.target().v)"); tch('touchStart',[(.5,.5)]); tch('touchMove',[(.55,.55)]); tch('touchMove',[(.6,.6)]); tch('touchEnd',[]); pg.wait_for_timeout(300); v=pg.evaluate("[ED.vp.tx,Q.hash(PAINT.target().v)]"); T('after a pen was used, a finger moves the view',v[0]!=v0[2] and v[1]==hh,v)
  pg.evaluate("()=>{BRUSH.S.finger='draw';ED.fit(0)}"); pg.wait_for_timeout(200); x,y,w,h=art(pg); tch('touchStart',[(.5,.5)]); tch('touchMove',[(.6,.6)]); tch('touchEnd',[]); pg.wait_for_timeout(80); T('unless fingers are set to draw',pg.evaluate("Q.hash(PAINT.target().v)")!=hh)
  hh=pg.evaluate("Q.hash(PAINT.target().v)"); tch('touchStart',[(.4,.5)]); tch('touchMove',[(.42,.5)]); tch('touchStart',[(.42,.5),(.6,.5)]); tch('touchMove',[(.35,.5),(.7,.5)]); tch('touchMove',[(.3,.5),(.75,.5)]); tch('touchEnd',[]); pg.wait_for_timeout(400); z=pg.evaluate("[ED.vp.z,Q.hash(PAINT.target().v),PAINT.busy]"); T('two fingers zoom and leave no stray mark',z[0]>v0[1]*1.05 and z[1]==hh and not z[2],z)
  tch('touchStart',[(.4,.5)]); tch('touchMove',[(.45,.5)]); tch('touchCancel',[]); pg.wait_for_timeout(60); z=pg.evaluate("[Q.hash(PAINT.target().v),PAINT.busy]"); T('an interrupted touch is taken back cleanly',z[0]==hh and not z[1],z); pg.evaluate("()=>{BRUSH.S.finger='auto';ED.fit(0)}"); pg.wait_for_timeout(200)
  # the canvas sits exactly on the artboard at any zoom
  off=pg.evaluate("""async()=>{const o=[];for(const z of [.5,1.7,4]){ED.zoomTo(ED.vp.z*z);await new Promise(r=>setTimeout(r,500));const a=document.getElementById('artboard').getBoundingClientRect(),c=document.getElementById('paintLive').getBoundingClientRect();o.push(Math.max(Math.abs(a.left-c.left),Math.abs(a.top-c.top),Math.abs(a.right-c.right),Math.abs(a.bottom-c.bottom)));ED.fit(0);await new Promise(r=>setTimeout(r,200))}return o}"""); T('layer canvas lines up at every zoom',max(off)<.6,off)

  # ---- hidden / locked / missing targets
  g=pg.evaluate("()=>{const l=PAINT.target();DOC.update(l.id,{lock:true});return Q.hash(l.v)}"); stroke(pg,wave()); T('a locked layer is not painted on',pg.evaluate("Q.hash(PAINT.live()[0].v)")==g and pg.evaluate("DOC.items.length")==1); pg.evaluate("()=>DOC.update(PAINT.live()[0].id,{lock:false,hide:true})"); stroke(pg,wave()); T('nor a hidden one',pg.evaluate("Q.hash(PAINT.live()[0].v)")==g); pg.evaluate("()=>DOC.update(PAINT.live()[0].id,{hide:false})")

  # ---- vector strokes stay editable
  pg.evaluate("()=>{Q.clear();Q.use('inkpen');Q.color('#123456')}"); stroke(pg,wave()); v=pg.evaluate("()=>{const i=DOC.items[0];const a=i.s;ED.inkApply(i,{w:i.ink.w*2});return {k:i.kind,pts:(a.match(/[CL]/g)||[]).length,ch:i.s!==a,raw:i.ink.raw.length,b:!!i.ink.b,sel:DOC.sel.length}}"); T('ink is a path that can be re-made with other settings',v['k']=='shape' and v['ch'] and v['raw']>20 and v['b'] and 4<v['pts']<160,v)
  pg.evaluate("()=>{DOC.select([DOC.items[0].id]);ED.setTool('select');ED.setMode('nodes')}"); T('and edited point by point',pg.evaluate("ED.mode")=='nodes'); pg.evaluate("()=>ED.cancelMode()")

  # ---- files and visits
  pg.evaluate("()=>{Q.clear();Q.use('charcoal');Q.color('#aa3311');PAINT.addLayer()}"); stroke(pg,wave()); pg.wait_for_timeout(1500); pg.evaluate("Q.snap(PAINT.target().v)")
  f=pg.evaluate("async()=>{const d=await IO.projectFile('t');const s=JSON.stringify(d);const k=Object.keys(d.paint);DOC.setItems([]);DOC.emit('all');PAINT.versions.clear();IO.loadData(JSON.parse(s));for(let i=0;i<50;i++){await new Promise(r=>setTimeout(r,60));const V=PAINT.versions.get(PAINT.live()[0].v);if(V&&V.tiles)break}return [s.length,k.length,Q.seen(PAINT.live()[0].v)]}"); T('project file brings the paint back, no visible difference',f[2]<=1.5 and f[1]==1,f)
  rej=pg.evaluate("""()=>{const base=()=>({app:'svg-emoji-maker',version:1,name:'x',items:[DOC.make({kind:'paint',x:1,y:1,w:9,h:9,pw:64,ph:64,v:'pabc'})]});const t=(f)=>{const d=JSON.parse(JSON.stringify(Object.assign(IO.projectData('x'),{items:base().items})));f(d);try{IO.loadData(d);return 'took it'}catch(e){return 'refused'}};return [t(d=>{d.paint={pabc:{png:'javascript:alert(1)'}}}),t(d=>{d.items[0].pw=99999}),t(d=>{d.items[0].v='../x"'}),t(d=>{d.items=[Object.assign(DOC.make({kind:'shape',vb:'0 0 9 9',s:'<path d="M0 0h9v9z"/>',x:1,y:1,w:9,h:9}),{er:[{a:1,d:'"/><script>'}]})]})]}"""); T('files with bad paint data are refused',all(q=='refused' for q in rej),rej)
  if DIST=='dist':
    pg.evaluate("()=>{Q.clear();Q.use('watercolor');Q.color('#2277cc');PAINT.addLayer()}"); stroke(pg,wave()); hh=pg.evaluate("()=>{Q.snap(PAINT.target().v);return btoa(String.fromCharCode(...Q.px(PAINT.target().v).d.filter((v,i)=>i%4===3&&i%97===0)))}"); pg.wait_for_timeout(2600); ls=pg.evaluate("()=>{let n=0,img=0;for(let i=0;i<localStorage.length;i++){const v=localStorage.getItem(localStorage.key(i));n+=v.length;if(/data:image\\/png/.test(v))img++}return [n,img]}"); T('no picture data in localStorage',ls[1]==0,ls)
    pg.reload(); pg.wait_for_function('window.APP_READY'); pg.evaluate('window.APP_READY'); pg.evaluate(JS); pg.wait_for_timeout(1500); T('paint is still there on the next visit',pg.evaluate("()=>PAINT.live().length&&btoa(String.fromCharCode(...Q.px(PAINT.live()[0].v).d.filter((v,i)=>i%4===3&&i%97===0)))")==hh); T('and shown without a brush in the hand',pg.evaluate("()=>{const i=document.querySelector('#items image[data-pv]');return !!i&&/^blob:/.test(i.getAttribute('href')||'')}"))

  # ---- a paint layer in the zoom picture, and disk use
  if DIST=='dist':
    pg.evaluate("()=>{Q.clear();Q.use('hardround',{size:160});Q.color('#ff0000');PAINT.addLayer()}"); pg.wait_for_timeout(600)
    for k in range(14): stroke(pg,[(.3,.5),(.5+.02*k,.5)],4); pg.wait_for_timeout(620)
    pg.evaluate("BRUSH.reset('hardround')"); pg.wait_for_timeout(2600); q=pg.evaluate("()=>new Promise((y,n)=>{const r=indexedDB.open('svg-emoji-maker-paint',1);r.onsuccess=()=>{const g=r.result.transaction('px').objectStore('px').getAllKeys();g.onsuccess=()=>{r.result.close();y([g.result.length,g.result.includes(PAINT.target().v)])}}})"); T('disk keeps the open picture, not every undo step',q[1] and q[0]<=9,q)
  z=pg.evaluate("async()=>{Q.clear();DOC.items.push(DOC.make({ref:'na-1f600',x:256,y:256,w:300,h:300}));Q.use('hardround',{size:120});Q.color('#ff0000');const l=PAINT.addLayer();const S=PAINT.session.S;const c=document.createElement('canvas');c.width=c.height=64;await PAINT.paintTo(c.getContext('2d'),DOC.items,[.125,0,0,.125,0,0],64,64);return c.getContext('2d').getImageData(32,32,1,1).data[3]}"); T('the zoom picture is drawn with paint layers too',z>200,z); pg.evaluate("BRUSH.reset('hardround')")

  # ---- presets
  P=pg.evaluate("""async()=>{const o={},b0=JSON.stringify(BRUSH.base('charcoal'));BRUSH.use('charcoal');BRUSH.set('charcoal',{size:77,gDepth:12});o.changed=BRUSH.changed('charcoal');o.base=JSON.stringify(BRUSH.base('charcoal'))===b0;const id=BRUSH.add(BRUSH.get('charcoal'),'Mine <b>');BRUSH.reset('charcoal');o.reset=BRUSH.get('charcoal').size!==77;o.copy=BRUSH.get(id).size===77;BRUSH.rename(id,'Better');o.name=BRUSH.name(BRUSH.base(id));
    const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');g.fillRect(16,16,32,32);const as=await BRUSH.addAsset(c.toDataURL(),'tip');BRUSH.set(id,{tip:as});BRUSH.save(id);const t=BRUSH.toFile([id]),d=JSON.parse(t);o.file=[d.format,d.version,d.brushes.length,Object.keys(d.assets).length];BRUSH.remove(id);o.gone=!BRUSH.base(id);const ids=await BRUSH.fromFile(t);o.back=BRUSH.get(ids[0]).size===77&&!!TIPS.tip(BRUSH.get(ids[0]).tip);
    const bad=async s=>{try{await BRUSH.fromFile(s);return 0}catch(e){return 1}};o.bad=[await bad('nope'),await bad('{}'),await bad(JSON.stringify({format:'emoji-maker-brushes',version:9,brushes:[{}]}))];const w=await BRUSH.fromFile(JSON.stringify({format:'emoji-maker-brushes',version:1,brushes:[{id:'zz',name:'Wild',eng:'r',size:1e9,hard:-5,tip:'<img>',blend:'evil',junk:1}]}));const q=BRUSH.get(w[0]);o.clean=[q.size,q.hard,q.tip,q.blend,q.junk];return o}""")
  T('settings change a working copy, never the built-in',P['changed'] and P['base'] and P['reset'] and P['copy'] and P['name']=='Better',P); T('brush file carries its picture and comes back',P['file']==['emoji-maker-brushes',1,1,1] and P['gone'] and P['back'],P); T('bad files refused, wild values tamed',P['bad']==[1,1,1] and P['clean'][:2]==[400,0] and P['clean'][2]=='round' and P['clean'][3]=='normal' and P['clean'][4] is None,P['clean'])

  # ---- many strokes: memory stays bounded
  pg.evaluate("()=>{Q.clear();Q.use('bristle');PAINT.addLayer()}"); m0=pg.evaluate("performance.memory.usedJSHeapSize")
  for k in range(130): stroke(pg,[(.1,.05+.9*(k%19)/19),(.5,.1+.8*(k%13)/13),(.9,.05+.9*(k%7)/7)],3)
  pg.wait_for_timeout(2200); mm=pg.evaluate("()=>[PAINT.memory(),performance.memory.usedJSHeapSize,DOC.pictureRefs().length]"); T('130 strokes: undo memory and version count stay bounded',mm[0]['undo']<2.3e8 and mm[0]['versions']<=mm[2]+3,(m0,mm))
  T('no errors in the whole session',not errs,errs[:6]); pg.close()

  # ---- layout: every control of the bar and the two panels is reachable
  for name,vp,touch in [('desktop',(1366,768),0),('iPad landscape',(1180,820),1),('iPad portrait',(820,1180),1),('small tablet',(768,1024),1),('phone',(390,844),1),('small phone',(360,640),1),('tiny phone',(320,568),1),('Sekai frame',(390,693),1)]:
    er=[]; q=open_(b,vp={'width':vp[0],'height':vp[1]},touch=bool(touch),errs=er,lang='th'); q.evaluate("()=>STUDIO.enter()"); q.wait_for_timeout(900)
    inside="""s=>{const W=innerWidth,H=innerHeight,o=[];document.querySelectorAll(s).forEach(e=>{const r=e.getBoundingClientRect();if(r.width<1)return;if(r.left<-.5||r.right>W+.5||r.top<-.5||r.bottom>H+.5)o.push((e.dataset.bb||e.className||e.tagName)+[r.left|0,r.top|0,r.right|0,r.bottom|0])});return o}"""
    o=q.evaluate(inside,'#brushBar .btn,#brushBar .cbtn,#brushBar .sld'); small=q.evaluate("(m)=>[...document.querySelectorAll('#brushBar .btn,#brushBar .cbtn')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&(r.width<m||r.height<m)}).map(e=>e.dataset.bb)",32); mob=vp[0]<=720
    if mob: q.tap('#nLib'); q.wait_for_timeout(700)
    else: q.evaluate("UI.showLib()"); q.wait_for_timeout(500)
    l=q.evaluate("""()=>{const b=document.getElementById('bList').getBoundingClientRect(),f=document.querySelector('.bFoot').getBoundingClientRect();return [b.height|0,b.right<=innerWidth+.5,f.bottom<=innerHeight+61,document.querySelectorAll('.bItem').length,document.getElementById('bList').scrollWidth<=document.getElementById('bList').clientWidth+1]}""")
    q.evaluate("()=>{UI.showInspector('brush')}"); q.wait_for_timeout(700); s=q.evaluate("""()=>{const b=document.getElementById('inspBody');b.querySelectorAll('.sec.closed [data-bsh]').forEach(e=>e.click());const r=b.getBoundingClientRect(),bad=[...b.querySelectorAll('.sld,.btn,.bPick button,.bCurve,canvas,.seg')].filter(e=>{const q=e.getBoundingClientRect();return q.width&&(q.left<r.left-1||q.right>r.right+1)}).length;return {h:r.height|0,over:b.scrollWidth-b.clientWidth,bad,secs:b.querySelectorAll('.sec').length,native:[...document.querySelectorAll('#inspBody input[type=range],#inspBody input[type=color],#brushBar input[type=color]')].filter(e=>getComputedStyle(e).appearance!=='none'&&e.getBoundingClientRect().height>4&&getComputedStyle(e).opacity!=='0').length}}""")
    T(f'{name} {vp[0]}×{vp[1]}: bar, brush list and settings fit',not o and not small and l[0]>120 and l[1] and l[3]>5 and l[4] and s['bad']==0 and s['over']<=1 and s['h']>180 and s['secs']>=8,(o,small,l,s)); T(f'{name}: no errors or missing texts',not er,er[:4])
    q.evaluate("()=>{if(UI.isMobile())document.querySelector('#inspector [data-close-sheet]').click();ED.setTool('brush');Q.use('hardround');PAINT.addLayer()}"); q.wait_for_timeout(1000); stroke(q,wave()); q.evaluate("()=>{ED.setTool('select');IO.exportDialog()}"); q.wait_for_timeout(1300)
    e=q.evaluate("()=>{const b=document.getElementById('exPrev').getBoundingClientRect(),c=document.querySelector('#exPrev canvas').getBoundingClientRect();return [c.width|0,c.height|0,c.left>=b.left-1&&c.right<=b.right+1&&c.top>=b.top-1&&c.bottom<=b.bottom+1]}"); T(f'{name}: export preview stays inside its box',e[2] and e[0]>60 and abs(e[0]-e[1])<3,e)
    q.context.close()
  b.close()
print(f'{ok}/{n}')
