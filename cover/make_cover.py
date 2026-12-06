#!/usr/bin/env python3
"""Builds cover/cover.html from the app's own assets (logo, colour tokens, icons, emoji parts) and renders cover.png (1080x1440, 3:4)."""
import json, glob, os, re, subprocess
os.chdir(os.path.dirname(os.path.abspath(__file__)) + '/..')
A = {}
for f in glob.glob('data/chunk_*.json'):
    for e in json.load(open(f)): A[e[0]] = e
def body(i): return A[i][2]
def emo(i, size, extra=''):
    return f'<svg viewBox="{A[i][1]}" width="{size}" height="{size}" {extra}>{body(i)}</svg>'
icons = json.loads(subprocess.check_output(['node', '-e', "eval(require('fs').readFileSync('src/js/005_icons.js','utf8')+';process.stdout.write(JSON.stringify(ICON_SET))')"]))
def ic(n, s=40, sw=1.9): return f'<svg viewBox="0 0 24 24" width="{s}" height="{s}" fill="none" stroke="currentColor" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round">{icons[n]}</svg>'
logo = re.search(r'<div class="logo"[^>]*>(<svg.*?</svg>)</div>', open('src/index.html').read()).group(1)
logo = re.sub(r'width="22" height="22"', 'width="100%" height="100%"', logo)
# the emoji being built on the artboard: base + eyes + mouth from three different faces, crown on top
import base64
cur = 'data:image/svg+xml;base64,' + base64.b64encode(open('cursors/src/select.svg','rb').read()).decode()
hero = ''.join(body(i) for i in ['part-base-5c7494af7e', 'part-eyes-3e9147db18', 'part-mouth-ca778a57ee'])
tiles = ['tw-1f60e', 'tw-1f431', 'tw-1f984', 'tw-1f525', 'tw-2764', 'tw-1f355', 'tw-1f47e', 'tw-1f308', 'tw-1f973']
float_ = [('tw-2728', 70, 860, 120, -12), ('tw-1f31f', 960, 590, 86, 14), ('tw-2764', 60, 520, 74, -18), ('tw-1f3a7', 940, 930, 96, 10)]
tool = [('cursor', True), ('pen', False), ('shapes', False), ('hand', False)]
html = f'''<!DOCTYPE html><html><head><meta charset="utf-8"><style>
:root{{--bg:#f2f0f7;--surface:#fff;--line:#e6e2ef;--ink:#1e1a2c;--ink2:#5f5975;--accent:#6b4bff;--accent2:#8a6dff;--accentSoft:#eeeaff;--accentInk:#4b2fe0;--pink:#ff5fa2;--sun:#ffc53d;
--sh2:0 4px 16px rgba(40,24,90,.08),0 1px 3px rgba(40,24,90,.06);--sh3:0 18px 48px rgba(40,24,90,.18),0 4px 12px rgba(40,24,90,.08)}}
*{{box-sizing:border-box}}html,body{{margin:0}}
body{{width:1080px;height:1440px;overflow:hidden;position:relative;font-family:"Inter",system-ui,sans-serif;color:var(--ink);
background:radial-gradient(700px 520px at 12% 4%,#ffe7a8 0,transparent 70%),radial-gradient(720px 600px at 100% 30%,#ffd0e6 0,transparent 70%),radial-gradient(900px 700px at 40% 108%,#d9cfff 0,transparent 70%),var(--bg)}}
.grid{{position:absolute;inset:0;background-image:linear-gradient(rgba(107,75,255,.07) 1.5px,transparent 1.5px),linear-gradient(90deg,rgba(107,75,255,.07) 1.5px,transparent 1.5px);background-size:48px 48px;mask-image:radial-gradient(closest-side at 50% 52%,#000 40%,transparent 100%)}}
.head{{position:absolute;top:84px;left:0;right:0;display:flex;flex-direction:column;align-items:center;gap:26px}}
.brand{{display:flex;align-items:center;gap:26px}}
.logo{{width:128px;height:128px;border-radius:40px;background:linear-gradient(140deg,#ffcf4a,#ff7aa8 60%,#9b7bff);display:grid;place-items:center;box-shadow:0 14px 34px rgba(255,95,162,.38);padding:16px}}
h1{{margin:0;font-family:"Inter Display","Inter";font-weight:900;font-size:104px;line-height:.92;letter-spacing:-3px}}
h1 span{{display:block;background:linear-gradient(90deg,var(--accentInk),var(--accent2) 55%,var(--pink));-webkit-background-clip:text;color:transparent}}
.tag{{font-size:34px;font-weight:600;color:var(--ink2);background:rgba(255,255,255,.75);padding:12px 28px;border-radius:999px;box-shadow:var(--sh2)}}
.board{{position:absolute;left:50%;top:470px;transform:translateX(-50%) rotate(-2deg);width:560px;height:560px;border-radius:44px;background:var(--surface);box-shadow:var(--sh3),0 0 0 2px var(--line);padding:30px}}
.art{{width:100%;height:100%;border-radius:26px;position:relative;background-color:#fff;background-image:linear-gradient(45deg,#f0edf7 25%,transparent 25%,transparent 75%,#f0edf7 75%),linear-gradient(45deg,#f0edf7 25%,transparent 25%,transparent 75%,#f0edf7 75%);background-size:40px 40px;background-position:0 0,20px 20px;outline:2px solid rgba(107,75,255,.35);outline-offset:-2px}}
.face{{position:absolute;left:85px;top:150px;width:330px;height:330px;filter:drop-shadow(0 12px 14px rgba(40,24,90,.18))}}
.crown{{position:absolute;left:170px;top:-8px;width:160px;height:160px;transform:rotate(-8deg)}}
.sel{{position:absolute;left:-14px;top:-14px;right:-14px;bottom:-14px;border:3px solid var(--accent);border-radius:6px}}
.sel i{{position:absolute;width:22px;height:22px;background:#fff;border:3px solid var(--accent);border-radius:6px}}
.sel .r{{left:50%;top:-58px;width:24px;height:24px;margin-left:-12px;border-radius:50%}}
.sel .stem{{position:absolute;left:50%;top:-36px;width:3px;height:22px;background:var(--accent);margin-left:-1.5px}}
.cur{{position:absolute;left:352px;top:146px;width:64px;filter:drop-shadow(0 6px 8px rgba(40,24,90,.3))}}
.lib{{position:absolute;left:50%;transform:translateX(-50%);top:1092px;display:grid;grid-template-columns:repeat(9,92px);gap:14px;padding:20px;background:rgba(255,255,255,.82);border-radius:34px;box-shadow:var(--sh3)}}
.tile{{width:92px;height:92px;border-radius:22px;background:#f7f5fb;display:grid;place-items:center;box-shadow:inset 0 0 0 1.5px var(--line)}}
.tile.on{{background:var(--accentSoft);box-shadow:inset 0 0 0 3px var(--accent)}}
.dock{{position:absolute;left:50%;transform:translateX(-50%);top:1270px;display:flex;gap:12px;padding:14px;background:#fff;border-radius:30px;box-shadow:var(--sh3)}}
.dock b{{width:84px;height:84px;border-radius:22px;display:grid;place-items:center;color:var(--ink2)}}
.dock b.on{{background:var(--accentSoft);color:var(--accentInk)}}
.dock .exp{{width:auto;padding:0 30px;gap:12px;display:flex;align-items:center;background:var(--accent);color:#fff;font-weight:700;font-size:30px;box-shadow:0 8px 20px rgba(107,75,255,.4)}}
.sep{{width:2px;background:var(--line);margin:12px 4px}}
.fl{{position:absolute;filter:drop-shadow(0 8px 10px rgba(40,24,90,.15))}}
.chip{{position:absolute;display:flex;align-items:center;gap:12px;font-weight:700;font-size:26px;background:#fff;padding:14px 22px;border-radius:999px;box-shadow:var(--sh2);color:var(--accentInk)}}
</style></head><body><div class="grid"></div>
{''.join(f'<div class="fl" style="left:{x}px;top:{y}px;transform:rotate({r}deg)">{emo(i, s)}</div>' for i, x, y, s, r in float_)}
<div class="head"><div class="brand"><div class="logo">{logo}</div><h1>SVG Emoji<span>Maker</span></h1></div>
<div class="tag">Mix parts · Draw · Export SVG &amp; PNG</div></div>
<div class="board"><div class="art">
 <svg class="face" viewBox="0 0 36 36">{hero}</svg>
 <div class="crown">{emo('tw-1f451', 160)}<div class="sel"><div class="stem"></div><i class="r"></i><i style="left:-13px;top:-13px"></i><i style="right:-13px;top:-13px"></i><i style="left:-13px;bottom:-13px"></i><i style="right:-13px;bottom:-13px"></i></div></div>
<img class="cur" src="{cur}">
</div></div>
<div class="chip" style="left:96px;top:760px;transform:rotate(-6deg)">{ic('layers', 34)}Layers</div>
<div class="chip" style="right:90px;top:820px;transform:rotate(5deg)">{ic('pen', 34)}Vector pen</div>
<div class="lib">{''.join(f'<div class="tile{" on" if n == 0 else ""}">{emo(t, 64)}</div>' for n, t in enumerate(tiles))}</div>
<div class="dock">{''.join(f'<b class="{"on" if on else ""}">{ic(n, 42)}</b>' for n, on in tool)}<span class="sep"></span><b class="exp">{ic('export', 36, 2.2)}Export</b></div>
</body></html>'''
open('cover/cover.html', 'w').write(html)
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg = b.new_page(viewport={'width': 1080, 'height': 1440})
    pg.goto('file://' + os.path.abspath('cover/cover.html')); pg.wait_for_timeout(300)
    pg.screenshot(path='cover/cover.png'); b.close()
print('cover/cover.png')
