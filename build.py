#!/usr/bin/env python3
"""Build the single-file app: python3 build.py  ->  dist/index.html
Embeds asset data, cursors and music as <script> data blocks and inlines CSS + JS (vendor libs first, then src/js/*.js in sorted order).
Set NODEDUP=1 to skip the duplicate-detection data."""
import json, glob, os, base64
os.chdir(os.path.dirname(os.path.abspath(__file__)))
def j(o): return json.dumps(o, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c')
data = '<script type="application/json" id="asset-index">' + j(json.load(open('data/index.json'))) + '</script>\n'
for f in sorted(glob.glob('data/chunk_*.json')):
  k = os.path.basename(f)[6:-5]
  data += f'<script type="application/json" id="chunk-{k}">' + j(json.load(open(f))) + '</script>\n'
if os.path.exists('data/dedup.json') and os.environ.get('NODEDUP') != '1':
  data += '<script type="application/json" id="dedup-data">' + j(json.load(open('data/dedup.json'))) + '</script>\n'
if os.path.exists('cursors/cursors.json'):
  data += '<script type="application/json" id="cursor-data">' + j(json.load(open('cursors/cursors.json'))) + '</script>\n'
if os.path.exists('music/no_signal.mp3'):  # remove the file to build without background music
  data += '<script type="application/octet-stream" id="music-data" data-mime="audio/mpeg">' + base64.b64encode(open('music/no_signal.mp3', 'rb').read()).decode() + '</script>\n'
css = open('src/style.css').read()
vendor = '/*! svgpath v2.6.0 | MIT | github.com/fontello/svgpath */\n' + open('vendor/svgpath.min.js').read() + '\n' + open('vendor/paper-core.min.js').read()
js = vendor + '\n' + '\n'.join(open(f).read() for f in sorted(glob.glob('src/js/*.js')))
html = open('src/index.html').read().replace('/*CSS*/', css).replace('<!--DATA-->', data).replace('/*JS*/', js.replace('</script', '<\\/script'))
os.makedirs('dist', exist_ok=True); open('dist/index.html', 'w').write(html)
print(round(len(html.encode()) / 1e6, 2), 'MB -> dist/index.html')
