/* ===== Document model: a tree of items (assets, shapes, groups/folders) with snapshot history ===== */
const DOC = (() => {
  const W = 512, H = 512;
  let items = [];             // root list, bottom -> top
  let sel = [];               // selected ids (any depth)
  const listeners = new Set();
  // one failing listener must not stop the others (the document itself is already updated)
  const emit = (what = 'all') => listeners.forEach(f => { try { f(what); } catch (e) { console.error(e); if (typeof SAFE !== 'undefined') SAFE.report(e, 'listener'); } });

  /* ---- history ---- */
  // `pic`: the paint-layer pictures each step points to, so their tiles live exactly as long as a step needs them
  const hist = { stack: [], pic: [], i: -1, max: 120 };
  const pictures = () => { const l = []; walk(i => { if (i.kind === 'paint') l.push(i.v); }); return l; };
  function commit() {
    const s = JSON.stringify(items);
    if (hist.stack[hist.i] === s) return;
    hist.stack.length = hist.pic.length = hist.i + 1; hist.stack.push(s); hist.pic.push(pictures());
    while (hist.stack.length > hist.max || (hist.stack.length > 8 && hist.stack.length * s.length > 6e7) || (hist.stack.length > 6 && hist.pic[hist.i + 1] && hist.pic[hist.i + 1].length && PAINT.heavy(hist.pic))) { hist.stack.shift(); hist.pic.shift(); hist.i--; } // steps and memory are both bounded
    hist.i = hist.stack.length - 1; emit('commit');
  }
  function restore(s) { items = JSON.parse(s); sel = sel.filter(id => find(id)); emit('all'); }
  const undo = () => { if (hist.i > 0) { hist.i--; restore(hist.stack[hist.i]); emit('commit'); } };
  const redo = () => { if (hist.i < hist.stack.length - 1) { hist.i++; restore(hist.stack[hist.i]); emit('commit'); } };

  /* ---- tree helpers ---- */
  function walk(fn, list = items, parent = null, depth = 0) {
    for (let i = 0; i < list.length; i++) { const it = list[i]; if (fn(it, parent, depth, i) === false) return false; if (it.kind === 'group' && walk(fn, it.children, it, depth + 1) === false) return false; }
  }
  function find(id) { let r = null; walk(it => { if (it.id === id) { r = it; return false; } }); return r; }
  function parentOf(id) { let r = null; walk((it, p) => { if (it.id === id) { r = p; return false; } }); return r; }
  const listOf = p => p ? p.children : items;
  function ancestors(id) { const out = []; let p = parentOf(id); while (p) { out.unshift(p); p = parentOf(p.id); } return out; }
  // matrix from an item's parent content space to the document
  function parentMatrix(it) {
    let M = [1, 0, 0, 1, 0, 0];
    for (const g of ancestors(it.id)) M = TF.mul(M, TF.mul(TF.matrix(g), TF.S(g.w / g.bw, g.h / g.bh)));
    return M;
  }
  const contentMatrix = g => TF.mul(parentMatrix(g), TF.mul(TF.matrix(g), TF.S(g.w / g.bw, g.h / g.bh)));
  function worldPoints(it) { const P = parentMatrix(it); return TF.visualPoints(it).map(([x, y]) => TF.ap(P, x, y)); }
  const selected = () => sel.map(find).filter(Boolean);
  const isLocked = it => !!it && (it.lock || ancestors(it.id).some(a => a.lock));
  const isHidden = it => !!it && (it.hide || ancestors(it.id).some(a => a.hide));

  /* ---- content ---- */
  function source(it) {
    if (it.kind === 'shape') return it.geo ? { vb: it.vb, s: TF.geoMarkup(it.geo) } : { vb: it.vb, s: it.s };
    if (it.kind === 'paint') return { vb: `0 0 ${it.pw} ${it.ph}`, s: PAINT.markup(Object.assign({}, it, { w: it.pw, h: it.ph })).replace('<image', `<image transform="translate(${it.pw / 2} ${it.ph / 2})"`) };
    const a = AS.get(it.ref);
    return a || { vb: '0 0 36 36', s: '<rect width="36" height="36" fill="#eee"/><path d="M8 8l20 20M28 8 8 28" stroke="#c33" stroke-width="2"/>' };
  }
  function displayName(it) {
    if (it.name) return it.name;
    if (it.nameKey) { const a = it.nameArg ? Object.fromEntries(Object.entries(it.nameArg).map(([k, v]) => [k, typeof v === 'string' && v[0] === '@' ? I18N.T(v.slice(1)) : typeof v === 'string' && v[0] === '$' ? (AS.meta(v.slice(1)) ? AS.label(AS.meta(v.slice(1))) : '') : v])) : null; return I18N.T(it.nameKey, a); }
    if (it.kind === 'group') return I18N.T('layer.group', { n: it.children.length });
    if (it.kind === 'shape') return I18N.T('layer.shape'); if (it.kind === 'paint') return I18N.T('pt.layer', { n: '' }).trim();
    const m = AS.meta(it.ref); return m ? AS.label(m) : it.ref;
  }
  const colorsFor = it => it.kind === 'group' ? [] : U.colorsOf(source(it).s);

  /* ---- geometry ---- */
  const corners = it => TF.corners(it);
  function aabb(list) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    list.forEach(it => worldPoints(it).forEach(([x, y]) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }));
    if (!isFinite(x0)) { x0 = y0 = x1 = y1 = 0; }
    return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
  }
  // apply a document-space affine G to an item (exact, through unit matrices)
  function applyWorld(it, G, base) {
    const P = parentMatrix(it), Pi = TF.inv(P);
    const U0 = base ? TF.unitMatrix(base) : TF.unitMatrix(it);
    const keep = { px: it.px, py: it.py };
    TF.setFromUnit(it, TF.mul(Pi, TF.mul(G, TF.mul(P, U0))));
    Object.assign(it, keep);
  }
  function moveWorld(it, dx, dy, base) {
    const P = parentMatrix(it), Li = TF.inv([P[0], P[1], P[2], P[3], 0, 0]);
    const [lx, ly] = TF.ap(Li, dx, dy); const b = base || it;
    it.x = b.x + lx; it.y = b.y + ly;
  }
  // re-fit a group's box to its children (keeps everything visually in place)
  function fitGroup(g) {
    if (!g || g.kind !== 'group') return;
    if (!g.children.length) { g.bw = g.bh = 1; g.w = Math.max(1, g.w); return; }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    g.children.forEach(c => TF.visualPoints(c).forEach(([x, y]) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }));
    const cw = Math.max(x1 - x0, 1e-3), ch = Math.max(y1 - y0, 1e-3), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    if (Math.abs(cx) < 1e-6 && Math.abs(cy) < 1e-6 && Math.abs(cw - g.bw) < 1e-6 && Math.abs(ch - g.bh) < 1e-6) return;
    const sx = g.w / g.bw, sy = g.h / g.bh;
    const [ox, oy] = TF.ap(TF.matrix(g), cx * sx, cy * sy);
    g.children.forEach(c => { c.x -= cx; c.y -= cy; });
    if (g.src && g.src.origin) { g.src.origin[0] -= cx; g.src.origin[1] -= cy; }
    g.x = ox; g.y = oy; g.w = cw * sx; g.h = ch * sy; g.bw = cw; g.bh = ch;
  }
  function fitAncestors(id) { ancestors(id).reverse().forEach(fitGroup); }

  /* ---- operations ---- */
  function make(props) {
    return Object.assign({ id: U.uid(), kind: 'asset', x: W / 2, y: H / 2, w: 160, h: 160, rot: 0, skx: 0, sky: 0, px: 0, py: 0, fx: 1, fy: 1, op: 1, lock: false, hide: false, colors: {}, warp: null, persp: null }, props);
  }
  function addAsset(ref, x, y, size = 170) {
    const a = AS.get(ref); if (!a) return null;
    const vb = a.vb.split(/\s+/).map(Number), ar = vb[2] / vb[3];
    const it = make({ ref, x, y, w: ar >= 1 ? size : size * ar, h: ar >= 1 ? size / ar : size });
    items.push(it); sel = [it.id]; commit(); emit('all'); return it;
  }
  function addShape(props) { const it = make(Object.assign({ kind: 'shape' }, props)); items.push(it); sel = [it.id]; commit(); emit('all'); return it; }
  function insertAt(parent, index, list) { listOf(parent).splice(index, 0, ...list); }
  function select(ids) { sel = ids.filter(id => find(id)); emit('sel'); }
  function toggleSel(id) { sel = sel.includes(id) ? sel.filter(i => i !== id) : [...sel, id]; emit('sel'); }
  function selectAll() {
    // select all siblings in the current context (inside the entered group, or the root)
    const p = sel.length ? parentOf(sel[0]) : null;
    sel = listOf(p).filter(i => !i.lock && !i.hide).map(i => i.id); emit('sel');
  }
  function update(id, patch, doCommit = true) { const it = find(id); if (!it) return; Object.assign(it, patch); emit('items'); if (doCommit) commit(); }
  function detach(id) { const p = parentOf(id), l = listOf(p), i = l.findIndex(x => x.id === id); if (i >= 0) l.splice(i, 1); return { p, i }; }
  function remove(ids = sel) {
    const parents = new Set();
    ids.forEach(id => { const p = parentOf(id); if (find(id)) { detach(id); if (p) parents.add(p.id); } });
    parents.forEach(pid => { const g = find(pid); if (g) { fitGroup(g); fitAncestors(pid); } });
    sel = sel.filter(i => find(i)); commit(); emit('all');
  }
  function cloneItem(it, dx = 16, dy = 16) {
    const c = JSON.parse(JSON.stringify(it));
    const reid = n => { n.id = U.uid(); (n.children || []).forEach(reid); };
    reid(c); c.x += dx; c.y += dy; c.lock = false; return c;
  }
  function duplicate() {
    const s = selected(); if (!s.length) return;
    const out = [];
    s.forEach(it => { const p = parentOf(it.id), l = listOf(p), c = cloneItem(it); l.splice(l.indexOf(it) + 1, 0, c); out.push(c.id); if (p) fitAncestors(c.id); });
    sel = out; commit(); emit('all');
  }
  let clip = null;
  function copy() {
    const s = selected(); if (!s.length) return;
    // copy in document space so paste works at the root
    const flat = s.map(it => { const c = JSON.parse(JSON.stringify(it)); const P = parentMatrix(it); TF.setFromUnit(c, TF.mul(P, TF.unitMatrix(it))); c.px = it.px; c.py = it.py; return c; });
    clip = JSON.stringify(flat); U.toast(I18N.T('toast.copied', { n: s.length }));
  }
  function paste() {
    if (!clip) return;
    const list = JSON.parse(clip).map(it => cloneItem(it, 24, 24));
    items.push(...list); sel = list.map(i => i.id); clip = JSON.stringify(list); commit(); emit('all');
  }
  function reorder(dir) {
    const groups = new Map();
    sel.forEach(id => { const p = parentOf(id); const k = p ? p.id : '_root'; if (!groups.has(k)) groups.set(k, p); });
    const ids = new Set(sel);
    groups.forEach(p => {
      const l = listOf(p);
      if (dir === 'top' || dir === 'bottom') { const mv = l.filter(i => ids.has(i.id)), rest = l.filter(i => !ids.has(i.id)); l.splice(0, l.length, ...(dir === 'top' ? [...rest, ...mv] : [...mv, ...rest])); }
      else if (dir > 0) { for (let i = l.length - 2; i >= 0; i--) if (ids.has(l[i].id) && !ids.has(l[i + 1].id)) [l[i], l[i + 1]] = [l[i + 1], l[i]]; }
      else { for (let i = 1; i < l.length; i++) if (ids.has(l[i].id) && !ids.has(l[i - 1].id)) [l[i], l[i - 1]] = [l[i - 1], l[i]]; }
    });
    commit(); emit('all');
  }
  // move an item into a new parent at an index, keeping its look (exact)
  function reparent(id, newParentId, index) {
    const it = find(id); if (!it) return false;
    const np = newParentId ? find(newParentId) : null;
    if (np && (np.id === id || ancestors(np.id).some(a => a.id === id))) return false; // no cycles
    const P0 = parentMatrix(it), U0 = TF.unitMatrix(it), keep = { px: it.px, py: it.py };
    const oldParent = parentOf(id);
    const { p, i } = detach(id);
    const l = listOf(np);
    let idx = index == null ? l.length : index;
    if (p === np && i < idx) idx--;
    l.splice(U.clamp(idx, 0, l.length), 0, it);
    const P1 = np ? contentMatrix(np) : [1, 0, 0, 1, 0, 0];
    TF.setFromUnit(it, TF.mul(TF.inv(P1), TF.mul(P0, U0))); Object.assign(it, keep);
    if (oldParent && find(oldParent.id)) { fitGroup(oldParent); fitAncestors(oldParent.id); }
    if (np) { fitGroup(np); fitAncestors(np.id); }
    return true;
  }
  function moveTo(id, parentId, index) { if (reparent(id, parentId, index)) { commit(); emit('all'); } }
  function flip(axis) {
    selected().forEach(it => { if (isLocked(it)) return; if (axis === 'h') it.fx *= -1; else it.fy *= -1; });
    commit(); emit('items');
  }
  // group siblings (or create a folder). Items from different parents are moved into the first one's parent.
  function group(name) {
    const s = selected().filter(i => !isLocked(i)); if (!s.length) return null;
    const p = parentOf(s[0].id);
    const l = listOf(p);
    const sorted = [...s].sort((a, b) => { const pa = parentOf(a.id), pb = parentOf(b.id); return (pa === p ? l.indexOf(a) : 1e9) - (pb === p ? l.indexOf(b) : 1e9); });
    const pc = p ? contentMatrix(p) : [1, 0, 0, 1, 0, 0], pci = TF.inv(pc);
    // bounds of the items in the target parent's space
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    sorted.forEach(it => { const M = TF.mul(pci, parentMatrix(it)); TF.visualPoints(it).forEach(([x, y]) => { const [a, b] = TF.ap(M, x, y); x0 = Math.min(x0, a); y0 = Math.min(y0, b); x1 = Math.max(x1, a); y1 = Math.max(y1, b); }); });
    const g = make({ kind: 'group', x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: Math.max(x1 - x0, 1), h: Math.max(y1 - y0, 1), bw: Math.max(x1 - x0, 1), bh: Math.max(y1 - y0, 1), children: [], open: true });
    if (name) g.nameKey = name;
    const at = Math.max(-1, ...sorted.filter(i => parentOf(i.id) === p).map(i => l.indexOf(i))) + 1;
    l.splice(at, 0, g);
    sorted.forEach(it => reparent(it.id, g.id));
    fitGroup(g); if (p) fitAncestors(g.id);
    sel = [g.id]; commit(); emit('all'); return g;
  }
  function newFolder() {
    if (sel.length) return group('layer.folder');
    const g = make({ kind: 'group', nameKey: 'layer.folder', w: 1, h: 1, bw: 1, bh: 1, children: [], open: true });
    items.push(g); sel = [g.id]; commit(); emit('all'); return g;
  }
  function ungroup() {
    const out = [];
    selected().filter(g => g.kind === 'group' && !isLocked(g)).forEach(g => {
      const p = parentOf(g.id), l = listOf(p);
      let at = l.indexOf(g);
      [...g.children].forEach(c => { reparent(c.id, p ? p.id : null, ++at); out.push(c.id); });
      detach(g.id);
      if (p) { fitGroup(p); fitAncestors(p.id); }
    });
    if (out.length) { sel = out; commit(); emit('all'); }
  }
  function setItems(list, keepHistory) { items = list; sel = []; if (!keepHistory) { hist.stack = []; hist.pic = []; hist.i = -1; } commit(); emit('all'); }
  // replace one item by a list in the same place
  function replace(id, list) { const p = parentOf(id), l = listOf(p), i = l.findIndex(x => x.id === id); if (i < 0) return; l.splice(i, 1, ...list); }
  return {
    W, H, get items() { return items; }, get sel() { return sel; }, selected, find, parentOf, listOf, ancestors, walk,
    parentMatrix, contentMatrix, worldPoints, isLocked, isHidden, applyWorld, moveWorld, fitGroup, fitAncestors,
    on: f => listeners.add(f), emit, commit, undo, redo, canUndo: () => hist.i > 0, canRedo: () => hist.i < hist.stack.length - 1,
    pictureRefs: () => [...new Set([...hist.pic.flat(), ...pictures()])],
    source, displayName, colorsFor, corners, aabb,
    make, addAsset, addShape, insertAt, select, toggleSel, selectAll, update, remove, duplicate, copy, paste, reorder, reparent, moveTo, flip, group, newFolder, ungroup, setItems, replace, detach,
    hasClip: () => !!clip
  };
})();
