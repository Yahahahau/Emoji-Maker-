// Shorter path numbers for the small build: reads {id:[viewBox, markup]} on stdin, writes {id: markup}.
// Only coordinates are rounded (to about 1/3600 of the drawing); colours, ids and structure stay as they are.
import { optimize } from 'svgo';
let s = ''; for await (const c of process.stdin) s += c;
const D = JSON.parse(s), out = {};
for (const id in D) {
  const [vb, m] = D[id], size = +vb.split(' ')[2], p = size > 100 ? 1 : 2;
  try {
    const r = optimize(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${vb}">${m}</svg>`, { floatPrecision: p, plugins: [{ name: 'convertPathData', params: { floatPrecision: p, forceAbsolutePath: false, makeArcs: false, smartArcRounding: false, straightCurves: false, lineShorthands: true } }, { name: 'cleanupNumericValues', params: { floatPrecision: Math.max(2, p) } }] }).data;
    const t = r.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, ''); out[id] = t.length < m.length && t ? t : m;
  } catch (e) { out[id] = m; }
}
process.stdout.write(JSON.stringify(out));
