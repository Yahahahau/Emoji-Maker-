# Reviewed by eye, layer by layer (numbers = drawing order inside the official file).
# b base  e eyes  w brows  m mouth+nose of cats  c cheeks  t tears/sweat/drool  h hands  k worn (hat, glasses, mask)  r hair/horns  x other things
# x1/x2, k1/k2 = separate parts of the same kind;  2=@wwm splits one compound path, top to bottom
OV={
'1f605':'2,3=t','1f923':'5=b 6,7=t1 8,9=t2 10,11=e 1-4=m','1f643':'2-5=e 6=m','1fae0':'0-5=b 6-9=e 10=m','1faeb':'0-25=b 26-29=e 30=m',
'1f607':'0-2,8=k','1f970':'5-8=x1 9-12=x2 13-16=x3','1f929':'2-7=e','1f618':'6-9=x','1f972':'7,8=t','1f917':'0-2=b 6,7=h1 8,9=h2','1f92d':'8,9=h','1fae2':'3,4=h','1fae3':'2,4-6=e 7=m 8,12=h1 9,10,11,13=h2',
'1f92b':'3,6-8=h 0-2,4=b 5=m 9-12=e','1f914':'10-13=h','1fae1':'3,8-11=h','1f928':'8,3=w','1f611':'2,3=e','1fae5':'0-14=b 15=m 16-19=e','1f636_200d_1f32b':'0,7-17=x 3-6=e 1,2=b',
'1f60f':'7,8=w','1f612':'7,8=w','1f62e_200d_1f4a8':'2=@wweem 3,4=x','1f925':'9-12=x','1fae8':'1-4=x 5=b 6-13=e 14=m','1f642_200d_2194':'3,4=x 5=m','1f642_200d_2195':'3=e 4=m 5-8=x',
'1f924':'5,6=t','1f634':'4-6=x','1fae9':'2=@wm 3-6=e 7=w','1f637':'2-15=k','1f912':'2,3=c 4,5,7-15=x 6=m 16,17=w 18-21=e','1f915':'7-12=k','1f922':'2,3=c 7,8=w 4-6=m','1f92e':'4-10,13-20=m',
'1f927':'1,4,5=x 2=b 3=m','1f975':'3,4=t','1f976':'0-9=x 14-17=e 18-35=m','1f974':'1,2=c 3=b 4,5,8,9=e 6,7=w 10-12=m',
'1f92f':'0,13-19=b 1-12,20-25,33-36=x 26=m 27-32=e','1f920':'0,1,12,13=k','1f973':'1,2=c 3=b 4-12=x1 13-15=x2 16-21=k 22=m 23,24=e','1f978':'2-7,11-15=k1 9,10=w 8=k2 16-18=x','1f60e':'3-5=k','1f913':'10,11=k',
'1f9d0':'2=@wwee 3,4=e 5-10=k','2639':'2=@em','1f979':'6,11=e','1f630':'3,4=t 6,7=w','1f625':'2,3=t','1f622':'3,4=w 9,10=t','1f62d':'4,5=t1 6,7=t2','1f602':'4,5=t1 6,7=t2',
'1f631':'3,4=b 5-8=h1 9-12=h2 13-16=e','1f613':'3,4=t 5,6=e','1f971':'5,6=h','1f624':'7,8=x1 9,10=x2','1f608':'0,1=r','1f47f':'0,1=r','1f480':'0=b 1,2=e 3-6=m',
'1f921':'5-12=e 13-15=x 17-20=r 16,21=w','1f479':'0-7,25-29=b 8-13=e 14-24=m 30-33=r','1f47a':'0,2,14=b 3,5-7=e 4,8-10=k 1,12,13=m 11,19,20=x 15-18=w','1f47b':'0-5=b','1f916':'0-3,10=b 4-9=m 11-14=e',
'1f63a':'0-4,18,19=b 7-12=x 13-17=m','1f638':'0-4,13,14=b 5-10=x 15-20=m','1f639':'0-4,19,20=b 5-8=x 9,10=e 11,12,21-23=m 13-15=t1 16-18=t2','1f63b':'0-6=b 7-12=x','1f63c':'0-4,8,17,18=b 5-7=m 9-14=x',
'1f63d':'0-4,17,18=b 5-10=x 13,14=m','1f640':'0-6=b 7,12,13=m 8-11=e 14-19=x 20,21=h1 22,23=h2','1f63f':'0-2,16-19=b 3,12=m 4-9=x 13-15=t','1f63e':'0-2,13-18=b 3,12=m 4-9=x',
'1f648':'0,1,3,4,6,7=b 2,5=m 8-13=h','1f649':'0,1=b 2,3=e 4,5=m 6-9=h','1f64a':'0,1,4-8=b 2,3=e 9,10=h'}
SKIP={'2620','1f47e'}
OV.update({
'1f436':'0,1=b 2,3=e 4-7=m 8-11=r','1f431':'0,3,4=b 1,2,5,6=r 7,16=m 8-13=x 14,15=e','1f42d':'0=b 1-6=x 7,8=e 9,10=m 11-14=r','1f439':'0,7=b 1-4=r 5,6=e 8,9=m 10-13=x','1f430':'0-3=b 4,5=e 6-8=m 9-14=x',
'1f98a':'0-6,9-12=b 7,8=m 13-16=e','1f43b':'0-2=b 3,5,7=m 4,6=e','1f43c':'0,9=b 1-6=e 7,8=m','1f428':'0=b 1-4=r 5-8=e 9-13=m','1f42f':'0-5,11-18=b 6-8=m 9,10=e','1f981':'0=r 1-5=b 6,7=e 8-10=m',
'1f42e':'0,1=r 2-6,9,10=b 7,8=e','1f437':'0-4=b 5,6,9,10=m 7,8=e','1f438':'0=b 1,2=e 3-7=m','1f435':'0,1,6-13=b 2,3=e 4,5=m','1f43a':'0-3=b 4,5=e 6,7=m'})
# near copies, halves and pieces cut by something in front of them (seen on the review sheets)
DROP=set('base-1f973 base-1f639 base-1f63c base-1f638 base-1f63b base-1f649 hair-1f439 cheeks-1f922 base-1f435 base-1f920 base-1fae2 eyes-1fae3 eyes-1f925 eyes-1f92b eyes-1f636_200d_1f32b eyes-1f975 eyes-1f913 eyes-1f62f eyes-1f9d0 eyes-1f920 eyes-1f92e brows-1f618 mouth-1faeb mouth-1f970 mouth-1f642_200d_2194 mouth-1f642_200d_2195 mouth-1f920 mouth-1f928 mouth-1faea mouth-1f633 mouth-1f971 mouth-1f635 mouth-1f627 mouth-1f628 mouth-1f624 mouth-1f621 mouth-1f620 mouth-1f912 mouth-1f973 mouth-1fae0 mouth-1f92b mouth-1f60a mouth-1f924 hands-1fae3-1 hands-1fae3-2 tears-1f972 tears-1f975 tears-1f639-1 tears-1f639-2 cheeks-1f912 cheeks-1f973 base-1f92d base-1f923 base-1fae8 base-1f636_200d_1f32b base-1f642_200d_2194 base-1f642_200d_2195 base-1f92b base-1f630 wear-1f47a extra-1f970-2 extra-1f642_200d_2194 extra-1f642_200d_2195 extra-1f638 extra-1f639 extra-1f640 extra-1f63e extra-1f63b eyes-1f436 eyes-1f42d eyes-1f439 eyes-1f431 mouth-1f63d'.split())

