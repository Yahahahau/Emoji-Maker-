#!/usr/bin/env python3
"""One source, several builds.

  python3 build.py            -> dist/index.html        (main: artifact / web, everything included)
  python3 build.py sekai      -> dist-sekai/index.html  (Sekai: no browser storage, smaller asset set, no music)
  python3 build.py all        -> both

Every target is built from the same src/ and data/; a target only chooses the platform layer
(src/platform/<name>.js), which embedded data blocks to include, and which asset categories ship.
Edit src/ once, run `python3 build.py all`, and both versions stay in step."""
import json, glob, os, sys, base64, re
os.chdir(os.path.dirname(os.path.abspath(__file__)))

TARGETS = {
  'main': dict(out='dist', platform='web', music=True, dedup=True, cursors=True, categories=None, limit=None),
  # Sekai: single HTML up to 1.5 MB, no localStorage/sessionStorage/IndexedDB, no runtime network
  'sekai': dict(out='dist-sekai', platform='sekai', music=False, dedup=False, cursors=False,
                categories=['components', 'faces', 'catsdogs', 'people', 'body', 'accessories', 'clothing',
                            'symbols', 'food', 'nature', 'plants', 'fantasy', 'decor', 'tech'],
                limit=1_500_000, forbidden=r'\b(localStorage|sessionStorage|indexedDB)\b|\bfetch\(|XMLHttpRequest'),
}

def j(o): return json.dumps(o, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c')

def build(name):
  t = TARGETS[name]
  idx = json.load(open('data/index.json'))
  cats = t['categories']
  if cats:
    idx['cats'] = [c for c in idx['cats'] if c[0] in cats]
    idx['index'] = [e for e in idx['index'] if e[6] in cats]
  data = '<script type="application/json" id="asset-index">' + j(idx) + '</script>\n'
  for f in sorted(glob.glob('data/chunk_*.json')):
    k = os.path.basename(f)[6:-5]
    if cats and k not in cats: continue
    data += f'<script type="application/json" id="chunk-{k}">' + j(json.load(open(f))) + '</script>\n'
  if t['dedup'] and os.path.exists('data/dedup.json') and os.environ.get('NODEDUP') != '1':
    data += '<script type="application/json" id="dedup-data">' + j(json.load(open('data/dedup.json'))) + '</script>\n'
  if t['cursors'] and os.path.exists('cursors/cursors.json'):
    data += '<script type="application/json" id="cursor-data">' + j(json.load(open('cursors/cursors.json'))) + '</script>\n'
  if t['music'] and os.path.exists('music/my_heart.mp3'):
    data += '<script type="application/octet-stream" id="music-data" data-mime="audio/mpeg">' + base64.b64encode(open('music/my_heart.mp3', 'rb').read()).decode() + '</script>\n'
  css = open('src/style.css').read()
  vendor = '/*! svgpath v2.6.0 | MIT | github.com/fontello/svgpath */\n' + open('vendor/svgpath.min.js').read() + '\n' + open('vendor/paper-core.min.js').read()
  js = vendor + '\n' + open(f"src/platform/{t['platform']}.js").read() + '\n' + '\n'.join(open(f).read() for f in sorted(glob.glob('src/js/*.js')))
  js = js.replace("const BUILD_TARGET = 'main';", f"const BUILD_TARGET = '{name}';")
  html = open('src/index.html').read().replace('/*CSS*/', css).replace('<!--DATA-->', data).replace('/*JS*/', js.replace('</script', '<\\/script'))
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
