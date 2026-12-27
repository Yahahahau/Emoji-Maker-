#!/usr/bin/env python3
"""Interface icons -> data/icons.json

Pack   Solar Icons, Bold Duotone, by 480 Design (CC BY 4.0)
       https://www.svgrepo.com/collection/solar-bold-duotone-icons/
Source npm package @iconify-json/solar (the same drawings in one file): npm pack @iconify-json/solar, unpack, pass the path of icons.json
Own    what the pack does not have is drawn below in the same language: one solid part, one part at half strength, 24x24."""
import json, os, re, subprocess, sys, tempfile
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
SRC = json.load(open(sys.argv[1] if len(sys.argv) > 1 else '/tmp/ico/package/icons.json'))['icons']
SOLAR = dict(dice='dice', history='history', command='command', undo='undo-left', redo='undo-right', zoomIn='magnifier-zoom-in', zoomOut='magnifier-zoom-out', fit='full-screen',
  music='music-note', settings='settings', more='menu-dots', export='upload-minimalistic', sidebarL='panel-left-open', sidebarR='panel-right-open', collapseL='double-alt-arrow-left', collapseR='double-alt-arrow-right',
  search='magnifier', upload='upload', cursor='cursor', hand='hand', pen='pen', nodes='pen-tool', star='star', clock='clock-circle', library='widget-2', copy='copy', palette='palette', duplicates='copy-check',
  filter='filters', paste='clipboard-paste', trash='trash-bin-trash', flipH='flip-horizontal', flipV='flip-vertical', rotate='rotate-clockwise', rotateL='rotate-anticlockwise', up='arrow-up', down='arrow-down',
  front='layers-arrow-up', back='layers-arrow-down', arrange='layers-minimalistic', layers='layers', lock='lock', unlock='lock-unlocked', eye='eye', eyeOff='eye-off', split='puzzle', splitAll='blocks',
  save='diskette', file='file-plus', folder='folder', info='info-circle', keyboard='keyboard', sliders='tuning-2', grid='grid-3x3', guides='ruler-angular', target='target', transform='structure', reset='restart',
  alignL='align-left', alignCH='align-horizontal-center', alignR='align-right', alignT='align-top', alignCV='align-vertical-center', alignB='align-bottom', align='align-horizontal-center',
  distH='align-horizontal-spacing', distV='align-vertical-spacing', image='gallery', code='code', collection='library', bookmarkPlus='bookmark-plus', wand='magic-stick-3',
  brush='paint-brush', flat='flat-brush', eraser='eraser', drops='waterdrops', stars='stars', opSubtract='subtract-minimalistic', opIntersect='intersect-minimalistic', clip='crop')
