/* ===== "Separate": an emoji comes apart into a few whole pieces =====
   A piece keeps everything that belongs to it: the head with its shading and ears, the eyes with their highlights,
   the mouth with teeth and tongue. Splitting further, down to every single shape, is EXT.extract (the detailed split).
   Faces reviewed by hand carry a map of their pieces ("units" data block); everything else is grouped here. */
const UNITS = (() => {
  const NS = 'http://www.w3.org/2000/svg', LEAF = 'path,circle,ellipse,rect,polygon,polyline,line,use';
  const MAP = (() => { try { return JSON.parse(U.blob('units')) || {}; } catch (e) { return {}; } })();
  const leavesOf = root => [...root.querySelectorAll(LEAF)].filter(e => !e.closest('defs,clipPath,mask,symbol,pattern,marker'));
  function mount(vb, markup) {
    const v = vb.split(/[\s,]+/).map(Number), m = document.createElementNS(NS, 'svg');
    m.setAttribute('viewBox', vb); m.setAttribute('width', v[2]); m.setAttribute('height', v[3]);
    m.setAttribute('style', 'position:absolute;left:-99999px;top:0;visibility:hidden;pointer-events:none');
    m.innerHTML = markup; document.body.appendChild(m); return m;
  }
  // box of the drawn shapes, line width included
  function measure(root, list) {
    const R0 = root.getScreenCTM().inverse(); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    list.forEach(e => {
      const b = e.getBBox(), m = R0.multiply(e.getScreenCTM()), cs = getComputedStyle(e);
      const sw = cs.stroke !== 'none' ? (parseFloat(cs.strokeWidth) || 0) * Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) / 2 : 0;
      [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]].forEach(([x, y]) => {
        const X = m.a * x + m.c * y + m.e, Y = m.b * x + m.d * y + m.f;
        x0 = Math.min(x0, X - sw); x1 = Math.max(x1, X + sw); y0 = Math.min(y0, Y - sw); y1 = Math.max(y1, Y + sw);
      });
    });
    return { x: x0, y: y0, w: Math.max(x1 - x0, .01), h: Math.max(y1 - y0, .01) };
  }
  // gradients, clips … that the piece does not use are left behind
  function prune(root) {
    for (let again = true; again;) {
      again = false; const txt = root.innerHTML;
      root.querySelectorAll('defs > *[id], svg > linearGradient[id], svg > radialGradient[id], svg > clipPath[id]').forEach(d => { if (!txt.includes('#' + d.id + ')') && !txt.includes('#' + d.id + '"')) { d.remove(); again = true; } });
      root.querySelectorAll('g,defs').forEach(g => { if (!g.children.length) { g.remove(); again = true; } });
    }
  }
  // separate closed outlines of one path (an outline inside another belongs to it), top to bottom
  function islands(path) {
    const subs = []; let cur = null;
    window.SvgPath(path.getAttribute('d')).abs().segments.forEach(g => { if (g[0] === 'M') { cur = []; subs.push(cur); } cur.push(g[0] + g.slice(1).join(' ')); });
    const d = subs.map(a => a.join(' ')), t = path.cloneNode(false); path.parentNode.appendChild(t);
    const bb = d.map(q => { t.setAttribute('d', q); return t.getBBox(); }); t.remove();
    const p = d.map((_, i) => i), f = i => p[i] === i ? i : (p[i] = f(p[i])), inn = (a, b) => a.x >= b.x - .02 && a.y >= b.y - .02 && a.x + a.width <= b.x + b.width + .02 && a.y + a.height <= b.y + b.height + .02;
    for (let i = 0; i < d.length; i++) for (let j = i + 1; j < d.length; j++) if (inn(bb[i], bb[j]) || inn(bb[j], bb[i])) p[f(i)] = f(j);
    const g = {}; d.forEach((_, i) => (g[f(i)] = g[f(i)] || []).push(i));
    return Object.values(g).map(ix => ({ d: ix.map(i => d[i]).join(' '), cy: ix.reduce((s, i) => s + bb[i].y + bb[i].height / 2, 0) / ix.length })).sort((a, b) => a.cy - b.cy);
  }
  const cut = (vb, markup, keep, edit) => {
    const m = mount(vb, markup), all = leavesOf(m); if (edit) edit(all);
    const mine = all.filter((e, i) => keep.has(i)); all.forEach((e, i) => { if (!keep.has(i)) e.remove(); }); prune(m);
    const box = measure(m, mine), s = m.innerHTML.replace(/\sxmlns(:\w+)?="[^"]*"/g, ''); m.remove(); return { box, s };
  };

  /* ---- pieces from the reviewed map: "base:0-1,8@0.1/4 eyes:2-5 …" ---- */
  function mapped(spec, vb, markup) {
    const out = [];
    for (const u of spec.split(' ')) {
      const [kind, list] = u.split(':'), keep = new Set(), isl = []; let ok = true;
      list.split(',').forEach(t => {
        const q = t.match(/^(\d+)(?:-(\d+))?(?:@([\d.]+)\/(\d+))?$/); if (!q) { ok = false; return; }
        for (let i = +q[1]; i <= +(q[2] || q[1]); i++) keep.add(i);
        if (q[3] != null) isl.push([+q[1], q[3].split('.').map(Number), +q[4]]);
      });
      const r = cut(vb, markup, keep, all => isl.forEach(([i, ks, n]) => { const L = all[i] && islands(all[i]); if (!L || L.length !== n) ok = false; else all[i].setAttribute('d', ks.map(k => L[k].d).join(' ')); }));
      if (!ok) return null; out.push(Object.assign(r, { kind, last: Math.max(...keep, ...isl.map(q => q[0])) }));
    }
    // a hat or halo that goes around the head is one piece: when it cannot lie behind, it lies in front
    return [() => out, () => [...out].sort((a, b) => (a.kind === 'base' ? -1 : a.last) - (b.kind === 'base' ? -1 : b.last))];
  }

  /* ---- pieces for everything else: known facial features, then whatever touches ---- */
  const FROM = { face: 'base', shade: 'base', ear: 'base', whiskers: 'base', eye: 'eyes', brow: 'brows', nose: 'mouth', mouth: 'mouth', tongue: 'mouth', cheek: 'cheeks', tear: 'tears', hand: 'hands', glasses: 'wear', body: 'body' };
  const HEADS = new Set('🐵 🙈 🙉 🙊 🐶 🐺 🦊 🐱 🦁 🐯 🐮 🐷 🐭 🐹 🐰 🐻 🐻‍❄️ 🐨 🐼 🐸 🐴 🐲 😺 😸 😹 😻 😼 😽 🙀 😿 😾'.split(' '));
  const fat = (b, p) => ({ x: b.x - p, y: b.y - p, w: b.w + 2 * p, h: b.h + 2 * p });
  const share = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)) / Math.max(Math.min(a.w * a.h, b.w * b.h), 1e-6);
  function guess(vb, markup, meta) {
    const st = EXT.structure(vb, markup), lv = []; const walk = n => n.type === 'leaf' ? lv.push(n) : n.kids.forEach(walk); st.roots.forEach(walk);
    if (lv.length < 2) return null;
    // only drawings that are a head seen from the front have a face to take apart; a whole animal or person stays whole
    const animal = !!meta && HEADS.has(meta.e), face = meta && meta.kind ? meta.kind === 'base' : !meta || meta.src === 'mine' || meta.prim === 'faces' || animal;
    const rec = face ? EXT.recognise(lv, st.vb, true, animal) : null, of = new Map();
    const eyes = rec && [...rec.named.values()].some(n => n.key === 'eye' || n.key === 'glasses'), mouth = rec && [...rec.named.values()].some(n => n.key === 'mouth' || n.key === 'nose');
    const isFace = eyes && mouth || (eyes || mouth) && meta && meta.prim === 'faces';
    if (isFace) {
      const B = rec.base.bb, low = l => (l.bb.cy - B.y) / B.h > .52;
      lv.forEach(l => { const n = rec.named.get(l); if (!n) return; const h = n.key === 'detail' ? rec.named.get(n.host) : n; of.set(l, n.key === 'top' ? (animal ? 'base' : 'extra') : h && h.key === 'glasses' && low(l) ? 'mouth' : FROM[h && h.key] || 'extra'); });
      // unnamed marks belong to the smallest piece they sit in; the head takes what lies on it
      lv.forEach(l => {
        if (of.has(l)) return;
        const host = lv.filter(h => h !== l && of.has(h) && h.bb.a > l.bb.a && share(l.bb, h.bb) > .8).sort((a, b) => a.bb.a - b.bb.a)[0];
        of.set(l, host ? of.get(host) : 'extra');
      });
    } else {
      // not a face: shapes that overlap are one thing, shapes that stand apart are separate things (lines get a little body first)
      const big = lv.map(l => fat(l.bb, st.vb[2] * .008));
      const p = lv.map((_, i) => i), f = i => p[i] === i ? i : (p[i] = f(p[i]));
      for (let i = 0; i < lv.length; i++) for (let j = i + 1; j < lv.length; j++) if (share(big[i], big[j]) > .04) p[f(j)] = f(i);
      lv.forEach((l, i) => of.set(l, 'p' + f(i)));
    }
    if (!isFace && new Set(of.values()).size > 8) return null; // loose texture, not a set of things
    // ways to group, best first; the caller takes the first one that still looks exactly like the original
    const pack = (name, order) => {
      const groups = new Map(); lv.forEach(l => { const k = name(l); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(l); });
      return () => [...groups].map(([k, list]) => {
        const m = mount(vb, st.defs + list.map(l => l.str).join('')); prune(m);
        const box = measure(m, leavesOf(m)), s = m.innerHTML.replace(/\sxmlns(:\w+)?="[^"]*"/g, ''); m.remove();
        return { kind: isFace ? k : 'extra', box, s, at: order === 'last' && k === 'base' ? -1 : Math[order === 'last' ? 'max' : 'min'](...list.map(l => l.order)) };
      }).sort((a, b) => a.at - b.at);
    };
    const all = l => of.get(l), few = keep => l => keep.includes(of.get(l)) ? of.get(l) : 'base';
    return isFace ? [pack(all, 'first'), pack(all, 'last'), pack(few(['eyes', 'brows', 'mouth', 'tears', 'hands', 'wear']), 'last'), pack(few(['eyes', 'brows', 'mouth']), 'last'), pack(few(['eyes', 'mouth']), 'last'), pack(few(['eyes']), 'last')] : [pack(all, 'first')];
  }

  async function separate(it) {
    if (!it || it.kind === 'group' || it.kind === 'paint') return { ok: false, reason: 'ext.notLeaf' };
    const src = DOC.source(it), s = R.itemMarkup(it).s, v = src.vb.split(/[\s,]+/).map(Number), meta = it.kind === 'asset' ? AS.meta(it.ref) : null;
    let ways = null;
    const spec = meta && MAP[meta.id]; if (spec && !TF.isDeformed(it)) ways = mapped(spec, src.vb, s);
    const known = !!ways; if (!ways) ways = it.unit ? null : guess(src.vb, s, meta);
    if (!ways) return { ok: false, reason: 'ext.whole' };
    const cx = v[0] + v[2] / 2, cy = v[1] + v[3] / 2, r3 = n => Math.round(n * 1000) / 1000, from = meta ? meta.src : (it.from || 'own'); let count = {};
    let seen = {};
    const item = u => {
      const b = u.box, o = DOC.make({ kind: 'shape', vb: `${r3(b.x)} ${r3(b.y)} ${r3(b.w)} ${r3(b.h)}`, s: u.s, x: b.x + b.w / 2 - cx, y: b.y + b.h / 2 - cy, w: b.w, h: b.h, colors: {}, from, unit: u.kind, nameKey: 'unit.' + u.kind });
      if (count[u.kind] > 1) { seen[u.kind] = (seen[u.kind] || 0) + 1; o.nameKey = 'unit.nth'; o.nameArg = { part: '@unit.' + u.kind, n: seen[u.kind] }; }
      return o;
    };
    // the pieces together must look like the emoji did
    const doc = body => `<svg xmlns="${NS}" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${src.vb}" width="96" height="96">${body}</svg>`;
    let kids = null, diff = 1;
    for (const way of ways) {
      const list = way(); if (list.length < 2) continue;
      count = {}; seen = {}; list.forEach(u => count[u.kind] = (count[u.kind] || 0) + 1);
      const k = list.map(item), d = await EXT.pixelDiff(doc(s), doc(`<g transform="translate(${cx} ${cy})">${k.map(c => R.full(c, 'u')).join('')}</g>`)).catch(() => 1);
      if (d < diff) { diff = d; kids = k; } if (d <= .008) break;
    }
    if (!kids || diff > (known ? .07 : .008)) return { ok: false, reason: 'ext.whole', diff: kids ? diff : 0 };
    const g = DOC.make({ kind: 'group', x: it.x, y: it.y, w: it.w, h: it.h, rot: it.rot, skx: it.skx, sky: it.sky, fx: it.fx, fy: it.fy, px: it.px, py: it.py, op: it.op, bw: v[2], bh: v[3], children: kids, open: true });
    g.name = it.name || (meta ? null : DOC.displayName(it)); if (!g.name) { delete g.name; g.nameKey = 'comp.character'; g.nameArg = { n: meta ? '$' + it.ref : '' }; }
    g.src = { item: JSON.parse(JSON.stringify(Object.assign({}, it, { id: undefined }))), origin: [0, 0], vb: src.vb };
    return { ok: true, group: g, total: kids.length, diff };
  }
  async function separateSelected() {
    const it = DOC.selected()[0]; if (!it || DOC.isLocked(it)) return;
    const more = { label: T('act.extractAll'), run: () => EXT.extractSelected() }, r = await separate(it);
    if (!r.ok) { U.toast(T(r.reason), 5200, r.reason === 'ext.whole' ? more : null); return r; }
    if (it.er) DOC.walk(i => { if (i.kind !== 'group') i.er = JSON.parse(JSON.stringify(it.er)); }, [r.group]);
    DOC.replace(it.id, [r.group]); DOC.fitAncestors(r.group.id); DOC.select([r.group.id]); DOC.commit(); DOC.emit('all');
    U.toast(T('ext.pieces', { n: r.total }), 3600); return r;
  }
  return { separate, separateSelected, has: id => !!MAP[id] };
})();
