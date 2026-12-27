import json,re,colorsys
D=json.load(open('faces.json')); L=D['leaves']
def rgb(s):
  m=re.findall(r'[\d.]+',s or ''); return tuple(float(x) for x in m[:3]) if s and s.startswith('rgb') else None
def cls(f):
  o=L[f]['out']; r={}
  for l in o:
    w,h=l['x1']-l['x0'],l['y1']-l['y0']; cx,cy=(l['x0']+l['x1'])/2,(l['y0']+l['y1'])/2; c=rgb(l['fill']) or rgb(l['stroke']); g=l['g'].lower()+' '+l['id'].lower()
    k='x'
    hue=colorsys.rgb_to_hsv(*[v/255 for v in c]) if c else (0,0,0)
    dark=c and max(c)<110
    if w>85 and h>70: k='b'
    elif 'brow' in g: k='w'
    elif 'mouth' in g: k='m'
    elif 'eye' in g or 'peeper' in g: k='e'
    elif c and .5<hue[0]<.62 and hue[1]>.25: k='t'
    elif l['fill'].startswith('url') and 20<w<50 and 40<cy<95 and abs(cx-64)>20 and l['t'] in('circle','ellipse'): k='c'
    elif cy>=69: k='m'
    elif 38<=cy<69: k='e'
    elif cy<38 and w>h and w<40: k='w'
    r[l['i']]=k
  # small details follow the smallest darker/larger shape that contains them
  by={l['i']:l for l in o}
  for l in o:
    if r[l['i']] in 'bw': continue
    H=[q for q in o if q is not l and r[q['i']]!='b' and q['x0']<=l['x0']+.6 and q['y0']<=l['y0']+.6 and q['x1']>=l['x1']-.6 and q['y1']>=l['y1']-.6 and (q['x1']-q['x0'])*(q['y1']-q['y0'])>(l['x1']-l['x0'])*(l['y1']-l['y0'])*1.02]
    if H: q=min(H,key=lambda q:(q['x1']-q['x0'])*(q['y1']-q['y0'])); r[l['i']]=r[q['i']]
  return r
OV={}
exec(open('overrides.py').read()) if __import__('os').path.exists('overrides.py') else None
def final(f):
  r=cls(f); s=OV.get(f[7:])
  if s:
    for tok in s.split():
      idx,k=tok.split('='); 
      for p in idx.split(','):
        a,_,b=p.partition('-'); 
        for i in range(int(a),int(b or a)+1): r[i]=k
  return r
