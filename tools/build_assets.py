import json, os, re, hashlib, io
from lxml import etree
from svgelements import SVG, Shape, Group

P='/home/claude/probe'
NS='http://www.w3.org/2000/svg'
en=json.load(open(f'{P}/eb/package/en/data.json'))
th={e['hexcode']:e for e in json.load(open(f'{P}/eb/package/th/data.json'))}
twdir=f'{P}/tw/package'
tw=set(f[:-4] for f in os.listdir(twdir) if f.endswith('.svg'))

# ---------- categories ----------
CATS=[('components','ชิ้นส่วนที่แยกแล้ว','Components'),('faces','หน้าและอารมณ์','Faces & Emotions'),
('catsdogs','แมวและหมา','Cats & Dogs'),('animals','สัตว์','Animals'),('people','ผู้คน','People'),
('body','ส่วนของร่างกาย','Body Parts'),('food','อาหารและเครื่องดื่ม','Food & Drinks'),('nature','ธรรมชาติ','Nature'),
('plants','พืช','Plants'),('objects','สิ่งของ','Objects'),('clothing','เสื้อผ้า','Clothing'),
('accessories','เครื่องประดับ','Accessories'),('vehicles','ยานพาหนะ','Vehicles'),('tech','เทคโนโลยี','Technology'),
('symbols','สัญลักษณ์','Symbols'),('fantasy','แฟนตาซี','Fantasy'),('decor','ของตกแต่ง','Decorations')]
SG={}
for s in range(0,12): SG[s]='faces'
SG[12]='catsdogs'; SG[13]='animals'; SG[14]='symbols'; SG[15]='symbols'
for s in range(16,23): SG[s]='body'
SG[33]='body'; SG[23]='people'; SG[24]='people'; SG[26]='fantasy'
for s in range(34,40): SG[s]='animals'
SG[40]='plants'; SG[41]='plants'
for s in range(42,49): SG[s]='food'
SG[50]='nature'; SG[59]='nature'
for s in (54,55,56): SG[s]='vehicles'
SG[60]='decor'; SG[61]='decor'
for s in (62,63,64,66,67,68,72,73,74,75,76,77,78,79,80,81,82): SG[s]='objects'
SG[65]='clothing'
for s in (69,70,71): SG[s]='tech'
for s in list(range(83,94))+[95,96]: SG[s]='symbols'
CATDOG={'1F431','1F408','1F408-200D-2B1B','1F436','1F415','1F429','1F9AE','1F415-200D-1F9BA','1F43E','1F98A','1F43A'}
FANTASY={'1F409','1F432','1F984','1F47B','1F47D','1F47E','1F916','1F9CC','1FABD','1F47F','1F608','1F479','1F47A','1F480','2620-FE0F','1F921','1F52E','1FA84','1F31F','1F984','1F9DE','1F9DA','1F9DC','1F9DD','1F9DB','1F9D9','1F9DF','1F3F0','1F3EF','1F308','1F98B'}
DECOR={'2728','2B50','1F31F','1F4AB','1F4A5','1F496','1F380','1F38A','1F389','1F388','1F381','2764-FE0F','1F4A2','1F4A6','1F4A8','1F4AC','1F4AD','1F5EF-FE0F','1F338','1F33C','1F308','2604-FE0F','1F525','2744-FE0F','1F4A1','1F3B5','1F3B6','1FAA9','1FA77','1FA75','1FA76','1F49F','1F4AF'}
ACC=re.compile(r'glasses|goggles|crown|ring|gem|bag|purse|pouch|ribbon|helmet|hat|cap|backpack|lipstick|fan|comb|hair pick|umbrella|bow')

def twfile(h):
  h=h.lower()
  if h in tw: return h
  h2=h.replace('-fe0f','')
  if h2 in tw: return h2
  return None

def clean_inner(root):
  # remove style enable-background etc, return inner markup string
  out=[]
  for c in root:
    if not isinstance(c.tag,str): continue
    s=etree.tostring(c).decode()
    s=re.sub(r'\sxmlns(:\w+)?="[^"]*"','',s)
    out.append(s)
  return ''.join(out)

def num(s): return s

assets=[]
meta_seen=set()
for e in en:
  sg=e.get('subgroup'); hx=e['hexcode']
  cats=[]
  if sg in SG: cats.append(SG[sg])
  if hx in CATDOG and 'catsdogs' not in cats: cats.append('catsdogs')
  if hx in FANTASY and 'fantasy' not in cats: cats.append('fantasy')
  if hx in DECOR and 'decor' not in cats: cats.append('decor')
  if sg==65 and ACC.search(e['label']): cats=['accessories']+[c for c in cats if c!='clothing']
  if sg==11 and 'fantasy' not in cats: cats.append('fantasy')
  if not cats: continue
  f=twfile(hx)
  if not f: continue
  root=etree.parse(f'{twdir}/{f}.svg').getroot()
  tt=th.get(hx,{})
  tags=list(dict.fromkeys((e.get('tags') or [])+(tt.get('tags') or [])))
  assets.append(dict(id='tw-'+f,src='twemoji',e=e['emoji'],n=e['label'],nt=tt.get('label',''),tags=tags,cats=cats,
    vb=root.get('viewBox'),s=clean_inner(root),hx=hx,sg=sg))

