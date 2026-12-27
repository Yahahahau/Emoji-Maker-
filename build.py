#!/usr/bin/env python3
"""One source, several builds.

  python3 build.py            -> dist/index.html        (main: artifact / web, everything included)
  python3 build.py sekai      -> dist-sekai/index.html  (Sekai: no browser storage, smaller asset set, no music)
  python3 build.py all        -> both

Every target is built from the same src/ and data/; a target only chooses the platform layer
(src/platform/<name>.js), which embedded data blocks to include, and which asset categories ship.
Edit src/ once, run `python3 build.py all`, and both versions stay in step."""
import json, glob, os, sys, base64, re, gzip, subprocess
os.chdir(os.path.dirname(os.path.abspath(__file__)))

TARGETS = {
  'main': dict(out='dist', platform='web', music=True, dedup=True, cursors=True, categories=None, pack=True, limit=None),
  # Sekai: single HTML up to 1.5 MB, no localStorage/sessionStorage/IndexedDB, no runtime network
  'sekai': dict(out='dist-sekai', platform='sekai', music=False, dedup=False, cursors=False,
                # which drawings ship per category (id prefix): Noto where it matters most, the lighter Twemoji for the rest
                categories=dict(components='np', faces='na', catsdogs='na', accessories='na', clothing='tw', decor='tw', body='tw',
                                symbols='tw', food='tw', nature='tw', plants='tw', fantasy='tw', people='tw', tech='tw'),
                noto_first='💌💘💝💖💗💓💞💕💟❣💔❤🩷🧡💛💚💙🩵💜🤎🖤🩶🤍💋💯💢💥💫💦💨💬💭💤👑🎩🎓🧢🎀🌸🌺🌹🌼🌻✨⭐🌟🔥🍀🎈🎉🎊🌈',  # emotion marks and things worn on a face: always the Noto drawing
                skip=r'button|arrow|keycap|sign$|input |^no |control|baggage|prohibited|litter|potable|^ATM|room$|^(Aries|Taurus|Gemini|Cancer|Leo|Virgo|Libra|Scorpio|Sagittarius|Capricorn|Aquarius|Pisces|Ophiuchus)$',  # signage, not emoji parts
                minify=True, pack=True, no_network=True,
                pack_text=True,  # interface texts (both languages) travel with the asset data instead of as code
                round_paths=True,  # shorter coordinates (tools/round_paths.mjs), except the drawings listed in data/round_keep.json where it would show
                limit=1_500_000, forbidden=r'\b(localStorage|sessionStorage|indexedDB)\b|\bfetch\(|XMLHttpRequest'),
}

