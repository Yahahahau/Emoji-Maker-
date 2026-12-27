"""Shared helpers: open a build with the real fonts served locally (offline sandbox)."""
import os, re, glob
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'..'))
F='/tmp/fonts/node_modules/@fontsource'
def fonts(pg):
  def css(r):
    out=''
    for d in ('anuphan','mitr','chakra-petch'):
      for w in (400,500,600,700):
        f=f'{F}/{d}/{w}.css'
        if os.path.exists(f): out+=re.sub(r'url\(\./files/',f'url(https://fonts.gstatic.com/{d}/',open(f).read())
    r.fulfill(body=out,content_type='text/css',headers={'access-control-allow-origin':'*'})
  def file(r):
    d,n=r.request.url.split('/')[-2:]; f=f'{F}/{d}/files/{n}'
    r.fulfill(path=f,headers={'access-control-allow-origin':'*'}) if os.path.exists(f) else r.abort()
  pg.route('**/fonts.googleapis.com/**',css); pg.route('**/fonts.gstatic.com/**',file)
def launch(p): return p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--allow-file-access-from-files'])
def page(b,vp,dist='dist',touch=False,errs=None,scale=1,lang='th',theme=None):
  c=b.new_context(viewport=vp,has_touch=touch,is_mobile=touch,device_scale_factor=scale); pg=c.new_page(); fonts(pg)
  if errs is not None: pg.on('pageerror',lambda e: errs.append(str(e))); pg.on('console',lambda m: errs.append(m.text) if m.type=='error' or 'i18n missing' in m.text else None)
  if dist=='dist': c.add_init_script(f"try{{localStorage.getItem('em.lang')||localStorage.setItem('em.lang','\"{lang}\"');{f'''localStorage.setItem('em.theme','\"{theme}\"')''' if theme else ''}}}catch(e){{}}")
  pg.goto('file://'+os.path.join(ROOT,dist,'index.html')); pg.wait_for_function('window.APP_READY'); pg.evaluate('window.APP_READY'); return pg