# ---------- Noto subset ----------
nt=etree.parse(f'{P}/noto/package/sprites/all.svg',etree.XMLParser(huge_tree=True))
noto={}
for s in nt.getroot().iter('{%s}svg'%NS):
  if s.get('id'): noto[s.get('id')]=s
NOTO_SG=set(range(0,16))|{34,35,38}
nn=0
for a in list(assets):
  if a['sg'] in NOTO_SG and a['hx'] in noto:
    r=noto[a['hx']]
    assets.append(dict(a,id='noto-'+a['hx'].lower(),src='noto',vb=r.get('viewBox'),s=clean_inner(r)))
    nn+=1
print('noto',nn)

# ---------- component extraction (Twemoji faces) ----------

from svgelements import Path as SEPath, Move
def islands(d):
  p=SEPath(d)
  subs=[]
  for sp in p.as_subpaths():
    sp=SEPath(sp)
    b=sp.bbox()
    if b is None: continue
    subs.append([sp.d(),b])
  n=len(subs)
  if n<2: return [d]
  par=list(range(n))
  def f(i):
    while par[i]!=i: par[i]=par[par[i]]; i=par[i]
    return i
  e=1e-3
  for i in range(n):
    for j in range(i+1,n):
      a=subs[i][1]; b=subs[j][1]
      if a[0]<=b[2]+e and b[0]<=a[2]+e and a[1]<=b[3]+e and b[1]<=a[3]+e: par[f(i)]=f(j)
  groups={}
  for i in range(n): groups.setdefault(f(i),[]).append(i)
  if len(groups)<2: return [d]
  return [' '.join(subs[i][0] for i in g) for g in sorted(groups.values(),key=lambda g:g[0])]
FACE='#FFCC4D'
def flatten(root):
  """yield (markup, element) of leaf shapes with inherited presentation attrs baked in"""
  res=[]
  def walk(el,inh):
    tag=etree.QName(el).localname
    attrs=dict(inh)
    for k in ('fill','stroke','stroke-width','opacity','fill-opacity','stroke-linecap','stroke-linejoin','fill-rule','clip-rule','stroke-miterlimit'):
      if el.get(k) is not None: attrs[k]=el.get(k)
    if el.get('transform'):
      attrs['__tf']=(inh.get('__tf','')+' '+el.get('transform')).strip()
    if tag=='g':
      for c in el:
        if isinstance(c.tag,str): walk(c,attrs)
      return
    if tag in ('defs','clipPath','mask','linearGradient','radialGradient','use'):
      raise ValueError('complex')
    c=etree.Element(etree.QName(el).localname)
    for k,v in el.attrib.items():
      if k!='transform': c.set(k,v)
    for k,v in attrs.items():
      if k=='__tf': continue
      if c.get(k) is None: c.set(k,v)
    tf=attrs.get('__tf','')
    if el.get('transform') and '__tf' not in inh: tf=el.get('transform')
    if tf: c.set('transform',tf)
    # split compound paths into independent islands (subpaths whose boxes never touch cannot interact)
    if c.tag=='path' and c.get('d') and len(re.findall(r'[Mm]',c.get('d')))>1:
      for d in islands(c.get('d')):
        c2=etree.Element('path')
        for k,v in c.attrib.items(): c2.set(k,v)
        c2.set('d',d)
        res.append(re.sub(r'\sxmlns(:\w+)?="[^"]*"','',etree.tostring(c2).decode()))
      return
    s=re.sub(r'\sxmlns(:\w+)?="[^"]*"','',etree.tostring(c).decode())
    res.append(s)
  for c in root:
    if isinstance(c.tag,str): walk(c,{})
  return res

def bbox(markup):
  doc=SVG.parse(io.StringIO('<svg xmlns="%s" viewBox="0 0 36 36">%s</svg>'%(NS,markup)))
  bb=None
  for el in doc.elements():
    if isinstance(el,Shape):
      b=el.bbox()
      if b: bb=b if bb is None else (min(bb[0],b[0]),min(bb[1],b[1]),max(bb[2],b[2]),max(bb[3],b[3]))
  return bb

