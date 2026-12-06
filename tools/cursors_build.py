"""Build the cursor manifest from cursors/src/*.svg.
- keeps each supplied SVG (structure, viewBox, proportions) and only downsamples its embedded
  raster to 256px on the long side (cursors are shown at <=32 CSS px, 96 device px at 3x)
- composes node.svg (supplied select arrow + square badge)
- measures each cursor's visible bounds and hotspot by rendering it."""
import re, io, base64, json, glob, os
from PIL import Image
from playwright.sync_api import sync_playwright
SRC='/home/claude/build/cursors/src'; OUT='/home/claude/build/cursors/cursors.json'
ROLES={  # name: (file, hotspot rule, css box size, native fallback, substitute?)
 'select':('select.svg','tip-tl',24,'default',0),
 'draw':('crosshair.svg','tip-bl',26,'crosshair',0),
 'grab':('grab.svg','center',26,'grab',0),
 'grabbing':('grabbing.svg','center',24,'grabbing',0),
 'move':('move.svg','center',26,'move',0),
 'na':('not-allowed.svg','center',22,'not-allowed',0),
 'rotate':('rotate.svg','center',24,'alias',0),
 'resize-ew':('resize-ew.svg','center',28,'ew-resize',0),
 'resize-ns':('resize-ns.svg','center',28,'ns-resize',0),
 'resize-nwse':('resize-nwse.svg','center',26,'nwse-resize',0),
 'resize-nesw':('resize-nesw.svg','center',26,'nesw-resize',0),
 'skew-h':('skew-h.svg','center',26,'ew-resize',0),
 'skew-v':('skew-v.svg','center',26,'ns-resize',0),
 'node':('node.svg','tip-tl',26,'default',1),
 'cross':('sub-cross.svg','center',24,'crosshair',1),
 'pivot':('sub-pivot.svg','center',24,'crosshair',1),
 'warp':('sub-warp.svg','center',26,'move',1),
 'persp':('sub-perspective.svg','center',26,'crosshair',1),
}
def shrink(s):
    def rep(m):
        im=Image.open(io.BytesIO(base64.b64decode(m.group(1)))).convert('RGBA')
        k=256/max(im.size)
        if k<1: im=im.resize((max(1,round(im.width*k)),max(1,round(im.height*k))),Image.LANCZOS)
        b=io.BytesIO(); im.save(b,'PNG',optimize=True); return 'data:image/png;base64,'+base64.b64encode(b.getvalue()).decode()
    return re.sub(r'data:image/png;base64,([A-Za-z0-9+/=]+)',rep,s)
def clean(s):
    s=re.sub(r'<\?xml[^>]*\?>|<!DOCTYPE[^>]*>','',s).strip()
    vb=[float(v) for v in re.search(r'viewBox="([^"]+)"',s).group(1).split()]
    s=re.sub(r'(<svg[^>]*?)\swidth="[^"]*"',r'\1',s,1); s=re.sub(r'(<svg[^>]*?)\sheight="[^"]*"',r'\1',s,1)
    s=s.replace('<svg ',f'<svg width="{vb[2]:g}" height="{vb[3]:g}" ',1)
    s=re.sub(r'\s*xmlns:affinity="[^"]*"','',s)
    return re.sub(r'>\s+<','><',s), vb
files={}
for f in glob.glob(SRC+'/*.svg'): files[os.path.basename(f)]=open(f).read()
# node = supplied select arrow + square node badge in the same palette
sel=files['select.svg']
badge='<defs><linearGradient id="nb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#c891ea"/></linearGradient></defs><rect x="452" y="690" width="230" height="230" rx="34" fill="url(#nb)" stroke="#2e0448" stroke-width="46"/>'
files['node.svg']=sel[:sel.rfind('</svg>')]+badge+'</svg>'
man={}
for name,(fn,rule,size,fb,sub) in ROLES.items():
    s,vb=clean(shrink(files[fn])); man[name]=dict(file=fn,svg=s,vb=vb[2:],rule=rule,size=size,fallback=fb,substitute=bool(sub))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg=b.new_page()
    for name,m in man.items():
        r=pg.evaluate("""async ([svg,w,h,rule])=>{
          const L=480, k=L/Math.max(w,h), W=Math.round(w*k), H=Math.round(h*k);
          const img=new Image(); img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg); await img.decode();
          const c=document.createElement('canvas'); c.width=W; c.height=H; const x=c.getContext('2d'); x.drawImage(img,0,0,W,H);
          const d=x.getImageData(0,0,W,H).data; let x0=W,y0=H,x1=-1,y1=-1,best=null,bv=-1e9;
          for(let y=0;y<H;y++)for(let i=0;i<W;i++){ if(d[(y*W+i)*4+3]<100) continue; if(i<x0)x0=i; if(i>x1)x1=i; if(y<y0)y0=y; if(y>y1)y1=y;
            const v= rule==='tip-tl' ? -(i+y) : rule==='tip-bl' ? (y-i) : 0; if(v>bv){bv=v;best=[i,y];} }
          const hot= rule==='center' ? [(x0+x1+1)/2,(y0+y1+1)/2] : best;
          return {bbox:[x0/k,y0/k,(x1+1)/k,(y1+1)/k], hot:[hot[0]/k,hot[1]/k]}; }""",[m['svg'],*m['vb'],m['rule']])
        m.update(r)
        print(f"{name:12s} {m['file']:20s} vb={m['vb']} bbox={[round(v) for v in r['bbox']]} hot={[round(v) for v in r['hot']]} {len(m['svg'])//1024}KB")
    b.close()
json.dump(man,open(OUT,'w'),separators=(',',':'))
print('total',os.path.getsize(OUT)//1024,'KB')
