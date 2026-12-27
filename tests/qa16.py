"""2.3: whole pieces, natural placement, presets."""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from lib import *
from playwright.sync_api import sync_playwright
R=[]
def ok(n,c,x=''): R.append(bool(c)); print('ok  ' if c else 'FAIL',n,'' if c else x)
with sync_playwright() as p:
  b=launch(p)
  for dist in ('dist','dist-sekai'):
    errs=[]; pg=page(b,{'width':1194,'height':834},dist=dist,errs=errs); T=lambda n:f'{dist}: {n}'
    pg.evaluate("window.near=(a,b,t=.6)=>Math.abs(a-b)<t")
    ok(T('every preset piece ships'),pg.evaluate("STARTER.TPL.every(([n,l])=>l.every(q=>AS.meta(q[0])&&AS.meta(q[0]).id===q[0]&&AS.get(q[0])))"),pg.evaluate("STARTER.TPL.flatMap(([n,l])=>l.filter(q=>!AS.meta(q[0])||AS.meta(q[0]).id!==q[0]).map(q=>q[0]))"))
    ok(T('dice parts ship'),pg.evaluate("STARTER.EYES.every(h=>AS.get('np-eyes-'+h))&&STARTER.MOUTH.every(h=>AS.get('np-mouth-'+h))&&STARTER.BROWS.every(h=>AS.get('np-brows-'+h))&&STARTER.HEADS.every(h=>AS.get('np-base-'+h)&&AS.get('np-mouth-'+h))"))
    r=pg.evaluate("""()=>{const bad=[];const chk=(l,n)=>{const o=STARTER.build(l);if(o.length!==l.length)bad.push(n+' lost a piece '+l.map(q=>q[0]));const q=o.flatMap(i=>TF.visualPoints(i));if(q.some(([x,y])=>x<0||y<0||x>512||y>512))bad.push(n+' leaves the artboard');
      const f=k=>o.find(i=>FACE.kindOf(i)===k),e=f('eyes'),m=f('mouth');if(e&&m&&e.ref.includes('-1f')&&e.y+e.h/2>m.y-m.h/2+4&&!/base-1f4[2-9]|base-1f98|base-1f63/.test(o.map(i=>i.ref).join()))bad.push(n+' eyes on mouth '+e.ref+' '+m.ref)};
      STARTER.TPL.forEach(([n,l])=>chk(l,n));for(let i=0;i<400;i++)chk(STARTER.rollParts(),'dice');return [...new Set(bad)]}""")
    ok(T('12 presets and 400 random faces: complete, inside the artboard, eyes clear of the mouth'),not r,r[:6])
    # pieces
    r=pg.evaluate("""async()=>{const out={n:0,bad:[],max:0,kinds:{}};for(const m of AS.allMetas()){if(!UNITS.has(m.id))continue;const q=await UNITS.separate(DOC.make({ref:m.id,x:256,y:256,w:300,h:300}));out.n++;if(!q.ok){out.bad.push(m.id);continue}out.max=Math.max(out.max,q.total);const k=q.group.children.map(c=>c.unit);if(!k.includes('base')||new Set(k).size<k.length-1)out.bad.push(m.id+' '+k)}return out}""")
    ok(T(f"{r['n']} reviewed emoji separate into whole pieces, {r['max']} at most"),r['n']>100 and not r['bad'] and r['max']<=7,r)
    pg.evaluate("DOC.setItems([]);DOC.addAsset(AS.meta('na-1f600').id,200,240,300)"); pg.evaluate("UNITS.separateSelected()"); pg.wait_for_timeout(300)
    ok(T('separate gives head, eyes, mouth'),pg.evaluate("DOC.items[0].children.map(c=>c.unit).join()")=='base,eyes,mouth')
    ok(T('shading stays in the head'),pg.evaluate("R.partsOf(DOC.items[0].children[0].s).length")==2)
    ok(T('restore still works'),pg.evaluate("(()=>{EXT.restore(DOC.items[0]);return DOC.items.length===1&&DOC.items[0].kind==='asset'&&near(DOC.items[0].x,200)&&near(DOC.items[0].w,300)})()"))
    pg.evaluate("EXT.extractSelected()"); pg.wait_for_timeout(500)
    ok(T('the detailed split is still there'),pg.evaluate("(()=>{let n=0;DOC.walk(i=>{if(i.kind!=='group')n++});return n})()")>=8)
    pg.evaluate("DOC.setItems([]);DOC.addAsset(AS.allMetas().find(m=>/^(na|tw)-1f354/.test(m.id)).id,256,256,300)"); pg.evaluate("UNITS.separateSelected()"); pg.wait_for_timeout(300)
    ok(T('a single thing is not broken up'),pg.evaluate("DOC.items.length===1&&DOC.items[0].kind==='asset'"))
    ok(T('…and the toast offers the detailed split'),pg.locator('#toast button').count()==1)
    # placement from the library
    tap=lambda i: (pg.evaluate(f"document.querySelector('.tile[data-id=\"{i}\"]').scrollIntoView({{block:'center'}})"),pg.wait_for_timeout(60),pg.locator(f'.tile[data-id="{i}"]').click(),pg.wait_for_timeout(120))
    pg.evaluate("DOC.setItems([]);document.querySelector('[data-cat=components]').click()")
    for i in ('np-mouth-1f600','np-eyes-1f600','np-base-1f600'): tap(i)
    ok(T('a head added last goes underneath'),pg.evaluate("DOC.items.map(i=>i.ref).join()")=='np-base-1f600,np-mouth-1f600,np-eyes-1f600',pg.evaluate("DOC.items.map(i=>i.ref).join()"))
    d=pg.evaluate("""async()=>{const F=FACE.home(),whole=DOC.make({ref:'na-1f600'});TF.setFromUnit(whole,TF.mul(F,TF.mul(TF.T(64,64),TF.S(128,128))));const a=DOC.items.map(i=>R.full(i,'a')).join(''),z=R.full(whole,'b'),s=q=>`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 512 512" width="96" height="96">${q}</svg>`;return EXT.pixelDiff(s(a),s(z))}""")
    ok(T('tapping head, eyes and mouth rebuilds the original emoji'),d<.004,d)
    tap('np-eyes-1f60d'); ok(T('new eyes take the place of the old ones'),pg.evaluate("DOC.items.map(i=>i.ref).join()")=='np-base-1f600,np-mouth-1f600,np-eyes-1f60d')
    pg.click('#toast button'); pg.wait_for_timeout(120); ok(T('keep both'),pg.evaluate("DOC.items.filter(i=>i.ref.includes('eyes')).length")==2)
    pg.evaluate("DOC.undo()"); pg.wait_for_timeout(60)
    pg.evaluate("STARTER.useTpl('star')"); tap('np-eyes-1f97a')
    ok(T('big eyes move clear of a big mouth'),pg.evaluate("(()=>{const e=DOC.items.find(i=>i.ref==='np-eyes-1f97a'),m=DOC.items.find(i=>i.ref.includes('mouth'));return e.y+e.h/2<=m.y-m.h/2+1})()"))
    tap('np-eyes-1f600'); ok(T('…and are still swapped the next time'),pg.evaluate("DOC.items.filter(i=>i.ref.includes('eyes')).length")==1)
    r=pg.evaluate("""()=>{DOC.setItems([]);const h=DOC.addAsset('np-base-1f600',180,300,150);h.rot=90;h.fx=-1;DOC.commit();const q=FACE.place('np-eyes-1f600').it;return [q.x-h.x,q.y-h.y,q.rot,q.w/h.w]}""")
    ok(T('parts follow a turned, mirrored, small head'),r[0]>5 and abs(r[1])<3 and abs(abs(r[2])-90)<.5 and .4<r[3]<.6,r)
    r=pg.evaluate("""()=>{DOC.setItems([]);DOC.addAsset('np-base-1f600',180,300,150);DOC.group();const g=DOC.items[0];const q=FACE.place('np-mouth-1f600').it;return [DOC.items.length,g.children.length,DOC.parentOf(q.id)===g]}""")
    ok(T('parts join the group their head is in'),r==[1,2,True],r)
    r=pg.evaluate("""()=>{DOC.setItems([]);DOC.addAsset('np-base-1f600',256,280,300);const c=AS.allMetas().find(m=>m.e==='👑'&&/^(na|tw)/.test(m.id)).id;const q=FACE.place(c).it;return [q.x,q.y,DOC.items[0].y]}""")
    ok(T('a crown lands on top of the head'),abs(r[0]-256)<4 and r[1]<r[2]-110,r)
    r=pg.evaluate("""()=>{DOC.setItems([]);const n=FACE.place(AS.allMetas().find(m=>m.e==='👑'&&/^(na|tw)/.test(m.id)).id);return n}"""); ok(T('without a head it is an ordinary emoji'),r is None)
    # face colour
    pg.evaluate("DOC.setItems([]);const h=DOC.addAsset(AS.meta('na-1f600').id,256,256,300);DOC.select([h.id]);UI.showInspector&&UI.showInspector('props')"); pg.wait_for_timeout(200)
    pg.evaluate("document.querySelector('[data-skin=\"7\"]').click()"); pg.wait_for_timeout(80)
    ok(T('one tap recolours the face, shading included'),pg.evaluate("(()=>{const c=DOC.items[0].colors;return Object.keys(c).length===4&&c['#f7c02b']==='#86cbff'&&new Set(Object.values(c)).size===4})()"))
    pg.evaluate("document.querySelector('[data-skin=\"0\"]').click()"); pg.wait_for_timeout(80); ok(T('back to yellow'),pg.evaluate("Object.keys(DOC.items[0].colors).length")==0)
    # kinds
    pg.click('[data-kind=brows]'); pg.wait_for_timeout(120)
    ok(T('kind filter'),pg.evaluate("[...document.querySelectorAll('#libBody .tile')].every(t=>AS.meta(t.dataset.id).kind==='brows')&&document.querySelectorAll('#libBody .tile').length>20"))
    # projects made with earlier versions
    old=['tw-1f600','part-mouth-c09391d933','part-eyes-b27191e4f2','noto-1f600','noto-1f636-200d-1f32b-fe0f'] if dist=='dist' else ['tw-1f600','noto-1f600','noto-2764-fe0f']
    ok(T('drawings used by older projects still open'),pg.evaluate("l=>l.every(i=>AS.get(i)&&AS.get(i).s.length>20)",old),pg.evaluate("l=>l.filter(i=>!AS.get(i))",old))
    ok(T('no errors'),not errs,errs[:3])
  pg=page(b,{'width':1194,'height':834}); r=pg.evaluate("async()=>{const r=await DEDUP.scan();return r.report}"); ok('duplicate scan stays quiet about look-alikes',r['review']<30 and r['removed']>=0,r)
  b.close()
print(sum(R),'/',len(R)); sys.exit(0 if all(R) else 1)