parts={}  # hash -> part
stat={'ok':0,'skip':0}
for a in [x for x in assets if x['src']=='twemoji' and x['sg'] is not None and x['sg']<=13]:
  root=etree.fromstring('<svg xmlns="%s" viewBox="%s">%s</svg>'%(NS,a['vb'],a['s']))
  try: leaves=flatten(root)
  except ValueError: stat['skip']+=1; continue
  info=[]
  for m in leaves:
    b=bbox(m)
    if not b: continue
    info.append((m,b))
  base=[i for i,(m,b) in enumerate(info) if ('fill="%s"'%FACE in m or 'fill="#FFCB4C"' in m) and (b[2]-b[0])>24]
  if not base: stat['skip']+=1; continue
  groups={'eyes':[],'mouth':[],'top':[],'extra':[]}
  for i,(m,b) in enumerate(info):
    if i in base: continue
    cx=(b[0]+b[2])/2; cy=(b[1]+b[3])/2; w=b[2]-b[0]
    d=((cx-18)**2+(cy-18)**2)**.5
    if cy<7.5 or (cy<10.5 and (cx<7 or cx>29)): groups['top'].append(i)
    elif d>15.5 or w>23: groups['extra'].append(i)
    elif cy<17.2 or (cy<19.6 and (b[3]-b[1])<12.5 and abs(cx-18)>3.5): groups['eyes'].append(i)
    else: groups['mouth'].append(i)
  # details drawn inside another part (pupils, highlights, teeth) follow their host
  for i,(m,b) in enumerate(info):
    if i in base: continue
    hosts=[j for j,(m2,b2) in enumerate(info) if j!=i and j not in base and b2[0]<=b[0]+.05 and b2[1]<=b[1]+.05 and b2[2]>=b[2]-.05 and b2[3]>=b[3]-.05 and (b2[2]-b2[0])*(b2[3]-b2[1])>(b[2]-b[0])*(b[3]-b[1])]
    if not hosts: continue
    h=min(hosts,key=lambda j:(info[j][1][2]-info[j][1][0])*(info[j][1][3]-info[j][1][1]))
    gk=[k for k,v in groups.items() if h in v]; ck=[k for k,v in groups.items() if i in v]
    if gk and ck and gk[0]!=ck[0]: groups[ck[0]].remove(i); groups[gk[0]].append(i)
  for k in groups: groups[k].sort()
  stat['ok']+=1
  kind_names={'eyes':('ดวงตา','Eyes'),'mouth':('ปาก','Mouth'),'top':('หู / เขา / ของบนหัว','Ears & Horns'),'extra':('ส่วนเสริม','Extras')}
  for k,idx in groups.items():
    if not idx: continue
    mk=''.join(info[i][0] for i in idx)
    h=hashlib.md5(mk.encode()).hexdigest()[:10]
    if h in parts: parts[h]['from'].append(a['e']); continue
    bs=[info[i][1] for i in idx]
    x0=min(b[0] for b in bs);y0=min(b[1] for b in bs);x1=max(b[2] for b in bs);y1=max(b[3] for b in bs)
    pad=.4
    vb='%.2f %.2f %.2f %.2f'%(x0-pad,y0-pad,x1-x0+2*pad,y1-y0+2*pad)
    parts[h]=dict(id='part-'+k+'-'+h,src='twemoji',kind=k,e=a['e'],n=f"{kind_names[k][1]} from {a['n']}",
      nt=f"{kind_names[k][0]}จาก {a['nt'] or a['n']}",tags=[k,kind_names[k][0],kind_names[k][1].lower()]+a['tags'],cats=['components'],
      vb=vb,s=mk,from_=[a['e']],**{'from':[a['e']]})
  # base face itself
  mk=''.join(info[i][0] for i in base)
  h=hashlib.md5(mk.encode()).hexdigest()[:10]
  if h not in parts:
    parts[h]=dict(id='part-base-'+h,src='twemoji',kind='base',e=a['e'],n=f"Face base from {a['n']}",nt=f"ฐานหน้าจาก {a['nt'] or a['n']}",
      tags=['face','base','หน้า','ฐาน'],cats=['components'],vb=a['vb'],s=mk,**{'from':[a['e']]})
print(stat,len(parts))
kinds={}
for p in parts.values(): kinds[p['kind']]=kinds.get(p['kind'],0)+1
print(kinds)
order={'eyes':0,'mouth':1,'top':2,'base':3,'extra':4}
plist=sorted(parts.values(),key=lambda p:order[p['kind']])
for p in plist: p.pop('from_',None)

# ---------- emit ----------
index=[]; chunks={c[0]:[] for c in CATS}
for a in plist+assets:
  prim=a['cats'][0]
  index.append([a['id'],a['src'],a['e'],a['n'],a['nt'],' '.join(a['tags']),','.join(a['cats']),a.get('kind','')])
  chunks[prim].append([a['id'],a['vb'],a['s']])
def mini(s):
  s=re.sub(r'(\d)\.(\d{2})\d+',r'\1.\2',s) if False else s
  return s
out={'cats':CATS,'index':index}
json.dump(out,open('index.json','w'),ensure_ascii=False,separators=(',',':'))
for k,v in chunks.items():
  json.dump(v,open(f'chunk_{k}.json','w'),ensure_ascii=False,separators=(',',':'))
tot=sum(os.path.getsize(f'chunk_{k}.json') for k in chunks)+os.path.getsize('index.json')
print('assets',len(assets),'parts',len(plist),'bytes',tot)
for k in chunks: print(k,len(chunks[k]),os.path.getsize(f'chunk_{k}.json'))