line = lambda d, w=1.5, o='': f'<path{o} fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="{w}" d="{d}"/>'
solid = lambda d: f'<path fill="currentColor" stroke="currentColor" stroke-linejoin="round" stroke-width="1.5" d="{d}"/>'
box = lambda x, y, w, h, r=2.5, o='': f'<rect{o} fill="currentColor" x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}"/>'
dot = lambda x, y, r, o='': f'<circle{o} fill="currentColor" cx="{x}" cy="{y}" r="{r}"/>'
H = ' opacity=".5"'
half = lambda s: f'<g opacity=".5">{s}</g>'
BAR = lambda d, w=4: line(d, w)
OWN = dict(
  mNormal=dot(12, 12, 8.500, H) + BAR('M3.500 15c4-4.500 6.500 1 10-2 2-1.700 4-3.500 7-4'),
  mBehind=BAR('M2.500 15c1.500-1.700 2-2 3-2.200M19 9.600c1-.4 1.700-.5 2.500-.6').replace('stroke-width="4"', 'stroke-width="4" opacity=".5"') + dot(12, 12, 7.500),
  mInside='<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.800"/>' + dot(12, 12, 8, ' opacity=".35"') + BAR('M7.500 14.500c2.500-2 4 .5 6-1.500 1-1 1.800-1.800 3-2.300', 3.6),
  mFills=dot(12, 12, 8.500, ' opacity=".35"') + BAR('M8 14.500c2.500-2 4 .3 6-1.600 1-1 1.500-1.500 2.500-2', 3.6) + '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.200" stroke-dasharray="0"/>' + BAR('M2.500 17.500 4 16.500M20.500 7.800l1.500-.6', 2.4),
  mSelect='<rect x="3" y="3" width="18" height="18" rx="4" fill="none" stroke="currentColor" stroke-width="1.800" stroke-dasharray="3.200 2.800" stroke-linecap="round"/>' + BAR('M7 15c2.500-2.500 4 .5 6-1.700 1.200-1.300 2-2.300 4-2.800', 3.8),
  smudge='<path opacity=".5" fill="currentColor" d="M2 18.300c0-3 3-3.600 6.200-4.300 2.500-.6 4.300-1.500 4.300-3l6.500 1.200c.6 3.800-2.600 6-6.600 7.200-4.800 1.500-10.400 1.700-10.400-1.100"/><path fill="currentColor" d="M12.200 11.800V4.600a2.600 2.600 0 0 1 5.200 0v3.300l2.300.9c1.200.5 1.900 1.700 1.700 3l-.3 2.300a3.400 3.400 0 0 1-3.400 3h-2.500c-1.900 0-3-1.300-3-2.900z"/>',
  studio=line('M4 7h5M15 7h5M4 17h9M19 17h1', 2, H) + dot(12, 7, 2.900) + dot(16, 17, 2.900) + line('M4 12h16', 2, H) + dot(7.500, 12, 2.900),
  brushPlus='@brush' + line('M18.500 14.500v6M15.500 17.500h6', 2),
  checker=box(3, 3, 6, 6, 1.5) + box(9, 9, 6, 6, 1.5) + box(15, 3, 6, 6, 1.5) + box(3, 15, 6, 6, 1.5) + box(15, 15, 6, 6, 1.5) + box(9, 3, 6, 6, 1.5, H) + box(3, 9, 6, 6, 1.5, H) + box(15, 9, 6, 6, 1.5, H) + box(9, 15, 6, 6, 1.5, H),
  x=line('M6.5 6.5l11 11M17.5 6.5l-11 11', 2.2), check=line('m5.5 12.5 4.2 4.2 8.8-9', 2.2), plus=line('M12 5.5v13M5.5 12h13', 2.2), minus=line('M5.5 12h13', 2.2),
  chev=line('m7 9.5 5 5 5-5', 2.2), caret=line('m7.5 10 4.5 4.5 4.5-4.5', 2.2), back2=line('m14.5 7-5 5 5 5', 2.2),
  grip=''.join(dot(x, y, 1.5) for x in (9, 15) for y in (6, 12, 18)),
  musicOff='@music' + line('M4 3.5 20.5 20', 1.8),
  move=line('M12 6v12M6 12h12', 1.5, H) + solid('m12 2.5 2.3 2.7H9.7zM12 21.5l2.3-2.7H9.7zM2.5 12l2.7-2.3v4.6zM21.5 12l-2.7-2.3v4.6z'),
  shapes=dot(7.5, 7.5, 5, H) + box(12.5, 12.5, 9, 9) + half(solid('M17.3 3.6 20.6 9h-6.6z')) + box(2.5, 14.5, 7, 7, 2),
  group=box(2, 2, 20, 20, 5, H) + box(5.5, 5.5, 6, 6, 1.8) + box(12.5, 12.5, 6, 6, 1.8),
  ungroup=line('M3 8V6.500a3.500 3.500 0 0 1 3.500-3.500H8M16 21h1.500a3.500 3.500 0 0 0 3.500-3.500V16', 1.5, H) + box(5.5, 5.5, 6, 6, 1.8) + box(12.5, 12.5, 6, 6, 1.8) + line('M16.500 7.500 19 5M7.500 16.500 5 19', 1.5, H),
  select=line('M3 8V6.500A3.500 3.500 0 0 1 6.500 3H8M12 3h1.500M18 3a3 3 0 0 1 3 3v1M3 12v1.500M3 17.500A3.500 3.500 0 0 0 6.500 21H8', 1.5, H) + '<path fill="currentColor" fill-rule="evenodd" d="M16 22.200a6.200 6.200 0 1 0 0-12.400 6.200 6.200 0 0 0 0 12.400m3-7.500a.75.75 0 0 0-1.100-1l-2.700 2.900-1-1a.75.75 0 1 0-1.100 1.050l1.600 1.600a.75.75 0 0 0 1.080-.02z"/>',
  skew=half(solid('M8.300 5.500h12l-4.600 13h-12z')) + line('M10.500 3.500h9.500M4 20.500h9.500', 1.8),
  warp='<path opacity=".5" fill="currentColor" d="M3 6.500c4.500-3.500 9 3.200 18-.5v12c-9 3.700-13.500-3-18 .5z"/>' + line('M3 6.500c4.500-3.500 9 3.200 18-.5M3 18.500c4.500-3.500 9 3.200 18-.5', 1.8),
  perspective=half(solid('M8 5h8l4.500 14h-17z')) + line('M12 5v14M5.800 12h12.400', 1.5),
  pivot='<circle opacity=".5" cx="12" cy="12" r="6.500" fill="none" stroke="currentColor" stroke-width="1.500"/>' + dot(12, 12, 2.6) + line('M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3', 1.8),
  spaceH=box(2, 5, 5, 14, 2, H) + box(17, 5, 5, 14, 2, H) + line('M9.500 12h5M11 10l-2 2 2 2M13 10l2 2-2 2', 1.5),
  spaceV=box(5, 2, 14, 5, 2, H) + box(5, 17, 14, 5, 2, H) + line('M12 9.500v5M10 11l2-2 2 2M10 13l2 2 2-2', 1.5),
  opUnion=box(2, 2, 13, 13, 3.5) + box(9, 9, 13, 13, 3.5),
  opExclude='<path fill="currentColor" d="M5.500 2A3.500 3.500 0 0 0 2 5.500v6A3.500 3.500 0 0 0 5.500 15H9v-2.500A3.500 3.500 0 0 1 12.500 9H15V5.500A3.500 3.500 0 0 0 11.500 2zM18.500 22a3.500 3.500 0 0 0 3.500-3.500v-6A3.500 3.500 0 0 0 18.500 9H15v2.500a3.500 3.500 0 0 1-3.500 3.500H9v3.500a3.500 3.500 0 0 0 3.500 3.500z"/>' + box(9, 9, 6, 6, 0, ' opacity=".2"'),
  mask=box(2, 2, 20, 20, 5, H) + dot(12, 12, 5.5))
