#!/usr/bin/env python3
"""Puts the current Noto Emoji set and its hand-reviewed parts into data/.

Input  (WORK, default /tmp/noto): all_opt.json  every emoji, optimised by opt.mjs
                                  eb/package/{en,th}/data.json  emojibase names and tags
       tools/noto/parts.json      the parts, already in the repo
Base   data/ as it was at BASE_COMMIT, so running this twice gives the same result.

Rules: nothing that a saved project may point to is ever removed. Assets that leave the library
(older Noto drawings, Twemoji parts that mix two things) move to the hidden "legacy" category."""
import json, os, re, subprocess, collections
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..'))
WORK = os.environ.get('NOTO_WORK', '/tmp/noto'); BASE_COMMIT = 'cb275dd'
git = lambda f: json.loads(subprocess.check_output(['git', 'show', f'{BASE_COMMIT}:{f}']))
base = git('data/index.json'); files = subprocess.check_output(['git', 'ls-tree', '--name-only', BASE_COMMIT, 'data/']).decode().split()
svg = {i: (vb, s) for f in files if '/chunk_' in f for i, vb, s in git(f)}
aliased = git('data/dedup.json')['aliases']

# ---- categories: the same rules as tools/build_assets.py, plus the groups that were missing ----
src = open('tools/build_assets.py').read()
exec(src[src.index('CATS=['):src.index('def twfile')])
CATS.insert(next(i for i, c in enumerate(CATS) if c[0] == 'vehicles'), ('places', 'สถานที่', 'Places'))
for s in (25, 27, 28, 29, 30, 31): SG[s] = 'people'
for s in (49, 51, 52, 53): SG[s] = 'places'
SG.update({33: 'body', 57: 'objects', 58: 'objects', 94: 'symbols', 97: 'symbols'})

def inner(s):
  s = re.sub(r' xml:space="[^"]*"', '', s); return re.match(r'<svg[^>]*>(.*)</svg>$', s, re.S)[1]

en = json.load(open(f'{WORK}/eb/package/en/data.json')); th = {e['hexcode']: e for e in json.load(open(f'{WORK}/eb/package/th/data.json'))}
art = json.load(open(f'{WORK}/all_opt.json')); byhex = {}
noto = []; missing = []
for e in en:
  sg, hx = e.get('subgroup'), e['hexcode']
  k = next((k for k in (hx.lower().replace('-', '_'), hx.lower().replace('-fe0f', '').replace('-', '_')) if k in art), None)
  if k: byhex[k.replace('_fe0f', '')] = e
  cats = [SG[sg]] if sg in SG else []
  if hx in CATDOG and 'catsdogs' not in cats: cats.append('catsdogs')
  if hx in FANTASY and 'fantasy' not in cats: cats.append('fantasy')
  if hx in DECOR and 'decor' not in cats: cats.append('decor')
  if sg == 65 and ACC.search(e['label']): cats = ['accessories'] + [c for c in cats if c != 'clothing']
  if sg == 11 and 'fantasy' not in cats: cats.append('fantasy')
  if sg == 50: cats.append('places')
  if not cats: continue
  if not k: missing.append(e['emoji'] + hx); continue
  t = th.get(hx, {}); tags = ' '.join(dict.fromkeys((e.get('tags') or []) + (t.get('tags') or [])))
  i = 'na-' + k.replace('_', '-')
  svg[i] = ('0 0 128 128', inner(art[k])); noto.append([i, 'noto', e['emoji'], e['label'], t.get('label', ''), tags, ','.join(cats), ''])

# emoji that Noto draws exactly the same way (family silhouettes, two astronauts) appear once, under the most general name
same = collections.defaultdict(list)
for n in noto: same[svg[n[0]][1]].append(n)
for l in same.values():
  if len(l) < 2: continue
  l.sort(key=lambda n: (not n[0].startswith(('na-1f9d1', 'na-1f46a')), len(n[0]), n[0])); keep = l[0]
  keep[5] = ' '.join(dict.fromkeys((keep[5] + ' ' + ' '.join(f'{n[2]} {n[3]} {n[4]} {n[5]}' for n in l[1:])).split()))
  for n in l[1:]: noto.remove(n); del svg[n[0]]
  print('same drawing:', keep[3], '<-', ', '.join(n[3] for n in l[1:])[:160])

# how each reviewed face comes apart into whole pieces (used by "Separate" in the app)
gone = {n[0] for l in same.values() for n in l[1:]}
units = {'na-' + h.replace('_', '-'): u for h, u in json.load(open('tools/noto/units.json')).items() if 'na-' + h.replace('_', '-') not in gone}

