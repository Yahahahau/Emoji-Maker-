/* ===== Component extraction, recognition, merge, path operations, restore ===== */
const EXT = (() => {
  const NS = 'http://www.w3.org/2000/svg';
  const DEFS = new Set(['defs', 'lineargradient', 'radialgradient', 'clippath', 'mask', 'style', 'filter', 'pattern', 'symbol', 'marker', 'title', 'desc', 'metadata']);
  const INHERIT = ['transform', 'fill', 'stroke', 'stroke-width', 'opacity', 'fill-opacity', 'stroke-opacity', 'fill-rule', 'stroke-linecap', 'stroke-linejoin', 'style', 'clip-rule', 'stroke-miterlimit', 'clip-path', 'mask', 'filter', 'color'];
  const GENERIC = /^(g|group|layer|path|shape|svg_?\d*|_?x?\d+|[a-z]{1,2}\d*|[0-9a-f]{6,})$/i;
  function labelOf(el) {
    const raw = el.getAttribute('inkscape:label') || el.getAttribute('data-name') || el.getAttribute('aria-label') || el.id || '';
    const t = raw.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
    return t && !GENERIC.test(t.replace(/\s/g, '')) && t.length <= 40 ? t.replace(/\b\w/g, c => c.toUpperCase()) : '';
  }
  const hue = hex => { if (!hex) return null; const r = parseInt(hex.slice(1, 3), 16) / 255, g = parseInt(hex.slice(3, 5), 16) / 255, b = parseInt(hex.slice(5, 7), 16) / 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0; if (d) { if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; } return { h: (h * 60 + 360) % 360, s: mx ? d / mx : 0, v: mx }; };
  const isPink = c => { const x = hue(c); return x && x.s > .25 && x.v > .6 && (x.h > 320 || x.h < 15); };
  const isBlue = c => { const x = hue(c); return x && x.s > .3 && x.h > 185 && x.h < 230; };
  const isDark = c => { const x = hue(c); return x && x.v < .5; };

  /* ---- 1. split the SVG structure into a tree of leaves (real elements) ---- */
  function structure(vbStr, markup) {
    const m = document.createElementNS(NS, 'svg');
    const vb = vbStr.split(/[\s,]+/).map(Number);
    m.setAttribute('viewBox', vbStr); m.setAttribute('width', vb[2]); m.setAttribute('height', vb[3]);
    m.setAttribute('style', 'position:absolute;left:-99999px;top:0;visibility:hidden;pointer-events:none');
    m.innerHTML = markup; document.body.appendChild(m);
    let defs = ''; let order = 0;
    function build(el, wraps) {
      const tag = el.tagName.toLowerCase();
      if (DEFS.has(tag)) { defs += el.outerHTML; return null; }
      const label = labelOf(el);
      if (tag === 'g' && el.children.length && !el.hasAttribute('clip-path') && !el.hasAttribute('mask') && !el.hasAttribute('filter')) {
        const a = INHERIT.filter(n => el.hasAttribute(n)).map(n => `${n}="${U.esc(el.getAttribute(n))}"`).join(' ');
        const kids = [...el.children].map(c => build(c, a ? [...wraps, a] : wraps)).filter(Boolean);
        if (!kids.length) return null;
        if (kids.length === 1) { if (label && !kids[0].label) kids[0].label = label; return kids[0]; }
        return { type: 'folder', label, kids };
      }
      if (tag === 'path') {
        const parts = islands(el);
        if (parts.length > 1) {
          const out = parts.map(d => { const c = el.cloneNode(false); c.setAttribute('d', d); c.removeAttribute('id'); return leaf(c, wraps, tag, ''); }).filter(Boolean);
          if (out.length === 1) { if (label) out[0].label = label; return out[0]; }
          if (out.length) return { type: 'folder', label, kids: out, split: true };
          return null;
        }
      }
      return leaf(el, wraps, tag, label);
    }
    // one compound <path> can hold several separate shapes (e.g. both eyebrows + the mouth, or a highlight of one eye + the white of the other).
    // Sub-paths whose boxes never touch cannot affect each other's fill, so they are split into independent parts.
    function islands(el) {
      const d = el.getAttribute('d') || '';
      if ((d.match(/[Mm]/g) || []).length < 2 || !window.SvgPath) return [d];
      let subs = [];
      try {
        const abs = window.SvgPath(d).abs().toString();
        subs = abs.split(/(?=M)/).map(x => x.trim()).filter(Boolean);
      } catch (e) { return [d]; }
      if (subs.length < 2) return [d];
      const t = document.createElementNS(NS, 'path'); m.appendChild(t);
      const boxes = subs.map(sd => { t.setAttribute('d', sd); try { const b = t.getBBox(); return [b.x, b.y, b.x + b.width, b.y + b.height]; } catch (e) { return null; } });
      t.remove();
      if (boxes.some(b => !b)) return [d];
      const par = subs.map((_, i) => i), f = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
      const e = 1e-3;
      for (let i = 0; i < subs.length; i++) for (let j = i + 1; j < subs.length; j++) {
        const a = boxes[i], b = boxes[j];
        if (a[0] <= b[2] + e && b[0] <= a[2] + e && a[1] <= b[3] + e && b[1] <= a[3] + e) par[f(i)] = f(j);
      }
      const groups = new Map(); subs.forEach((_, i) => { const r = f(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(i); });
      if (groups.size < 2) return [d];
      return [...groups.values()].sort((a, b) => a[0] - b[0]).map(g => g.map(i => subs[i]).join(''));
    }
    function leaf(el, wraps, tag, label) {
      const str = wraps.map(a => `<g ${a}>`).join('') + el.outerHTML + '</g>'.repeat(wraps.length);
      const g = document.createElementNS(NS, 'g'); g.innerHTML = str; m.appendChild(g);
      let bb = null; try { bb = g.getBBox(); } catch (e) { }
      const inner = g.querySelector(tag) || g.firstElementChild;
      const cs = inner ? getComputedStyle(inner) : null;
      const color = cs ? (INSPECT.toHex(cs.fill !== 'none' ? cs.fill : cs.stroke)) : null;
      g.remove();
      if (!bb || (bb.width < 1e-3 && bb.height < 1e-3)) return null;
      return { type: 'leaf', label, str, tag, bb: { x: bb.x, y: bb.y, w: bb.width, h: bb.height, cx: bb.x + bb.width / 2, cy: bb.y + bb.height / 2, a: bb.width * bb.height }, color, order: order++ };
    }
    const roots = [...m.children].map(c => build(c, [])).filter(Boolean);
    m.remove();
    return { vb, defs, roots };
  }
  const leavesOf = n => n.type === 'leaf' ? [n] : n.kids.flatMap(leavesOf);

  /* ---- 2. recognition of facial / character parts from geometry and colour ---- */
  function recognise(leaves, vb, faceLike, animal) {
    const area = vb[2] * vb[3], cx0 = vb[0] + vb[2] / 2, cy0 = vb[1] + vb[3] / 2;
    const named = new Map();
    // the face/head: large, roughly round and close to the centre
    const score = l => l.bb.a * (Math.min(l.bb.w, l.bb.h) / Math.max(l.bb.w, l.bb.h)) * (1 - Math.min(.9, Math.hypot(l.bb.cx - cx0, l.bb.cy - cy0) / Math.max(vb[2], vb[3])));
    const base = faceLike ? leaves.filter(l => l.bb.a > area * .25).sort((a, b) => score(b) - score(a))[0] : null;
    if (!base) return null;
    named.set(base, { key: 'face', folder: 'head' });
    const B = base.bb;
    const rel = l => ({ u: (l.bb.cx - B.x) / B.w, v: (l.bb.cy - B.y) / B.h, sw: l.bb.w / B.w, sh: l.bb.h / B.h, ar: l.bb.w / Math.max(l.bb.h, 1e-6) });
    const rest = leaves.filter(l => l !== base);
    const used = new Set(), pairs = [];
    rest.forEach((a, i) => rest.slice(i + 1).forEach(b => {
      if (used.has(a) || used.has(b)) return;
      const ra = rel(a), rb = rel(b);
      const same = Math.abs(a.bb.w - b.bb.w) / Math.max(a.bb.w, b.bb.w) < .35 && Math.abs(a.bb.h - b.bb.h) / Math.max(a.bb.h, b.bb.h) < .35;
      if (same && a.color === b.color && Math.abs(ra.v - rb.v) < .09 && Math.abs(ra.u + rb.u - 1) < .1 && Math.abs(ra.u - rb.u) > .12) { used.add(a); used.add(b); pairs.push(ra.u < rb.u ? [a, b] : [b, a]); }
    }));
    const red = c => { const x = hue(c); return x && x.s > .35 && (x.h > 330 || x.h < 15); };
    const classify = (r, color, paired) => {
      if (r.sw > .8 && r.sh > .5) return { key: 'shade', folder: 'head' };
      if (isBlue(color) && r.v > .3) return { key: 'tear', folder: 'tears' };
      if (r.v > 1.02) return red(color) ? { key: 'tongue', folder: 'mouth' } : { key: 'body', folder: null };
      if ((r.u < -.02 || r.u > 1.02) && r.v > .45) return { key: 'hand', folder: 'hands' };
      if (r.v < .32 && r.sw >= .6) return animal ? { key: 'ear', folder: 'ears' } : r.v < .15 ? { key: 'top', folder: null } : red(color) ? { key: 'eye', folder: 'eyes' } : { key: 'brow', folder: 'brows' };
      if (r.v < .3 && Math.abs(r.u - .5) > .2 && r.sw < .45 && (animal || paired)) return animal ? { key: 'ear', folder: 'ears' } : r.ar > 1.8 ? { key: 'brow', folder: 'brows' } : { key: 'eye', folder: 'eyes' };
      if (r.v < .12) return { key: 'top', folder: null };
      if (r.sw > .85 && r.sh < .3 && r.v > .4 && r.v < .8) return { key: 'whiskers', folder: null };
      if (isPink(color) && r.v > .48 && r.v < .85 && Math.abs(r.u - .5) > .18) return { key: 'cheek', folder: 'cheeks' };
      if (r.ar > 2 && r.v < .45 && r.sw < .45) return { key: 'brow', folder: 'brows' };
      if (r.v > .16 && r.v < .58 && r.sw < (paired ? .5 : .42) && r.sh < .45) return { key: 'eye', folder: 'eyes' };
      if (!animal && r.v > .2 && r.v < .6 && r.sw >= .5) return { key: 'glasses', folder: null };
      if (Math.abs(r.u - .5) < .12 && r.v >= .4 && r.v < .72 && r.sw < .3) return { key: 'nose', folder: null };
      if (Math.abs(r.u - .5) < .25 && r.v >= .52 && r.v < 1.02) return { key: 'mouth', folder: 'mouth' };
      return null;
    };
    pairs.forEach(([l, r]) => {
      const c = classify(rel(l), l.color, true);
      if (!c || ['nose', 'mouth', 'glasses', 'body', 'whiskers', 'top', 'tongue', 'shade'].includes(c.key)) return;
      named.set(l, { key: c.key, side: 'L', folder: c.folder }); named.set(r, { key: c.key, side: 'R', folder: c.folder });
    });
    rest.forEach(l => { if (named.has(l)) return; const c = classify(rel(l), l.color, false); if (c) named.set(l, c); });
    // a smaller "eye" sitting fully above a bigger eye on the same side is that eye's brow
    rest.forEach(l => {
      const n = named.get(l); if (!n || n.key !== 'eye') return;
      const below = rest.find(o => o !== l && named.has(o) && named.get(o).key === 'eye' && named.get(o).side === n.side && o.bb.y >= l.bb.y + l.bb.h * .85 && Math.abs(o.bb.cx - l.bb.cx) < o.bb.w * .8);
      if (below && l.bb.h < below.bb.h * .95) named.set(l, { key: 'brow', side: n.side, folder: 'brows' });
    });
    // parts drawn inside an already-named part (pupils, teeth, tongue, highlights) belong to it
    // "inside" tolerates small overhangs (a highlight may poke out of the pupil it sits on)
    const inside = (a, b) => { const ix = Math.max(0, Math.min(a.bb.x + a.bb.w, b.bb.x + b.bb.w) - Math.max(a.bb.x, b.bb.x)), iy = Math.max(0, Math.min(a.bb.y + a.bb.h, b.bb.y + b.bb.h) - Math.max(a.bb.y, b.bb.y)); return a.bb.a > 0 && ix * iy / a.bb.a >= .8; };
    rest.forEach(l => {
      const cur = named.get(l);
      const host = rest.filter(h => h !== l && named.has(h) && named.get(h).key !== 'detail' && h.bb.a > l.bb.a && h.bb.a < base.bb.a * .5 && inside(l, h)).sort((a, b) => a.bb.a - b.bb.a)[0];
      if (host && ['eye', 'mouth', 'ear', 'brow', 'cheek', 'hand', 'glasses'].includes(named.get(host).key) && (!cur || cur.key === 'eye')) {
        const hn = named.get(host);
        // inside an eye: dark = pupil, light = highlight
        let sub = null; if (hn.key === 'eye') { const x = hue(l.color); if (x) sub = x.v < .45 ? 'pupil' : x.v > .85 && x.s < .2 ? 'highlight' : null; }
        named.set(l, { key: 'detail', host, folder: hn.folder, side: hn.side, sub });
      }
    });
    // a detail's side follows its host; a lone (unpaired) eye gets its side from where it sits
    rest.forEach(l => { const n = named.get(l); if (n && n.key === 'detail' && !n.side) { const hn = named.get(n.host); if (hn && hn.side) n.side = hn.side; } });
    rest.forEach(l => { const n = named.get(l); if (n && n.key === 'eye' && !n.side) { const u = rel(l).u; if (Math.abs(u - .5) > .12) n.side = u < .5 ? 'L' : 'R'; } });
    rest.forEach(l => { const n = named.get(l); if (n && n.key === 'detail' && !n.side) { const hn = named.get(n.host); if (hn && hn.side) n.side = hn.side; } });
    return { base, named };
  }

  /* ---- 3. build items (groups + shapes) from the analysed structure ---- */
  const KEYS = { shade: 'comp.shade', whiskers: 'comp.whiskers', tongue: 'comp.tongue', top: 'comp.top', face: 'comp.face', ear: 'comp.ear', eye: 'comp.eye', brow: 'comp.brow', nose: 'comp.nose', mouth: 'comp.mouth', cheek: 'comp.cheek', tear: 'comp.tear', hand: 'comp.hand', body: 'comp.body', glasses: 'comp.glasses', detail: 'comp.detail' };
  const FOLDERS = { head: 'comp.head', ears: 'comp.ears', eyes: 'comp.eyes', brows: 'comp.brows', mouth: 'comp.mouthF', cheeks: 'comp.cheeks', tears: 'comp.tears', hands: 'comp.hands', unsorted: 'comp.unsorted' };
  // only the gradients, clips … this shape points to (directly or through another one) travel with it
  function usedDefs(st, str) {
    if (!st.defs || !/#/.test(str)) return '';
    if (!st.defList) { const d = document.createElementNS(NS, 'svg'); d.innerHTML = st.defs; st.defList = [...d.children].flatMap(c => c.tagName.toLowerCase() === 'defs' ? [...c.children] : [c]).map(c => ({ id: c.id, html: c.outerHTML, all: [c.id, ...[...c.querySelectorAll('[id]')].map(e => e.id)].filter(Boolean) })); }
    const need = new Set(); let txt = str;
    for (let more = true; more;) { more = false; st.defList.forEach(d => { if (!need.has(d) && (!d.all.length || d.all.some(i => txt.includes('#' + i + ')') || txt.includes('#' + i + '"')))) { need.add(d); txt += d.html; more = true; } }); }
    return need.size ? '<defs>' + st.defList.filter(d => need.has(d)).map(d => d.html).join('') + '</defs>' : '';
  }
  function leafItem(l, st, src, it, key, arg) {
    const r3 = v => Math.round(v * 1000) / 1000, m = Math.max(st.vb[2], st.vb[3]) * 0.01;
    // zero-width/height parts (straight lines) still need a valid viewBox
    const b = Object.assign({}, l.bb); if (b.w < m) { b.x = b.cx - m / 2; b.w = m; } if (b.h < m) { b.y = b.cy - m / 2; b.h = m; }
    const cx = st.vb[0] + st.vb[2] / 2, cy = st.vb[1] + st.vb[3] / 2;
    const s = (usedDefs(st, l.str) + l.str).replace(/\sxmlns(:\w+)?="[^"]*"/g, '');
    const o = DOC.make({ kind: 'shape', vb: `${r3(b.x)} ${r3(b.y)} ${r3(b.w)} ${r3(b.h)}`, s, x: b.cx - cx, y: b.cy - cy, w: b.w, h: b.h, colors: {}, from: src, order: l.order });
    if (l.label) o.name = l.label; else { o.nameKey = key; if (arg) o.nameArg = arg; }
    return o;
  }
  function folderItem(kids, nameKey, label) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    kids.forEach(k => TF.visualPoints(k).forEach(([x, y]) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }));
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, w = Math.max(x1 - x0, 1e-3), h = Math.max(y1 - y0, 1e-3);
    kids.forEach(k => { k.x -= cx; k.y -= cy; });
    const g = DOC.make({ kind: 'group', x: cx, y: cy, w, h, bw: w, bh: h, children: kids, open: false, order: Math.min(...kids.map(k => k.order ?? 1e9)) });
    if (label) g.name = label; else g.nameKey = nameKey;
    return g;
  }
  const sortByOrder = list => list.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  // render two SVG strings and compare pixels (used to verify that a re-organised tree still looks identical)
  async function pixelDiff(svgA, svgB, size = 96) {
    const load = s => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(new Blob([s], { type: 'image/svg+xml' })); });
    const [a, b] = await Promise.all([load(svgA), load(svgB)]);
    const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(a, 0, 0, size, size); const da = g.getImageData(0, 0, size, size).data;
    g.clearRect(0, 0, size, size); g.drawImage(b, 0, 0, size, size); const db = g.getImageData(0, 0, size, size).data;
    let diff = 0; for (let i = 0; i < da.length; i += 4) { if (Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]) + Math.abs(da[i + 3] - db[i + 3]) > 60) diff++; }
    return diff / (size * size);
  }
  const svgDoc = (vb, body) => `<svg xmlns="${NS}" viewBox="${vb}" width="96" height="96">${body}</svg>`;

  // main entry: returns {ok, group?, recognized, unsorted, total, reason?}
  async function extract(it) {
    if (!it || it.kind === 'group' || it.kind === 'paint') return { ok: false, reason: 'ext.notLeaf' };
    // work on exactly what is drawn (colour map, fill/stroke/filters, warp) so the parts look identical; that look is baked into the parts
    const src = DOC.source(it);
    const s = R.itemMarkup(it).s;
    const st = structure(src.vb, s);
    const leaves = st.roots.flatMap(leavesOf);
    if (leaves.length < 2) return { ok: false, reason: 'ext.single' };
    const meta = it.kind === 'asset' ? AS.meta(it.ref) : null;
    const from = meta ? meta.src : (it.from || 'own');
    const faceLike = it.unit || (meta && meta.kind) ? (it.unit || meta.kind) === 'base' : !meta || meta.cats.some(c => ['faces', 'catsdogs', 'animals', 'people', 'fantasy', 'components', 'body', 'mine'].includes(c));
    const hasLabel = n => !!n.label || (n.type === 'folder' && n.kids.some(hasLabel));
    // a split compound path is not an author-made group: flatten it into its parent unless named structure is used
    const unsplit = n => n.type === 'leaf' ? [n] : n.split && !n.label ? n.kids : [{ ...n, kids: n.kids.flatMap(unsplit) }];
    st.roots = st.roots.flatMap(unsplit);
    const namedStructure = st.roots.some(hasLabel);
    let children = [], recognized = 0, unsorted = 0;
    if (namedStructure) {
      // keep the author's own groups and ids
      const conv = n => n.type === 'leaf' ? leafItem(n, st, from, it, 'comp.part', { n: n.order + 1 }) : folderItem(sortByOrder(n.kids.map(conv)), 'comp.group', n.label);
      children = st.roots.map(conv);
      recognized = leaves.filter(l => l.label).length; unsorted = leaves.length - recognized;
    } else {
      const animal = !!meta && meta.cats.some(c => c === 'catsdogs' || c === 'animals');
      const rec = recognise(leaves, st.vb, faceLike, animal);
      if (rec) {
        const buckets = {}; const top = [];
        leaves.forEach(l => {
          const n = rec.named.get(l);
          let key, arg, folder;
          if (!n) { key = 'comp.part'; arg = { n: l.order + 1 }; folder = 'unsorted'; unsorted++; }
          else {
            recognized++; key = n.key === 'detail' ? 'comp.detailOf' : KEYS[n.key]; folder = n.key === 'face' ? 'head' : n.folder;
            if (n.key === 'detail' && n.sub) { key = 'comp.' + n.sub; if (n.side) { arg = { side: '@side.' + n.side, part: '@' + key }; key = 'comp.sided'; } }
            else if (n.key === 'detail') arg = { of: '@' + (KEYS[rec.named.get(n.host).key] || 'comp.part') };
            else if (n.side) { arg = { side: '@side.' + n.side, part: '@' + key }; key = 'comp.sided'; }
          }
          const o = leafItem(l, st, from, it, key, arg);
          if (n && n.side) o._side = n.side;
          if (folder) (buckets[folder] = buckets[folder] || []).push(o); else top.push(o);
        });
        const headKids = [];
        Object.entries(buckets).forEach(([k, list]) => {
          sortByOrder(list);
          if (k === 'head') { headKids.push(...list); return; }
          // eyes: one sub-folder per side (white, pupil and highlights of the same eye stay together, never mixed with the other eye)
          if (k === 'eyes' && list.some(o => o._side === 'L') && list.some(o => o._side === 'R')) {
            const sides = ['L', 'R'].map(sd => list.filter(o => o._side === sd)), rest = list.filter(o => !o._side);
            const kids = sides.map((l2, i) => { if (l2.length < 2) return l2[0]; const f = folderItem(sortByOrder(l2), 'comp.sided'); f.nameArg = { side: '@side.' + ['L', 'R'][i], part: '@comp.eye' }; return f; });
            list = sortByOrder([...kids, ...rest]);
          }
          const node = list.length > 1 || k === 'unsorted' ? folderItem(list, FOLDERS[k]) : list[0];
          if (k === 'unsorted' || k === 'hands' || k === 'tears') top.push(node); else headKids.push(node);
        });
        if (headKids.length > 1) top.push(folderItem(sortByOrder(headKids), FOLDERS.head)); else top.push(...headKids);
        children = top;
      } else {
        // not recognisable: keep every element, named by colour, in paint order
        children = leaves.map(l => leafItem(l, st, from, it, 'comp.partColor', { n: l.order + 1, c: l.color || '—' }));
        unsorted = leaves.length;
      }
    }
    sortByOrder(children);
    const cx = st.vb[0] + st.vb[2] / 2, cy = st.vb[1] + st.vb[3] / 2;
    const g = DOC.make({ kind: 'group', x: it.x, y: it.y, w: it.w, h: it.h, rot: it.rot, skx: it.skx, sky: it.sky, fx: it.fx, fy: it.fy, px: it.px, py: it.py, op: it.op, bw: st.vb[2], bh: st.vb[3], children, open: true });
    g.name = it.name || (meta ? null : DOC.displayName(it)); if (!g.name) { delete g.name; g.nameKey = 'comp.character'; g.nameArg = { n: meta ? '$' + it.ref : '' }; }
    g.src = { item: JSON.parse(JSON.stringify(Object.assign({}, it, { id: undefined }))), origin: [0, 0], vb: src.vb };
    // verify: the organised tree must look like the original; otherwise fall back to a flat, paint-ordered list
    const orig = svgDoc(src.vb, s);
    const test = c => svgDoc(src.vb, `<g transform="translate(${cx} ${cy})">${c.map(k => R.full(k, 'v')).join('')}</g>`);
    let diff = 0;
    try { diff = await pixelDiff(orig, test(children)); } catch (e) { diff = 0; }
    let flattened = false;
    if (diff > 0.012 && !namedStructure) {
      const flat = [];
      const collect = (n, M) => { if (n.kind === 'group') { const Mi = TF.mul(M, TF.mul(TF.matrix(n), TF.S(n.w / n.bw, n.h / n.bh))); n.children.forEach(c => collect(c, Mi)); } else { const U0 = TF.mul(M, TF.unitMatrix(n)); TF.setFromUnit(n, U0); flat.push(n); } };
      children.forEach(c => collect(c, [1, 0, 0, 1, 0, 0]));
      g.children = sortByOrder(flat); flattened = true;
      try { diff = await pixelDiff(orig, test(g.children)); } catch (e) { }
    }
    const clean = n => { delete n.order; delete n._side; (n.children || []).forEach(clean); };
    clean(g);
    return { ok: true, group: g, recognized, unsorted, total: leaves.length, flattened, diff };
  }
  /* ---- validation: original vs reconstruction, whole image and every extracted part on its own ---- */
  async function rasterize(svg, size) {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })); });
    const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0, size, size); URL.revokeObjectURL(img.src); return g.getImageData(0, 0, size, size);
  }
  // ofImage: share of pixels that clearly differ; ofShape: average colour error over the part's own pixels
  // (anti-aliased edges only contribute their small real error, so thin parts are not over-penalised)
  function compare(a, b) {
    let n = 0, cov = 0, err = 0; const da = a.data, db = b.data;
    for (let i = 0; i < da.length; i += 4) {
      if (da[i + 3] > 8 || db[i + 3] > 8) cov++;
      const d = Math.max(Math.abs(da[i] - db[i]), Math.abs(da[i + 1] - db[i + 1]), Math.abs(da[i + 2] - db[i + 2]), Math.abs(da[i + 3] - db[i + 3]));
      err += d / 255; if (Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]) + Math.abs(da[i + 3] - db[i + 3]) > 60) n++;
    }
    return { px: n, ofImage: n / (da.length / 4), ofShape: err / Math.max(cov, da.length / 4 * .004) }; // tiny slivers: floor the area so a 1-px edge does not read as 100 %
  }
  async function validate(g, size = 192) {
    if (!g || !g.src) return null;
    const it = g.src.item, { vb, s } = R.itemMarkup(it), v = vb.split(/[\s,]+/).map(Number);
    const cx = v[0] + v[2] / 2, cy = v[1] + v[3] / 2;
    const doc = body => `<svg xmlns="${NS}" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${vb}" width="${size}" height="${size}">${body}</svg>`;
    const rebuilt = kids => doc(`<g transform="translate(${cx} ${cy})">${kids.map(k => R.full(k, 'vv')).join('')}</g>`);
    // the group may have been moved/scaled since: compare in its own content space (bw × bh = original viewBox)
    const kids = JSON.parse(JSON.stringify(g.children));
    const A = await rasterize(doc(s), size), B = await rasterize(rebuilt(kids), size);
    const whole = compare(A, B);
    // heat map: original faded, differing pixels red
    const hm = document.createElement('canvas'); hm.width = hm.height = size; const hg = hm.getContext('2d'); const out = hg.createImageData(size, size);
    for (let i = 0; i < A.data.length; i += 4) {
      const d = Math.abs(A.data[i] - B.data[i]) + Math.abs(A.data[i + 1] - B.data[i + 1]) + Math.abs(A.data[i + 2] - B.data[i + 2]) + Math.abs(A.data[i + 3] - B.data[i + 3]) > 60;
      const a = A.data[i + 3] / 255; const l = (A.data[i] + A.data[i + 1] + A.data[i + 2]) / 3;
      if (d) { out.data[i] = 230; out.data[i + 1] = 40; out.data[i + 2] = 60; out.data[i + 3] = 255; }
      else { out.data[i] = out.data[i + 1] = out.data[i + 2] = 255 - (255 - l) * .35; out.data[i + 3] = a * 255; }
    }
    hg.putImageData(out, 0, 0);
    // each part alone: the part's own source markup in the original viewBox vs the part rendered through the extracted tree
    const leaves = []; const walk = (n, path) => n.kind === 'group' ? n.children.forEach(c => walk(c, [...path, n])) : leaves.push({ n, path });
    kids.forEach(k => walk(k, []));
    const parts = [];
    for (const { n } of leaves) {
      const only = JSON.parse(JSON.stringify(kids)); const hideOthers = x => { if (x.kind === 'group') x.children.forEach(hideOthers); else if (x.id !== n.id) x.hide = true; }; only.forEach(hideOthers);
      const P = await rasterize(doc(n.s), size), Q = await rasterize(rebuilt(only), size);
      const c = compare(P, Q);
      parts.push({ id: n.id, name: DOC.displayName(n), diff: c.ofShape, px: c.px });
    }
    const worst = parts.reduce((m, p) => Math.max(m, p.diff), 0);
    const res = { size, whole: whole.ofImage, wholeShape: whole.ofShape, parts, worst, ok: whole.ofImage <= .012 && worst <= .05, original: doc(s), rebuilt: rebuilt(kids), heat: hm.toDataURL() };
    g.check = { whole: Math.round(whole.ofImage * 1e4) / 1e4, worst: Math.round(worst * 1e4) / 1e4, ok: res.ok };
    return res;
  }
  async function extractSelected() {
    const it = DOC.selected()[0];
    if (!it || DOC.isLocked(it)) return;
    const r = await extract(it);
    if (!r.ok) { U.toast(T(r.reason)); return r; }
    if (it.er) DOC.walk(i => { if (i.kind !== 'group') i.er = JSON.parse(JSON.stringify(it.er)); }, [r.group]); // what was erased stays erased on every part
    DOC.replace(it.id, [r.group]);
    DOC.fitAncestors(r.group.id);
    DOC.select([r.group.id]); DOC.commit(); DOC.emit('all');
    // validate the result against the original right away (whole image + every part); the result shows in the inspector
    if (!it.er) try { const v = await validate(DOC.find(r.group.id)); r.check = v && v.ok; } catch (e) { }
    DOC.emit('all');
    U.toast(T(r.flattened ? 'ext.doneFlat' : r.unsorted ? 'ext.donePartial' : 'ext.done', { n: r.total, r: r.recognized, u: r.unsorted }), 4200);
    return r;
  }
  // put the original, untouched source back in place of an extracted group
  function restore(g) {
    if (!g || !g.src) return;
    const o = Object.assign({}, g.src.item, { id: U.uid() });
    const [ox, oy] = g.src.origin || [0, 0];
    const vb = g.src.vb.split(/[\s,]+/).map(Number);
    const Ug = TF.mul(TF.mul(TF.matrix(g), TF.S(g.w / g.bw, g.h / g.bh)), TF.mul(TF.T(ox, oy), TF.S(vb[2], vb[3])));
    const keep = { px: o.px, py: o.py, warp: o.warp, persp: o.persp };
    TF.setFromUnit(o, Ug); Object.assign(o, keep);
    DOC.replace(g.id, [o]); DOC.select([o.id]); DOC.commit(); DOC.emit('all');
    U.toast(T('ext.restored'));
  }
  // flatten selected siblings into one editable shape (exact look)
  const paintIn = s => { let n = false; DOC.walk(i => { if (i.kind === 'paint') n = true; }, s); return n; };
  function merge() {
    const s = DOC.selected().filter(i => !DOC.isLocked(i));
    if (s.length < 2) { U.toast(T('toast.need2')); return; }
    if (s.every(i => i.kind === 'paint')) return PAINT.mergeLayers(s); if (paintIn(s)) { U.toast(T('pt.mixMerge'), 4200); return; }
    const p = DOC.parentOf(s[0].id); if (s.some(i => DOC.parentOf(i.id) !== p)) { U.toast(T('toast.sameParent')); return; }
    const l = DOC.listOf(p), ordered = [...s].sort((a, b) => l.indexOf(a) - l.indexOf(b));
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    ordered.forEach(it => TF.visualPoints(it).forEach(([x, y]) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }));
    const pfx = 'mg' + U.uid();
    const body = ordered.map(i => R.full(i, pfx)).join('');
    const o = DOC.make({ kind: 'shape', nameKey: 'comp.merged', vb: `${U.r2(x0)} ${U.r2(y0)} ${U.r2(x1 - x0)} ${U.r2(y1 - y0)}`, s: body, x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0, from: ordered.map(i => i.from || (i.ref && (AS.meta(i.ref) || {}).src)).find(Boolean) });
    const at = l.indexOf(ordered[ordered.length - 1]);
    l.splice(at + 1, 0, o);
    ordered.forEach(i => DOC.detach(i.id));
    if (p) DOC.fitAncestors(o.id);
    DOC.select([o.id]); DOC.commit(); DOC.emit('all');
  }
  /* boolean path operations through paper.js (vector in, vector out) */
  let paperReady = false;
  function pathOp(op) {
    const s = DOC.selected().filter(i => !DOC.isLocked(i));
    if (s.length < 2) { U.toast(T('toast.need2')); return; } if (paintIn(s)) { U.toast(T('pt.noPath')); return; }
    const p = DOC.parentOf(s[0].id); if (s.some(i => DOC.parentOf(i.id) !== p)) { U.toast(T('toast.sameParent')); return; }
    if (typeof paper === 'undefined') { U.toast(T('toast.noPaper')); return; }
    if (!paperReady) { paper.setup(new paper.Size(1, 1)); paperReady = true; }
    const l = DOC.listOf(p), ordered = [...s].sort((a, b) => l.indexOf(a) - l.indexOf(b));
    const toItem = it => paper.PathItem.create(R.pathOf(it));
    const paths = ordered.map(toItem);
    let res;
    if (op === 'subtract') { res = paths[0]; for (const q of paths.slice(1)) res = res.subtract(q, { insert: false }); }
    else { res = paths[0]; for (const q of paths.slice(1)) res = res[op === 'union' ? 'unite' : op === 'intersect' ? 'intersect' : 'exclude'](q, { insert: false }); }
    const d = res.pathData;
    paths.forEach(q => q.remove && q.remove());
    if (!d || !res.bounds || res.bounds.width < 1e-3) { U.toast(T('toast.opEmpty')); return; }
    const b = res.bounds;
    const fill = (DOC.colorsFor(ordered[0])[0]) || '#ffc53d';
    const o = DOC.make({ kind: 'shape', nameKey: 'comp.op.' + op, vb: `${U.r2(b.x)} ${U.r2(b.y)} ${U.r2(b.width)} ${U.r2(b.height)}`, s: `<path d="${d}" fill="${fill}" fill-rule="nonzero"/>`, x: b.center.x, y: b.center.y, w: b.width, h: b.height, from: ordered[0].from || (ordered[0].ref && (AS.meta(ordered[0].ref) || {}).src) });
    const at = l.indexOf(ordered[ordered.length - 1]);
    l.splice(at + 1, 0, o); ordered.forEach(i => DOC.detach(i.id));
    if (p) DOC.fitAncestors(o.id);
    DOC.select([o.id]); DOC.commit(); DOC.emit('all');
  }
  // clipping / mask: the top-most selected item shapes the others (non-destructive group)
  function clipWith(type) {
    const s = DOC.selected().filter(i => !DOC.isLocked(i));
    if (s.length < 2) { U.toast(T('toast.need2')); return; }
    const p = DOC.parentOf(s[0].id); if (s.some(i => DOC.parentOf(i.id) !== p)) { U.toast(T('toast.sameParent')); return; }
    const l = DOC.listOf(p), top = [...s].sort((a, b) => l.indexOf(b) - l.indexOf(a))[0];
    if (paintIn([top])) { U.toast(T('pt.noClip'), 4200); return; }
    const g = DOC.group(type === 'mask' ? 'layer.maskGroup' : 'layer.clipGroup');
    if (!g) return;
    g.clip = { id: top.id, type };
    DOC.commit(); DOC.emit('all');
  }
  function release(g) { if (!g || !g.clip) return; delete g.clip; DOC.commit(); DOC.emit('all'); }
  return { extract, extractSelected, restore, merge, pathOp, clipWith, release, structure, recognise, pixelDiff, validate };
})();