raw = {k: SRC[v + '-bold-duotone']['body'] for k, v in SOLAR.items()} | OWN
raw['musicOff'] = raw['musicOff'].replace('@music', half(re.sub(r' opacity="[^"]*"', '', raw['music'])))
raw['brushPlus'] = raw['brushPlus'].replace('@brush', '<g transform="scale(.8)">' + raw['brush'] + '</g>')
# hairline drawings get a little weight so they hold up next to the solid ones at 18-20 px
for k in ('undo', 'redo', 'export', 'reset', 'fit', 'code'): raw[k] = f'<g stroke="currentColor" stroke-width=".7">{raw[k]}</g>'.replace('opacity=".5"', 'opacity=".6"')
with tempfile.TemporaryDirectory() as t:
  json.dump({k: f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">{v}</svg>' for k, v in raw.items()}, open(t + '/in.json', 'w'))
  open(t + '/o.mjs', 'w').write("""import {createRequire} from 'module';import fs from 'fs';import {pathToFileURL} from 'url';
const {optimize}=await import(pathToFileURL(process.argv[3]).href);const o=JSON.parse(fs.readFileSync(process.argv[2]));
for(const k in o)o[k]=optimize(o[k],{multipass:true,floatPrecision:2,plugins:[{name:'preset-default',params:{overrides:{convertColors:false}}}]}).data.replace(/^<svg[^>]*>|<\\/svg>$/g,'');
console.log(JSON.stringify(o))""")
  svgo = next(p for p in ('node_modules/svgo/lib/svgo-node.js', '/tmp/node_modules/svgo/lib/svgo-node.js', os.environ.get('SVGO', '')) if p and os.path.exists(p))
  out = json.loads(subprocess.check_output(['node', t + '/o.mjs', t + '/in.json', os.path.abspath(svgo)]))
json.dump(out, open('data/icons.json', 'w'), separators=(',', ':'), sort_keys=True)
print(len(SOLAR), 'from Solar,', len(OWN), 'own,', len(json.dumps(out)) // 1000, 'KB')