# ---- parts ----
KN = dict(eyes=('ดวงตา', 'Eyes'), brows=('คิ้ว', 'Eyebrows'), mouth=('ปาก', 'Mouth'), cheeks=('แก้ม', 'Cheeks'), tears=('น้ำตาและเหงื่อ', 'Tears'), hands=('มือ', 'Hands'),
          wear=('ของสวมใส่', 'Wearable'), hair=('หู เขา และผม', 'Ears, horns, hair'), extra=('ส่วนเสริม', 'Extra'), base=('ฐานหน้า', 'Face base'))
WORD = {'1f920': ('หมวกคาวบอย', 'Cowboy hat'), '1f60e': ('แว่นกันแดด', 'Sunglasses'), '1f913': ('แว่นตา', 'Glasses'), '1f9d0': ('แว่นข้างเดียว', 'Monocle'), '1f637': ('หน้ากาก', 'Mask'),
        '1f915': ('ผ้าพันหัว', 'Bandage'), '1f973': ('หมวกปาร์ตี้', 'Party hat'), '1f607': ('วงแหวนเทวดา', 'Halo')}
parts = []
for p in json.load(open('tools/noto/parts.json')):
  i = 'np-' + p['id'].replace('_', '-'); k = p['kind']; e = byhex.get(p['hex']) or {}; t = th.get(e.get('hexcode'), {})
  srcs = [byhex[h] for h in p.get('from', [p['hex']]) if h in byhex]
  tags = ' '.join(dict.fromkeys([k, KN[k][0], KN[k][1].lower()] + [x for s in srcs for x in [s['emoji']] + (s.get('tags') or []) + (th.get(s['hexcode'], {}).get('tags') or [])]))
  a, b = WORD.get(p['hex'], KN[k]) if k == 'wear' else KN[k]
  svg[i] = (' '.join(f'{v:g}' for v in p['vb']), p['s'])
  parts.append([i, 'noto', p['e'], f"{b} from {p['label']}", f"{a}จาก {t.get('label', p['label'])}", tags, 'components', k])

# Twemoji parts that are one clean thing each (picked by eye from tools/noto/twsheet), with their proper kind
order = json.load(open('tools/noto/tw_order.json'))
KEEP = {'eyes': dict(eyes=[0, 1, 2, 3, 4, 6, 11, 12, 13, 15, 17, 18, 19, 20, 27, 29, 31, 32, 33, 35, 36, 44, 45, 50, 52, 53, 54, 56, 59, 65]),
        'mouth': dict(mouth=[0, 1, 4, 7, 9, 13, 16, 17, 18, 29, 33, 35, 39, 40, 45, 48, 49, 50, 52, 55, 56, 59, 60, 61, 62, 63]),
        'extra': dict(mouth=[5, 11, 17], wear=[14, 19, 21, 22, 23], tears=[13, 27, 31]), 'top': dict(tears=[0], brows=[4, 11, 12, 13], extra=[8, 9]), 'base': dict(base=[0, 1, 15])}
kind = {order[g][n]: k for g, m in KEEP.items() for k, ns in m.items() for n in ns}
old = []; hidden = 0
for e in base['index']:
  e = list(e); legacy = 'legacy' in e[6].split(',')
  if e[1] == 'noto' and not legacy: e[6] = 'legacy'; hidden += 1
  elif e[0].startswith('part-') and not legacy and e[0] not in aliased:
    if e[0] in kind: e[7] = kind[e[0]]
    else: e[6] = 'legacy'; hidden += 1
  old.append(e)
newpos = {p[0] for p in parts} | {n[0] for n in noto}; assert len(newpos) == len(parts) + len(noto) and not newpos & {e[0] for e in old}
index = parts + noto + old
used = {e[6].split(',')[0] for e in index}; cats = [list(c) for c in CATS if c[0] in used]
chunks = collections.defaultdict(list)
for e in index: vb, s = svg[e[0]]; chunks[e[6].split(',')[0]].append([e[0], vb, s])
for f in os.listdir('data'):
  if f.startswith('chunk_'): os.remove('data/' + f)
# attributes a drawing program left behind (i:extraneous) have no declared prefix and make exported files unreadable
dump = lambda o, f: open(f, 'w').write(re.sub(r' i:[\w-]+=\\"[^"\\]*\\"', '', json.dumps(o, ensure_ascii=False, separators=(',', ':'))))
for c, l in chunks.items(): dump(l, f'data/chunk_{c}.json')
dump(dict(cats=cats, index=index), 'data/index.json'); dump(units, 'data/units.json')
assert set(units) <= newpos
print('noto', len(noto), 'parts', len(parts), 'old', len(old), 'moved to legacy', hidden, 'no drawing for', len(missing), ' '.join(missing[:30]))
print({c: (len(l), sum(len(x[2]) for x in l) // 1000) for c, l in chunks.items()})
