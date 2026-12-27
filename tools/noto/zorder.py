import json
from extract import keyed,D,L
from classify import *
exec(open('overrides.py').read())
A=json.load(open('animals.json')); L.update(A['leaves'])
P={p['id']:p for p in json.load(open('parts.json'))}
U=set()
from collections import Counter
order=Counter()
for f,e,lab,sg in D['faces']+[x for x in A['faces'] if x[0][7:] in OV]:
  if f[7:] in SKIP: continue
  g,sp=keyed(f)
  if 'b' not in g or not g['b']: continue
  b0=min(g['b'])
  for k,v in g.items():
    if k!='b' and v and max(v)<b0:
      print(e,f[7:],k,v,'under base',b0); U.add(f[7:]+':'+k)
json.dump(sorted(U),open('under.json','w'))