# ---- things that belong together (shading, highlights, teeth and tongue already sit inside their part) ----
# whole heads: ears, mane, horns and whiskers are drawn with the head
WHOLE=set('1f63a 1f638 1f639 1f63b 1f63c 1f63d 1f640 1f63f 1f63e 1f431 1f42d 1f439 1f430 1f436 1f428 1f981 1f42e 1f479 1f976 1f92f'.split())
# pairs: left and right tear, both hands, both puffs of steam … / the full disguise (glasses, brows, nose, moustache)
PAIR={'1f923':'t','1f602':'t','1f62d':'t','1f639':'t','1f917':'h','1f631':'h','1f640':'h','1fae3':'h','1f624':'x','1f970':'x'}
SETS={'1f978':{'k*':['k1','k2','x','w']}}
def together(hexa,g):
  """joins key groups; returns ({new key:[old keys]}, keys that stop existing on their own)"""
  out={}; gone=set()
  if hexa in WHOLE:
    ks=[k for k in g if k[0] in 'brx']
    if len(ks)>1: out['b*']=ks; gone|=set(ks)
  k=PAIR.get(hexa)
  if k:
    ks=sorted(x for x in g if x[0]==k and x[1:].isdigit())
    if len(ks)>1: out[k+'*']=ks; gone|=set(ks)
  for n,ks in SETS.get(hexa,{}).items(): out[n]=ks; gone|=set(ks)
  return out,gone
# single pieces that are still worth having as add-ons for other faces
ALSO={'1f436':'r','1f431':'r','1f42d':'r x','1f439':'r','1f428':'r','1f981':'r','1f42e':'r','1f479':'r','1f63a':'x','1f92f':'x','1f978':'k1 k2','1f970':'x1'}
