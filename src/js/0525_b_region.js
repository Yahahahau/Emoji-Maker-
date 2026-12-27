/* ===== REGION: the five painting modes of the classic brush, as real geometry =====
   normal     on top of everything
   fills      covers fills and empty space; line art that was visible stays visible (its area is cut out of the new shape)
   behind     goes under everything the stroke touches
   selection  only where the selected shapes show
   inside     only inside the fill the stroke started in; started on empty space, only empty space is painted
   Works for every vector brush. The cut (`rg`) is kept with the stroke, so changing its size later gives the same result again. */
const REGION = (() => {
  const MODES = ['normal', 'fills', 'behind', 'selection', 'inside'];
  let ready = false; const pp = () => { if (!ready) { paper.setup(new paper.Size(1, 1)); paper.project.activeLayer.visible = false; ready = true; } };
  const mk = (d, rule) => { pp(); const p = paper.PathItem.create(d); p.fillRule = rule || 'nonzero'; return p; };
  const hits = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0, opt = { insert: false };
  const isLine = it => !!it.ink && !(it.ink.b && it.ink.b.fl); // pen and inking strokes count as lines; classic brush strokes are fills, as they were in Flash
  // everything drawn by one item, bottom to top, in artboard coordinates
  function parts(it, u) {
    const P = DOC.parentMatrix(it), pr = TF.prepare('-4096 -4096 8192 8192', `<g transform="matrix(${P.join(' ')})">${R.full(Object.assign({}, it, { hide: false, er: null }), 'rg')}</g>`, { split: false }), box = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); box.innerHTML = pr.tpl; const o = [], ln = isLine(it);
    const look = (e, k, d) => { for (; e && e !== box; e = e.parentNode) { const v = (e.style && e.style.getPropertyValue(k)) || e.getAttribute(k); if (v && v !== 'inherit') return v.trim(); } return d; };
    box.querySelectorAll('[data-dk]').forEach(e => {
      if (e.closest('defs,clipPath,mask,pattern,symbol,marker')) return; const subs = pr.shapes[+e.dataset.dk]; if (!subs || !subs.length) return; const fill = look(e, 'fill', '#000'), st = look(e, 'stroke', 'none'), sw = parseFloat(look(e, 'stroke-width', '1')) || 0; let op = parseFloat(look(e, 'fill-opacity', '1')); for (let q = e; q && q !== box; q = q.parentNode) op *= parseFloat((q.style && q.style.opacity) || q.getAttribute('opacity') || 1);
      const g = /url\(["']?#([^"')]+)/.exec(fill); if (g) { const n = box.querySelector(`[id="${CSS.escape(g[1])}"]`); if (n && [...n.querySelectorAll('stop')].some(s => parseFloat(s.style.stopOpacity || s.getAttribute('stop-opacity') || 1) < .5)) op *= .3; }
      if (op < .5) return; // a see-through shade or highlight is part of the fill below it, not a region of its own
      const d = TF.geoD(subs); if (fill !== 'none') o.push({ d, rule: look(e, 'fill-rule', 'nonzero'), line: ln });
      if (st !== 'none' && sw > 0) { const c = mk(d), list = c.children && c.children.length ? c.children : [c]; list.forEach(q => { if (!q.length) return; const f = q.clone(opt); f.flatten(.15 * u); const pts = f.segments.map(s => [s.point.x, s.point.y]); if (f.closed && pts.length) pts.push(pts[0]); if (pts.length) o.push({ d: SWEEP.line(pts, sw, u), rule: 'evenodd', line: true }); }); }
    }); return o;
  }
  const leaves = box => { const l = []; DOC.walk(i => { if (i.kind === 'group' || i.kind === 'paint' || DOC.isHidden(i)) return; const p = DOC.parentOf(i.id); if (p && p.clip && p.clip.id === i.id) return; if (hits(DOC.aabb([i]), box)) l.push(i); }); return l; };
  const add = (a, b) => a ? a.unite(b, opt) : b, cut = (a, b) => a && a.subtract(b, opt), empty = p => !p || !p.pathData || Math.abs(p.area) < .02;
  const topOf = i => { let p; while (p = DOC.parentOf(i.id)) i = p; return i; };

  /* → { rg: null | {k:'in'|'out', d}, after: item | null, before: item | null } or { stop: message key } */
  function find(mode, box, start, u) {
    if (mode === 'normal') return {}; const L = leaves(box);
    if (mode === 'behind') { const t = new Set(L.map(topOf)); DOC.items.forEach(i => { if (i.kind === 'paint' && !i.hide && hits(DOC.aabb([i]), box)) t.add(i); }); return { before: DOC.items.find(i => t.has(i)) || null }; }
    if (mode === 'fills') { let V = null; L.forEach(i => parts(i, u).forEach(e => { if (e.line) V = add(V, mk(e.d, e.rule)); else if (V) V = cut(V, mk(e.d, e.rule)); })); return empty(V) ? {} : { rg: { k: 'out', d: V.pathData } }; }
    if (mode === 'selection') {
      const S = new Set(); DOC.selected().forEach(i => { if (i.kind === 'group') DOC.walk(k => { S.add(k.id); }, i.children); else S.add(i.id); }); let V = null, last = null, any = false; DOC.walk(i => { if (S.has(i.id) && i.kind !== 'group' && i.kind !== 'paint') any = true; }); if (!any) return { stop: 'fm.pick' };
      const n = L.map(i => S.has(i.id)), end = n.lastIndexOf(true); L.slice(0, end + 1).forEach((i, k) => { if (!n[k] && !V) return; parts(i, u).forEach(e => { const p = mk(e.d, e.rule); V = n[k] ? add(V, p) : cut(V, p); }); if (n[k]) last = i; });
      return empty(V) ? { stop: 'fm.miss' } : { rg: { k: 'in', d: V.pathData }, after: last };
    }
    // inside: the topmost fill under the first point
    const at = new paper.Point(...start); pp(); let all = null;
    for (let k = L.length - 1; k >= 0; k--) { const E = parts(L[k], u).map(e => Object.assign(e, { p: mk(e.d, e.rule) })); for (let j = E.length - 1; j >= 0; j--) if (E[j].p.contains(at)) { let V = E[j].p; for (let m = j + 1; m < E.length; m++) V = cut(V, E[m].p); return empty(V) ? { stop: 'fm.miss' } : { rg: { k: 'in', d: V.pathData }, after: L[k] }; } E.forEach(e => { all = add(all, e.p); }); }
    return empty(all) ? {} : { rg: { k: 'out', d: all.pathData } };
  }
  // the stroke's outline, limited to its region
  function apply(d, rg, ox = 0, oy = 0) { if (!rg || !d) return d; const s = mk(d), r = mk(rg.d, 'nonzero'); if (ox || oy) r.translate(new paper.Point(ox, oy)); const q = rg.k === 'in' ? s.intersect(r, opt) : s.subtract(r, opt); return empty(q) ? '' : tidy(q); }
  // crumbs that boolean operations leave along shared edges
  function tidy(q) { const l = q.children ? q.children.slice() : [q]; return l.filter(c => Math.abs(c.area) > .05).map(c => c.pathData).join('').replace(/-?\d*\.\d+(?:e-?\d+)?/g, v => String(Math.round(v * 100) / 100)); }
  const shift = (rg, x, y) => { if (!rg) return rg; const r = mk(rg.d); r.translate(new paper.Point(x, y)); return { k: rg.k, d: r.pathData.replace(/-?\d*\.\d+(?:e-?\d+)?/g, v => String(Math.round(v * 100) / 100)) }; };
  const boxOf = d => { const b = mk(d).bounds; return { x0: b.left, y0: b.top, x1: b.right, y1: b.bottom }; };
  // merge drawing: strokes of one colour that touch become one shape, like shapes on a Flash layer
  function merge(d, color, op) { let S = mk(d), n = 0; for (let i = DOC.items.length - 1; i >= 0; i--) { const t = DOC.items[i]; if (t.kind !== 'shape' || !t.fm || t.fm !== color || t.op !== op || t.style || Object.keys(t.colors || {}).length || t.hide || t.lock) break; const q = mk(R.pathOf(t)); if (!q.bounds.intersects(S.bounds) || !(q.intersects(S) || S.contains(q.firstSegment ? q.firstSegment.point : q.children[0].firstSegment.point) || q.contains(S.firstSegment ? S.firstSegment.point : S.children[0].firstSegment.point))) continue; S = S.unite(q, opt); DOC.items.splice(i, 1); n++; } return n ? tidy(S) : null; }
  return { MODES, find, apply, shift, boxOf, merge };
})();