def j(o): return json.dumps(o, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c')

def minify(code):
  terser = os.path.join('node_modules', '.bin', 'terser')
  if not os.path.exists(terser): sys.exit('minify needs terser: run `npm install` first')
  r = subprocess.run([terser, '--compress', 'passes=2', '--mangle', '--ecma', '2020', '--comments', 'false'], input=code.encode(), capture_output=True)
  if r.returncode: sys.exit(r.stderr.decode()[:2000])
  return r.stdout.decode()

def texts():
  # every dictionary file is a plain list of I18N.add(language, {key: text}) calls: collect them in order
  src = '\n'.join(open(f).read() for f in DICTS())
  run = 'const D={},I18N={add(l,o){D[l]=Object.assign(D[l]||{},o)}};' + src + ';process.stdout.write(JSON.stringify(D))'
  r = subprocess.run(['node', '-'], input=run.encode(), capture_output=True)
  if r.returncode: sys.exit(r.stderr.decode()[:2000])
  return json.loads(r.stdout)
DICTS = lambda: sorted(glob.glob('src/js/004_z*.js'))

def shorter(items):
  if not os.path.exists('node_modules/svgo'): sys.exit('round_paths needs svgo: run `npm install` first')
  keep = set(json.load(open('data/round_keep.json')))
  r = subprocess.run(['node', 'tools/round_paths.mjs'], input=json.dumps({x[0]: x[1:3] for x in items if x[0] not in keep}).encode(), capture_output=True)
  if r.returncode: sys.exit(r.stderr.decode()[:2000])
  new = json.loads(r.stdout); return [[x[0], x[1], new.get(x[0], x[2]), *x[3:]] for x in items]

def squeeze(data):
  # zopfli writes ordinary gzip, about 4% smaller (pip install zopfli); plain gzip works too
  try:
    import zopfli.gzip as z; return z.compress(data, numiterations=int(os.environ.get("ZOPFLI", 8)))
  except ImportError: return gzip.compress(data, 9, mtime=0)

def build(name):
  t = TARGETS[name]
  idx = json.load(open('data/index.json'))
  cats = t['categories']
  if cats:
    idx['cats'] = [c for c in idx['cats'] if c[0] in cats]
    first = {ord(c) for c in t.get('noto_first', '')}
    def ships(e):
      src, c = e[0].split('-')[0], e[6].split(',')[0]
      if c not in cats: return False
      if ord(e[2][0]) in first and src in ('na', 'tw'): return src == 'na'
      return src in cats[c].split() and not (c == 'symbols' and re.search(t['skip'], e[3], re.I))
    idx['index'] = [e for e in idx['index'] if ships(e)]  # the first category names the data block an asset lives in
  ids = {e[0] for e in idx['index']}
  blocks = {'asset-index': j(idx)}
  for f in sorted(glob.glob('data/chunk_*.json')):
    k = os.path.basename(f)[6:-5]
    if cats and k not in cats: continue
    items = [x for x in json.load(open(f)) if x[0] in ids]
    blocks['chunk-' + k] = j(shorter(items) if t.get('round_paths') and items else items)
  if t.get('pack_text'): blocks['texts'] = j(texts())
  blocks['icon-set'] = j(json.load(open('data/icons.json')))
  blocks['units'] = j({k: v for k, v in json.load(open('data/units.json')).items() if k in ids})
  if t['dedup'] and os.path.exists('data/dedup.json') and os.environ.get('NODEDUP') != '1': blocks['dedup-data'] = j(json.load(open('data/dedup.json')))
  if t.get('pack'):
    # Asset data (SVG part library) is gzip-compressed to keep the page small; the page decodes it with the browser's
    # built-in DecompressionStream before the app starts. Layout: one JSON line [[name, length], ...], then the blocks one
    # after another. Nothing else is hidden: app code stays readable JS.
    head = json.dumps([[k, len(v.encode('utf-16-le')) // 2] for k, v in blocks.items()], separators=(',', ':'))  # lengths as JavaScript counts them
    payload = base64.b64encode(squeeze((head + '\n' + ''.join(blocks.values())).encode())).decode()
    data = ('<!-- Asset library data and interface texts below are gzip+base64 compressed to keep the file small (decoded in-page with DecompressionStream). '
            'Full readable source: https://github.com/Yahahahau/Emoji-Maker- -->\n'
            '<script type="application/octet-stream" id="asset-pack" data-encoding="gzip+base64">' + payload + '</script>\n')
  else:
    data = ''.join(f'<script type="application/json" id="{k}">{v}</script>\n' for k, v in blocks.items())
  if t['cursors'] and os.path.exists('cursors/cursors.json'):
    data += '<script type="application/json" id="cursor-data">' + j(json.load(open('cursors/cursors.json'))) + '</script>\n'
  if t['music'] and os.path.exists('music/my_heart.mp3'):
    data += '<script type="application/octet-stream" id="music-data" data-mime="audio/mpeg">' + base64.b64encode(open('music/my_heart.mp3', 'rb').read()).decode() + '</script>\n'
  css = '\n'.join(open(f).read() for f in ('src/style.css', 'src/themes.css', 'src/ui.css', 'src/brush.css'))
  vendor = '/*! svgpath v2.6.0 | MIT | github.com/fontello/svgpath */\n' + open('vendor/svgpath.min.js').read() + '\n' + open('vendor/paper-core.min.js').read()
  if t.get('no_network'):
    # Paper.js has one helper that loads SVG/JSON from a URL (never used by this app). Sekai forbids runtime network
    # requests, so that helper is replaced by one that reports an error instead of making a request.
    old = 'ot=function(n){var i=new u.XMLHttpRequest;'
    assert old in vendor, 'paper.js changed: update the no_network patch'
    vendor = vendor.replace(old, 'ot=function(n){n.onError&&n.onError("network requests are disabled in this build");return null;var i;')
  js = vendor + '\n' + open(f"src/platform/{t['platform']}.js").read() + '\n' + '\n'.join("{const D=JSON.parse(window.ASSET_PACK.get('texts'));for(const l in D)I18N.add(l,D[l]);}" if t.get('pack_text') and f == DICTS()[0] else open(f).read() for f in sorted(glob.glob('src/js/*.js')) if not (t.get('pack_text') and f in DICTS()[1:]))
  js = js.replace("const BUILD_TARGET = 'main';", f"const BUILD_TARGET = '{name}';")
  if t['platform'] == 'sekai':
    # the host sizes the frame; --fh / --fw are measured in src/platform/sekai.js
    css = re.sub(r'(\d+(?:\.\d+)?)d?vh\b', lambda m: f'calc(var(--fh,100%)*{float(m[1])/100:g})', css)
    css = re.sub(r'(\d+(?:\.\d+)?)vw\b', lambda m: f'calc(var(--fw,100%)*{float(m[1])/100:g})', css)
    css += '\ninput,textarea,select{font-size:16px!important}'
  if t.get('minify'):
    js = vendor + '\n' + minify(js[len(vendor):])
    css = re.sub(r'/\*.*?\*/', '', css, flags=re.S); css = re.sub(r'\s*\n\s*', '', css)
  html = open('src/index.html').read().replace('/*CSS*/', css).replace('<!--DATA-->', data)
  if t.get('pack'):
    # app code waits for the asset data to be decoded, then runs exactly as in the main build
    loader = ('(async()=>{const el=document.getElementById("asset-pack");const b64=el.textContent.trim();el.remove();let bin;if(Uint8Array.fromBase64)bin=Uint8Array.fromBase64(b64);else{const s=atob(b64);bin=new Uint8Array(s.length);for(let i=0;i<s.length;i++)bin[i]=s.charCodeAt(i)}'
              'const txt=await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream("gzip"))).text();'
              'let at=txt.indexOf("\\n");const head=JSON.parse(txt.slice(0,at++));window.ASSET_PACK=new Map(head.map(([id,n])=>[id,txt.slice(at,at+=n)]));'
              'const app=document.createElement("script");app.textContent=document.getElementById("app-src").textContent;document.body.appendChild(app);})();')
    html = html.replace('<script>/*JS*/</script>', '<script type="text/plain" id="app-src">' + js.replace('</script', '<\\/script') + '</script>\n<script>' + loader + '</script>')
    assert 'id="app-src"' in html, 'index.html must contain <script>/*JS*/</script>'
  else:
    html = html.replace('/*JS*/', js.replace('</script', '<\\/script'))
  os.makedirs(t['out'], exist_ok=True); open(t['out'] + '/index.html', 'w').write(html)
  size = len(html.encode())
  print(f"{name}: {size/1e6:.2f} MB -> {t['out']}/index.html")
  ok = True
  if t.get('limit') and size > t['limit']:
    print(f"  !! over the {t['limit']/1e6:.1f} MB limit by {(size - t['limit'])/1e3:.0f} KB"); ok = False
  if t.get('forbidden'):
    hits = sorted({m.group(0) for m in re.finditer(t['forbidden'], html)})
    if hits: print('  !! uses APIs this platform does not allow:', ', '.join(hits)); ok = False
  return ok

if __name__ == '__main__':
  arg = sys.argv[1] if len(sys.argv) > 1 else 'main'
  names = list(TARGETS) if arg == 'all' else [arg]
  sys.exit(0 if all([build(n) for n in names]) else 1)
