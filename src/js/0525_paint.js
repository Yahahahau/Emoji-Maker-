/* ===== PAINT: brushes inside the document =====
   A paint layer is an item like any other: { kind:'paint', pw, ph, v }, so it moves, groups, hides, locks, fades and stacks with
   vector items. `v` names an immutable picture version. A version is a list of 128 px tiles and shares every tile that did
   not change with the version before it, which is what undo, copies and saving work from.
   While a brush is in the hand its layer is shown by a <canvas> between two halves of the vector stage ("session");
   the rest of the document is neither redrawn nor turned into pixels. Vector brushes make ordinary path items. */
const PAINT = (() => {
  const NS = 'http://www.w3.org/2000/svg', TS = 128, coarse = matchMedia('(pointer:coarse)').matches, { esc } = U, B = BRUSH;
  const TOOLS = { brush: 'brush', erase: 'erase', smudge: 'smudge' }, isTool = t => t in TOOLS;
  const stats = { strokes: 0, frames: 0, ms: 0, max: 0, lat: 0, latN: 0, samples: 0, merged: 0, predicted: 0, dabs: 0, px: 0, slow: 0 };
  const seen = { pen: false, pressure: false, tilt: false, twist: false, merged: 'getCoalescedEvents' in PointerEvent.prototype, predicted: 'getPredictedEvents' in PointerEvent.prototype, touches: 0 };

  /* ================= versions ================= */
  const VER = new Map(); let blank = null;
  const newV = (w, h, tiles) => { const id = 'p' + U.uid(); VER.set(id, { w, h, tiles, url: null }); return id; };
  const emptyTile = (d) => { for (let i = 3; i < d.length; i += 4) if (d[i]) return false; return true; };
  function cutTile(L, w, h, tx, ty) { const x0 = tx * TS, y0 = ty * TS, n = Math.min(TS, w - x0), m = Math.min(TS, h - y0), d = new Uint8ClampedArray(n * m * 4); for (let y = 0; y < m; y++) d.set(L.subarray(((y0 + y) * w + x0) * 4, ((y0 + y) * w + x0 + n) * 4), y * n * 4); return emptyTile(d) ? null : d; }
  const same = (a, b) => { if (!a || !b || a.length !== b.length) return a === b; const p = new Uint32Array(a.buffer), q = new Uint32Array(b.buffer); for (let i = 0; i < p.length; i++) if (p[i] !== q[i]) return false; return true; };
  // a new version after `rect` of the layer changed; a tile that came out the same is shared, not stored twice
  function derive(from, L, w, h, r) { const o = VER.get(from), cols = Math.ceil(w / TS), t = o ? o.tiles.slice() : new Array(cols * Math.ceil(h / TS)).fill(null); for (let ty = Math.floor(r[1] / TS); ty * TS < r[3]; ty++) for (let tx = Math.floor(r[0] / TS); tx * TS < r[2]; tx++) { const k = ty * cols + tx, d = cutTile(L, w, h, tx, ty); if (!same(d, t[k])) t[k] = d; } return newV(w, h, t); }
  function pour(V, L, old) { const cols = Math.ceil(V.w / TS), r = [1e9, 1e9, 0, 0]; V.tiles.forEach((d, i) => { if (old && old[i] === d) return; const x0 = i % cols * TS, y0 = (i / cols | 0) * TS, n = Math.min(TS, V.w - x0), m = Math.min(TS, V.h - y0); for (let y = 0; y < m; y++) { const at = ((y0 + y) * V.w + x0) * 4; if (d) L.set(d.subarray(y * n * 4, (y + 1) * n * 4), at); else L.fill(0, at, at + n * 4); } r[0] = Math.min(r[0], x0); r[1] = Math.min(r[1], y0); r[2] = Math.max(r[2], x0 + n); r[3] = Math.max(r[3], y0 + m); }); return r[2] ? r : null; }
  function canvasOf(id) { const V = VER.get(id); if (!V || !V.tiles) return null; const c = document.createElement('canvas'); c.width = V.w; c.height = V.h; const g = c.getContext('2d'), cols = Math.ceil(V.w / TS); V.tiles.forEach((d, i) => { if (!d) return; const x0 = i % cols * TS, y0 = (i / cols | 0) * TS; g.putImageData(new ImageData(d, Math.min(TS, V.w - x0), Math.min(TS, V.h - y0)), x0, y0); }); return c; }
  const free = c => { c.width = c.height = 0; }; // Safari keeps canvas memory until the size is zero
  const isEmpty = id => { const V = VER.get(id); return !V || !V.tiles || V.tiles.every(t => !t); };
  async function blobOf(id) { const V = VER.get(id); if (!V) return null; if (V.blob) return V.blob; if (V.job) return V.job; if (V.wait) await V.wait; if (!V.tiles) return null; return V.job = new Promise(ok => { const c = canvasOf(id); c.toBlob(b => { free(c); V.blob = b; V.job = null; ok(b); }, 'image/png'); }); }
  // a picture address for <image>; made in the background, elements waiting for it are filled in when it is ready
  function url(id) { const V = VER.get(id); if (!V) return ''; if (V.url) return V.url; if (!V.uj) V.uj = blobOf(id).then(b => { if (!b || !VER.has(id)) return; V.url = URL.createObjectURL(b); document.querySelectorAll(`image[data-pv="${id}"]`).forEach(e => e.setAttribute('href', V.url)); }); return ''; }
  const dataURLs = new Map(); const toData = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); });
  // needed before an SVG file is written: pictures as text
  async function prepare(items = DOC.items) { dataURLs.clear(); const l = []; DOC.walk(i => { if (i.kind === 'paint') l.push(i.v); }, items); for (const v of new Set(l)) { if (isEmpty(v) && !(VER.get(v) || {}).wait) continue; const b = await blobOf(v); if (b) dataURLs.set(v, await toData(b)); } }
  async function fromPNG(blobOrUrl, w, h) { const own = typeof blobOrUrl !== 'string', u = own ? URL.createObjectURL(blobOrUrl) : blobOrUrl, im = new Image(); try { await new Promise((ok, no) => { im.onload = ok; im.onerror = () => no(new Error('png')); im.src = u; }); const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, w, h); const L = g.getImageData(0, 0, w, h).data; free(c); const t = []; for (let y = 0; y * TS < h; y++) for (let x = 0; x * TS < w; x++) t.push(cutTile(L, w, h, x, y)); return t; } finally { if (own) URL.revokeObjectURL(u); } }

  /* ---- keeping pictures between visits: a database of their own (names → PNG), never localStorage ---- */
  let db = null; const dbReady = new Promise(ok => { try { if (!PLATFORM.idb) return ok(null); const q = PLATFORM.idb.open('svg-emoji-maker-paint', 1); q.onupgradeneeded = () => q.result.createObjectStore('px'); q.onsuccess = () => { db = q.result; db.onversionchange = () => { db.close(); db = null; }; ok(db); }; q.onerror = q.onblocked = () => ok(null); setTimeout(() => ok(null), 3000); } catch (e) { ok(null); } });
  const tx = (m, f) => new Promise((ok, no) => { if (!db) return ok(undefined); try { const t = db.transaction('px', m), q = f(t.objectStore('px')); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error); } catch (e) { no(e); } });
  const kept = new Set();
  async function persist() { await dbReady; const l = new Set(); DOC.walk(i => { if (i.kind === 'paint') l.add(i.v); }); if (!l.size) return true; if (!db) { if (PLATFORM.persistent && !persist.told) { persist.told = true; U.toast(T('pt.noStore'), 6000); } return false; } for (const v of l) if (!kept.has(v) && VER.has(v)) { const V = VER.get(v), b = await blobOf(v); if (!b) continue; try { await tx('readwrite', s => s.put({ w: V.w, h: V.h, png: b }, v)); kept.add(v); } catch (e) { SAFE.report(e, 'paint-save'); return false; } } return true; }
  const persistSoon = U.debounce(persist, 500);
  // versions a loaded document mentions: known ones stay, others are read from the file or the database
  function need(v, w, h, png) { if (VER.has(v)) return; const V = { w, h, tiles: null, url: null }; VER.set(v, V); V.wait = (async () => { try { if (png) V.tiles = await fromPNG(png, w, h); else { await dbReady; const r = await tx('readonly', s => s.get(v)); if (r) { kept.add(v); V.blob = r.png instanceof Blob ? r.png : new Blob([r.png], { type: 'image/png' }); V.tiles = await fromPNG(V.blob, w, h); } } } catch (e) { } if (!V.tiles) { V.tiles = new Array(Math.ceil(w / TS) * Math.ceil(h / TS)).fill(null); V.lost = true; if (!need.told) { need.told = true; setTimeout(() => U.toast(T('pt.lost'), 6000), 900); } } V.wait = null; url(v); LOD.stale(); if (ses && ses.v === v) reload(); })(); }
  function adopt(items, packed) { DOC.walk(i => { if (i.kind === 'paint') { const p = packed && packed[i.v]; need(i.v, i.pw, i.ph, p && p.png); } }, items); }
  async function pack(items = DOC.items) { const o = {}; await prepare(items); DOC.walk(i => { if (i.kind === 'paint') o[i.v] = { w: i.pw, h: i.ph, png: dataURLs.get(i.v) || '' }; }, items); return o; }
  const PNGRE = /^data:image\/png;base64,[A-Za-z0-9+/=]*$/;
  const validPack = p => { for (const k in p || {}) { const q = p[k]; if (!q || (q.png && (typeof q.png !== 'string' || q.png.length > 6e7 || !PNGRE.test(q.png)))) return false; } return true; };
  const validItem = i => typeof i.v === 'string' && /^p[\w-]{1,40}$/.test(i.v) && Number.isInteger(i.pw) && Number.isInteger(i.ph) && i.pw > 0 && i.ph > 0 && i.pw <= 4096 && i.ph <= 4096;
  // drop pictures nothing can reach any more (undo steps, backups, saved projects)
  function refs(o, set) { const s = typeof o === 'string' ? o : JSON.stringify(o || ''); for (const m of s.matchAll(/"v":"(p[\w-]+)"/g)) set.add(m[1]); return set; }
  function keepAlive() { const s = new Set(DOC.pictureRefs()); if (!db) { [SAFE.list(), IO.projectList()].forEach(x => refs(x, s)); } if (ses) s.add(ses.v); if (cur && cur.v) s.add(cur.v); return s; }
  const saved = s => { [SAFE.list(), IO.projectList(), U.store.get('em.autosave', null), DB.get('autosave', null)].forEach(x => refs(x, s)); return s; };
  const tidy = U.debounce(() => { if (db && kept.size > 6) { const n = new Set(); DOC.walk(i => { if (i.kind === 'paint') n.add(i.v); }); saved(n); kept.forEach(k => { if (!n.has(k)) { kept.delete(k); tx('readwrite', q => q.delete(k)).catch(() => { }); } }); } // on disk: only what is open or saved, not every undo step
    const s = keepAlive(); VER.forEach((V, id) => { if (s.has(id) || V.wait || V.job || !kept.has(id) && !db && 0) return; if (V.url) URL.revokeObjectURL(V.url); VER.delete(id); }); }, 1500);
  async function sweepDB() { await dbReady; if (!db) return; const s = saved(new Set(DOC.pictureRefs())); try { const keys = await tx('readonly', q => q.getAllKeys()); for (const k of keys || []) if (!s.has(k) && !VER.has(k)) await tx('readwrite', q => q.delete(k)); } catch (e) { } }
  // memory held by the undo steps, counted per tile
  function heavy(list) { const s = new Set(); let n = 0; list.forEach(l => l.forEach(v => { const V = VER.get(v); if (V && V.tiles) V.tiles.forEach(t => { if (t && !s.has(t)) { s.add(t); n += t.length; } }); })); heavy.bytes = n; return n > (coarse ? 9e7 : 2.2e8); }

  /* ================= layers ================= */
  const live = () => { const l = []; DOC.walk(i => { if (i.kind === 'paint') l.push(i); }); return l; };
  const ok = i => i && !DOC.isLocked(i) && !DOC.isHidden(i);
  let lastId = null, lastKind = ''; // what was drawn last: 'r' on a paint layer, 'v' a path
  // the layer a brush works on: the selected paint layer, else the last one used, else the top one
  function target() { const s = DOC.selected()[0]; if (s && s.kind === 'paint') return s; const l = live(); return l.find(i => i.id === lastId) || l.filter(ok).pop() || l.pop() || null; }
  function addLayer(res = B.S.res, sel = true) { const n = live().length + 1, it = DOC.make({ kind: 'paint', x: DOC.W / 2, y: DOC.H / 2, w: DOC.W, h: DOC.H, pw: res, ph: Math.round(res * DOC.H / DOC.W), nameKey: 'pt.layer', nameArg: { n } }); it.v = newV(it.pw, it.ph, new Array(Math.ceil(it.pw / TS) * Math.ceil(it.ph / TS)).fill(null)); const s = DOC.selected()[0], p = s && !DOC.isLocked(s) ? DOC.parentOf(s.id) : null; DOC.listOf(null).push(it); if (p) { /* a new layer always starts at the top, outside groups */ } lastId = it.id; if (sel) DOC.select([it.id]); DOC.commit(); DOC.emit('all'); return it; }
  function clearLayer(it) { it.v = newV(it.pw, it.ph, new Array(Math.ceil(it.pw / TS) * Math.ceil(it.ph / TS)).fill(null)); DOC.commit(); DOC.emit('all'); }
  // selected paint layers become one (the lowest), exactly as they look
  async function mergeLayers(list) { list = list.filter(i => i.kind === 'paint'); if (list.length < 2) return; const o = []; DOC.walk(i => { if (list.includes(i)) o.push(i); }); const b = o[0], c = document.createElement('canvas'); c.width = b.pw; c.height = b.ph; const g = c.getContext('2d', { willReadFrequently: true }), M = TF.inv(pxToDoc(b)); for (const i of o) { const s = canvasOf(i.v); if (!s) continue; g.setTransform(...TF.mul(M, pxToDoc(i))); g.globalAlpha = i.op; g.drawImage(s, 0, 0); free(s); } const L = g.getImageData(0, 0, b.pw, b.ph).data; free(c); b.v = derive(null, L, b.pw, b.ph, [0, 0, b.pw, b.ph]); b.op = 1; DOC.remove(o.slice(1).map(i => i.id)); DOC.select([b.id]); DOC.commit(); DOC.emit('all'); }
  const pxToDoc = i => TF.mul(DOC.parentMatrix(i), TF.mul(TF.unitMatrix(i), [1 / i.pw, 0, 0, 1 / i.ph, -.5, -.5]));
  // is there paint under this artboard point? (a mostly empty layer must not catch clicks)
  function alphaAt(i, x, y) { const V = VER.get(i.v); if (!V || !V.tiles) return 0; const [px, py] = TF.ap(TF.inv(pxToDoc(i)), x, y).map(Math.floor); if (px < 0 || py < 0 || px >= V.w || py >= V.h) return 0; const cols = Math.ceil(V.w / TS), t = V.tiles[(py / TS | 0) * cols + (px / TS | 0)]; if (!t) return 0; const n = Math.min(TS, V.w - (px / TS | 0) * TS); return t[((py % TS) * n + px % TS) * 4 + 3]; }
  function hit(x, y, over) { const l = []; let n = 0, top = -1; DOC.walk(i => { n++; if (i.id === over) top = n; if (i.kind === 'paint' && !DOC.isHidden(i)) l.push([n, i]); }); for (let k = l.length - 1; k >= 0; k--) if (l[k][0] > top && alphaAt(l[k][1], x, y) > 12) return l[k][1]; return null; }

  /* ---- markup: live elements point at a blob, files carry the picture itself, the layer being painted is left out ---- */
  let mode = 'live';
  function markup(it, isLive) { if (mode === 'none') return ''; if (isLive && ses && ses.id === it.id && !ses.fade) return ''; if (isEmpty(it.v) && !(VER.get(it.v) || {}).wait) return ''; const h = mode === 'file' ? dataURLs.get(it.v) || '' : url(it.v); return `<image ${mode === 'file' ? '' : `data-pv="${it.v}" `}x="${-it.w / 2}" y="${-it.h / 2}" width="${it.w}" height="${it.h}" preserveAspectRatio="none" pointer-events="none" ${h ? `href="${h}"` : ''}/>`; }
  const asFile = (f, vectorOnly) => { mode = vectorOnly ? 'none' : 'file'; try { return f(); } finally { mode = 'live'; } };

  /* ================= drawing the document to a canvas (PNG, zoom bitmap) =================
     Vector runs go through the browser's own SVG renderer, paint layers are drawn directly: no picture is nested inside an
     SVG image, which some browsers show before it is decoded. */
  const has = i => i.kind === 'paint' || i.kind === 'group' && i.children.some(has);
  async function svgOnto(g, s, box, M) { const u = URL.createObjectURL(new Blob([`<svg xmlns="${NS}" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${box[0]} ${box[1]}" width="${box[0]}" height="${box[1]}"><g transform="matrix(${M.join(' ')})">${s}</g></svg>`], { type: 'image/svg+xml' })), im = new Image(); try { await new Promise((y, n) => { im.onload = y; im.onerror = () => n(new Error(T('io.renderFail'))); im.src = u; }); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(im, 0, 0); } finally { URL.revokeObjectURL(u); } }
  async function paintTo(g, items, M, W, H) {
    let run = ''; const flush = async () => { if (run) { const s = run; run = ''; await svgOnto(g, s, [W, H], M); } };
    for (const i of items) {
      if (i.hide) continue; if (!has(i)) { run += R.full(i, 'c'); continue; } await flush();
      const Mi = TF.mul(M, TF.mul(TF.matrix(i), i.kind === 'group' ? TF.S(i.w / i.bw, i.h / i.bh) : [1, 0, 0, 1, 0, 0]));
      if (i.kind === 'paint') { const V = VER.get(i.v); if (V && V.wait) await V.wait; const s = ses && ses.id === i.id && ses.v === i.v ? ses.cv : canvasOf(i.v); if (!s) continue; g.setTransform(...TF.mul(Mi, [i.w / i.pw, 0, 0, i.h / i.ph, -i.w / 2, -i.h / 2])); g.globalAlpha = i.op; g.imageSmoothingQuality = 'high'; g.drawImage(s, 0, 0); g.globalAlpha = 1; if (!ses || s !== ses.cv) free(s); continue; }
      const cc = i.clip && i.children.find(c => c.id === i.clip.id), kids = cc ? i.children.filter(c => c !== cc) : i.children;
      if (i.op >= 1 && !cc) { await paintTo(g, kids, Mi, W, H); continue; }
      const t = document.createElement('canvas'); t.width = W; t.height = H; const tg = t.getContext('2d'); await paintTo(tg, kids, Mi, W, H);
      if (cc) { const m = document.createElement('canvas'); m.width = W; m.height = H; const mg = m.getContext('2d'); await svgOnto(mg, i.clip.type === 'mask' ? `<mask id="q" maskUnits="userSpaceOnUse" x="-8192" y="-8192" width="16384" height="16384">${R.full(Object.assign({}, cc, { hide: false }), 'm')}</mask><rect x="-8192" y="-8192" width="16384" height="16384" mask="url(#q)"/>` : `<path d="${R.pathOf(cc)}"/>`, [W, H], Mi); tg.setTransform(1, 0, 0, 1, 0, 0); tg.globalCompositeOperation = 'destination-in'; tg.drawImage(m, 0, 0); free(m); }
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = i.op; g.drawImage(t, 0, 0); g.globalAlpha = 1; free(t);
    }
    await flush(); g.setTransform(1, 0, 0, 1, 0, 0);
  }
  async function render(px, bg, items = DOC.items) { const c = document.createElement('canvas'); c.width = px; c.height = Math.round(px * DOC.H / DOC.W); const g = c.getContext('2d'); if (bg) { g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); } await paintTo(g, items, TF.S(px / DOC.W, px / DOC.W), c.width, c.height); return c; }
  async function png(px, bg) { const c = await render(px, bg); const b = await new Promise(y => c.toBlob(y, 'image/png')); free(c); if (!b) throw new Error(T('io.pngFail')); return b; }

  /* ================= session: the layer in the hand ================= */
  let ses = null, stage = null, ovl = null, ring = null;
  function mount(it) {
    if (ses && ses.id === it.id && !ses.fade) return ses; if (ses) drop();
    const V = VER.get(it.v); if (!V || V.wait || !V.tiles) return null;
    const S = RASTER.Surface(V.w, V.h), cv = document.createElement('canvas'); cv.id = 'paintLive'; cv.width = V.w; cv.height = V.h; cv.setAttribute('aria-hidden', 'true');
    const g = cv.getContext('2d', { desynchronized: false }), above = document.createElementNS(NS, 'svg'), ag = document.createElementNS(NS, 'g'), nest = document.createElementNS(NS, 'g'), up = document.createElementNS(NS, 'g'); ag.append(nest, up); above.setAttribute('class', 'liftLayer paintAbove'); above.setAttribute('aria-hidden', 'true'); above.appendChild(ag);
    pour(V, S.L); S.V.set(S.L); g.putImageData(S.img, 0, 0); stage.after(cv, above); ses = { id: it.id, v: it.v, S, cv, g, above, ag, nest, up, hid: [], nk: '' }; lastId = it.id; R.syncItem(it); lift(); place(); return ses;
  }
  // everything stacked above the layer moves to the second half of the stage (moved, not copied) and back again
  function lift() {
    if (!ses) return; const it = DOC.find(ses.id); if (!it) return; let t = it, p; while (p = DOC.parentOf(t.id)) t = p; const i = DOC.items.indexOf(t);
    DOC.items.slice(i + 1).forEach(k => { const n = R.nodes.get(k.id); if (n && n.g.parentNode !== ses.up) ses.up.appendChild(n.g); }); nested();
  }
  // the layer sits inside a group: what is above it in that group is drawn in the upper stage, and hidden below, while painting
  function nested() {
    if (!ses) return; const it = DOC.find(ses.id); if (!it) return; let p = DOC.parentOf(it.id), c = it, op = it.op, s = '', clip = null; const hid = [];
    for (; p; c = p, p = DOC.parentOf(p.id)) {
      op *= p.op; const cc = p.clip && p.children.find(k => k.id === p.clip.id), M = TF.mul(DOC.parentMatrix(p), TF.mul(TF.matrix(p), TF.S(p.w / p.bw, p.h / p.bh)));
      p.children.slice(p.children.indexOf(c) + 1).forEach(k => { if (k === cc || k.hide) return; hid.push(k.id); s += `<g transform="matrix(${M.join(' ')})">${R.full(k, 'up')}</g>`; });
      if (cc && p.clip.type !== 'mask' && !clip) clip = [R.pathOf(cc), TF.mul(TF.inv(pxToDoc(it)), M)];
    }
    ses.op = op; if (clip) s += `<clipPath id="paintClip"><path d="${clip[0]}" transform="matrix(${clip[1].join(' ')})"/></clipPath>`; if (ses.nk !== s) { ses.nk = s; ses.nest.innerHTML = s; } ses.cv.style.clipPath = clip ? 'url(#paintClip)' : '';
    ses.hid.forEach(id => { if (!hid.includes(id)) { const n = R.nodeOf(id); if (n) n.style.visibility = ''; } }); hid.forEach(id => { const n = R.nodeOf(id); if (n) n.style.visibility = 'hidden'; }); ses.hid = hid; ses.cv.style.opacity = op;
  }
  // for the renderer: from which top-level item on the drawing continues in the upper stage
  function split() { if (!ses) return null; let t = DOC.find(ses.id), p; if (!t) return null; while (p = DOC.parentOf(t.id)) t = p; return { id: t.id, g: ses.up }; }
  function drop() { if (!ses) return; const s = ses; ses = null; s.hid.forEach(id => { const n = document.querySelector(`#items [data-id="${CSS.escape(id)}"]`); if (n) n.style.visibility = ''; }); const it = DOC.find(s.id); const layer = document.getElementById('items'); DOC.items.forEach(k => { const n = R.nodes.get(k.id); if (n) layer.appendChild(n.g); }); if (it) R.syncItem(it); s.above.remove(); s.cv.remove(); free(s.cv); }
  // put the layer back into the vector stage; the canvas stays on top until the picture has really been decoded
  async function unmount() {
    if (!ses || ses.fade) return; const s = ses; if (cur) cancel(); s.fade = 1; const V = VER.get(s.v);
    try { if (V && !isEmpty(s.v)) { url(s.v); if (V.uj) await V.uj; if (V.url) { const im = new Image(); im.src = V.url; await im.decode().catch(() => { }); } } } catch (e) { }
    if (ses !== s) return; const it = DOC.find(s.id); if (it) R.syncItem(it); await new Promise(y => requestAnimationFrame(() => requestAnimationFrame(y))); if (ses === s && s.fade) drop();
  }
  function reload() { if (!ses) return; const it = DOC.find(ses.id); if (!it) return drop(); const V = VER.get(it.v); if (!V || !V.tiles) return; if (V.w !== ses.S.w || V.h !== ses.S.h) { drop(); refresh(); return; } const old = VER.get(ses.v), r = pour(V, ses.S.L, old && old !== V ? old.tiles : null); ses.v = it.v; if (r) { const S = ses.S; for (let y = r[1]; y < r[3]; y++) S.V.set(S.L.subarray((y * S.w + r[0]) * 4, (y * S.w + r[2]) * 4), (y * S.w + r[0]) * 4); show(r); } }
  const show = r => ses.g.putImageData(ses.S.img, 0, 0, r[0], r[1], r[2] - r[0], r[3] - r[1]);
  function place() { if (!ses) return; const it = DOC.find(ses.id); if (!it) return; const vp = ED.vp, M = TF.mul([vp.z, 0, 0, vp.z, vp.tx, vp.ty], pxToDoc(it)); ses.cv.style.transform = `matrix(${M.map(v => +v.toFixed(6)).join(',')})`; ses.cv.style.imageRendering = Math.hypot(M[0], M[1]) * (devicePixelRatio || 1) > 5 ? 'pixelated' : ''; ses.ag.setAttribute('transform', `translate(${vp.tx} ${vp.ty}) scale(${vp.z})`); }
  function viewport(w) { if (!ses) return; const hide = LOD.on; ses.cv.style.visibility = ses.above.style.visibility = hide ? 'hidden' : ''; if (w === 'zoom') { ses.above.style.transform = ''; place(); } else if (!hide) { place(); } }

  /* ================= input ================= */
  let cur = null, raf = 0, seed = 1;
  // brush size on the artboard: with "grows with zoom" off, the size is meant in screen pixels at the moment of drawing
  const eff = b => b && !b.zs ? Object.assign({}, b, { size: b.size / ED.vp.z }) : b;
  const brush = (t = ED.tool) => B.get(B.S[TOOLS[t] || 'brush']);
  function tiltOf(e) { if (typeof e.altitudeAngle === 'number' && typeof e.azimuthAngle === 'number' && (e.altitudeAngle || e.azimuthAngle)) return [U.clamp(1 - e.altitudeAngle / (Math.PI / 2), 0, 1), e.azimuthAngle]; const x = Math.tan((e.tiltX || 0) * Math.PI / 180), y = Math.tan((e.tiltY || 0) * Math.PI / 180), t = Math.hypot(x, y); return t ? [U.clamp(Math.atan(t) / (Math.PI / 2), 0, 1), Math.atan2(y, x)] : [0, 0]; }
  function note(e) { if (e.pointerType !== 'pen') return; if (!seen.pen) { seen.pen = true; if (!B.S.penSeen) { B.S.penSeen = true; B.saveState(); } } if (e.pressure > 0 && Math.abs(e.pressure - .5) > .004) seen.pressure = true; if (tiltOf(e)[0] > .02) seen.tilt = true; if (e.twist) seen.twist = true; }
  // fingers: 'draw' always draws, 'pan' always moves the view, 'auto' draws until a pen has been used
  const fingerPans = () => B.S.finger === 'pan' || B.S.finger === 'auto' && B.S.penSeen;
  // a hand resting on the screen while the pen draws
  const reject = e => { note(e); if (e.pointerType === 'touch') seen.touches++; return e.pointerType === 'touch' && !!cur && cur.type === 'pen'; };
  const T0 = e => e.timeStamp || performance.now();
  function sample(e) { let [x, y] = ED.toDoc(e.clientX, e.clientY); if (cur.B.fl && cur.s0) { // Shift keeps the classic brush straight, across or down
    if (!e.shiftKey) cur.ax = 0; else { const o = cur.s0, a = Math.abs(x - o.x), b = Math.abs(y - o.y); if (!cur.ax && Math.max(a, b) > 4 * cur.u) cur.ax = a > b ? 1 : 2; if (cur.ax === 1) y = o.y; if (cur.ax === 2) x = o.x; } }
    const [px, py] = cur.Mi ? TF.ap(cur.Mi, x, y) : [x, y], [tl, az] = tiltOf(e); return { x: px, y: py, p: e.pressure > 0 ? e.pressure : .5, tl, az, tw: e.twist || 0, T: T0(e) }; }
  const refuse = k => { U.toast(T(k)); return false; };
  function down(e) {
    const Bn = eff(brush()); if (!Bn || cur) return false; note(e); const pen = e.pointerType === 'pen' && Math.abs(e.pressure - .5) > .004, base = { B: Bn, type: e.pointerType || 'mouse', id: e.pointerId, color: B.S.color, t0: performance.now(), air: 0, n: 0 };
    B.use(Bn.id);
    if (Bn.eng === 'v') { cur = Object.assign(base, { kind: 'v', u: 1 / ED.vp.z }); cur.proc = STROKE.Proc(Bn, cur.u, { pressure: pen }); cur.view = ED.drawLayer; }
    else {
      const it = target(); if (Bn.erase && eraseTarget() === 'vector') { cur = Object.assign(base, { kind: 'ev', u: 1 / ED.vp.z }); cur.proc = STROKE.Proc(Bn, cur.u, { pressure: pen }); cur.view = ED.drawLayer; }
      else {
        let L = it; if (!L) { if (Bn.erase || Bn.eng === 's') return refuse('pt.nothing'); L = addLayer(); } if (DOC.isHidden(L)) return refuse('pt.hidden'); if (DOC.isLocked(L)) return refuse('pt.locked');
        const s = mount(L); if (!s) return refuse('pt.loading'); const M = pxToDoc(L), k = Math.sqrt(Math.abs(M[0] * M[3] - M[1] * M[2])) || 1; if (!isFinite(1 / k)) return false;
        cur = Object.assign(base, { kind: 'r', it: L, Mi: TF.inv(M), k: 1 / k, u: 1 / k / ED.vp.z, v: s.v, edge: RASTER.edgeTable(Bn.wet, Bn.rim, Bn.cut) }); cur.proc = STROKE.Proc(Bn, cur.u, { pressure: pen }); cur.paint = STROKE.Painter(s.S, Bn, { color: cur.color, k: cur.k, seed: seed = (seed * 1103515245 + 12345) & 0x7fffffff, pen });
        s.S.px = s.S.dabs = 0;
      }
    }
    cur.s0 = null; cur.proc.push(cur.s0 = sample(e)); cur.lastT = performance.now(); stats.strokes++; schedule(); return true;
  }
  function move(e) {
    if (!cur || e.pointerId !== cur.id) return; note(e); const l = seen.merged && e.getCoalescedEvents ? e.getCoalescedEvents() : null, list = l && l.length ? l : [e]; stats.samples += list.length; if (list.length > 1) stats.merged += list.length - 1;
    list.forEach(q => { const s = sample(q); if (!cur.proc.pen && cur.type === 'pen' && Math.abs(q.pressure - .5) > .004) cur.proc.pen = true; cur.proc.push(s); }); cur.at = T0(e); cur.lastT = performance.now();
    cur.pred = null; if (B.S.predict !== false && seen.predicted && e.getPredictedEvents && cur.kind === 'r' && cur.B.eng === 'r') { const q = e.getPredictedEvents(); if (q.length) { stats.predicted += q.length; const s = sample(q[Math.min(q.length - 1, 1)]), a = cur.proc.last, d = Math.hypot(s.x - a.x, s.y - a.y); if (d < 26 * cur.u) cur.pred = [s]; } }
    schedule();
  }
  const schedule = () => { if (!raf) raf = requestAnimationFrame(frame); };
  function frame() {
    raf = 0; if (!cur) return; const c = cur, t = performance.now();
    if (c.kind !== 'r') { preview(c); const ms = performance.now() - t; stats.frames++; stats.ms += ms; stats.max = Math.max(stats.max, ms); if (c.at) { stats.lat += performance.now() - c.at; stats.latN++; c.at = 0; } return; }
    const S = ses && ses.S; if (!S) return cancel(); S.dropTail();
    if (c.B.air && c.proc.pts.length && t - c.lastT > 50 && c.B.eng === 'r') { c.air += c.B.air / 100 * Math.min(40, t - (c.airT || t)) / 16; const n = Math.min(4, c.air | 0); if (n) { c.air -= n; c.paint.still(c.proc.pts[c.proc.pts.length - 1], n); } } c.airT = t;
    const done = c.paint.paint(c.proc.pts, t + (coarse ? 8 : 10)); if (!done) stats.slow++; else if (!(c.avg > 12)) c.paint.tail(c.proc.pts, c.proc.lead(c.pred)); // under load the look-ahead goes first; what is kept never changes
    paintOut(c, S); const ms = performance.now() - t; c.avg = c.avg ? c.avg * .8 + ms * .2 : ms; stats.frames++; stats.ms += ms; if (ms > stats.max) stats.max = ms; if (c.at) { const l = performance.now() - c.at; if (l >= 0 && l < 500) { stats.lat += l; stats.latN++; } c.at = 0; }
    if (!done || c.B.air) schedule();
  }
  function paintOut(c, S) { let r; if (c.B.eng === 's') { r = S.d[0] < S.d[2] ? S.d.slice() : null; S.d = [S.w, S.h, 0, 0]; } else r = S.composite({ op: c.B.op / 100, mode: c.B.blend, erase: c.B.erase, col: c.paint.base, multi: c.paint.multi, edge: c.edge }); if (r) show(r); return r; }
  function up(e) {
    if (!cur || e.pointerId !== cur.id) return; if (e.type === 'pointercancel') return cancel(); cancelAnimationFrame(raf); raf = 0; const c = cur; const s = sample(e); if (c.type === 'pen' && !(e.pressure > 0)) s.p = c.proc.last ? c.proc.last.p : s.p; c.proc.push(s); c.proc.finish();
    if (c.kind !== 'r') { cur = null; c.view.innerHTML = ''; return c.kind === 'v' ? finishVector(c) : finishErase(c); }
    const S = ses.S, t = performance.now(); S.dropTail(); c.paint.end(c.proc.pts); paintOut(c, S); const r = S.commit(); stats.dabs += S.dabs; stats.px += S.px; stats.last = { ms: performance.now() - t, dabs: S.dabs, px: S.px, len: c.proc.length }; cur = null; if (!r) return;
    const it = DOC.find(ses.id); it.v = derive(ses.v, S.L, S.w, S.h, r); ses.v = it.v; if (!c.B.erase && c.B.eng !== 's') lastKind = 'r'; DOC.commit(); LOD.stale(); after();
  }
  const after = U.debounce(() => { live().forEach(i => url(i.v)); persistSoon(); emit('thumbs'); tidy(); }, 260);
  function cancel() { if (!cur) return; const c = cur; cur = null; cancelAnimationFrame(raf); raf = 0; if (c.kind !== 'r') { c.view.innerHTML = ''; return; } if (ses) { const r = ses.S.cancel(); if (r) show(r); } }

  /* ================= vector brushes ================= */
  function preview(c) {
    if (c.B.fl) return previewFlash(c);
    const pts = c.proc.pts.concat(c.proc.lead(null)); if (!pts.length) return; const Bn = c.B, D = STROKE.Dyn(Bn, c.proc.pen), m = Bn.pMin / 100, nib = Bn.asp < 99, a = Bn.ang * Math.PI / 180; const F = v => v.toFixed(1); let d = '';
    const Lin = Bn.tIn / 100 * 7 * Math.max(4, Bn.size); const wd = q => { let f = D.f('size', q, .5); if (f < 1) f = m + (1 - m) * f; return Bn.size * f * (Lin ? Math.min(1, .1 + q.s / Lin) : 1) / 2; };
    if (!c.pv) { c.view.innerHTML = `<g opacity="${c.kind === 'ev' ? .55 : Bn.op / 100}"></g>`; c.pv = { g: c.view.firstChild, i: 0, el: null }; }
    const pv = c.pv;
    // settled pieces stay as they are; only the last piece is rebuilt
    const chunk = (i0, i1) => { let s = ''; for (let i = Math.max(1, i0); i < i1; i++) { const p = pts[i - 1], q = pts[i], w0 = wd(p), w1 = wd(q); if (nib) { const X = Math.cos(a), Y = Math.sin(a); s += `M${F(p.x - X * w0)} ${F(p.y - Y * w0)}L${F(p.x + X * w0)} ${F(p.y + Y * w0)}L${F(q.x + X * w1)} ${F(q.y + Y * w1)}L${F(q.x - X * w1)} ${F(q.y - Y * w1)}Z`; } else { const L = Math.hypot(q.x - p.x, q.y - p.y) || 1, nx = -(q.y - p.y) / L, ny = (q.x - p.x) / L; s += `M${F(p.x + nx * w0)} ${F(p.y + ny * w0)}L${F(q.x + nx * w1)} ${F(q.y + ny * w1)}L${F(q.x - nx * w1)} ${F(q.y - ny * w1)}L${F(p.x - nx * w0)} ${F(p.y - ny * w0)}Z` + (w1 > .4 * c.u ? `M${F(q.x - w1)} ${F(q.y)}a${F(w1)} ${F(w1)} 0 1 1 ${F(2 * w1)} 0a${F(w1)} ${F(w1)} 0 1 1 ${F(-2 * w1)} 0Z` : ''); } } return s; };
    const mk = () => { const e = document.createElementNS(NS, 'path'); e.setAttribute('fill', c.kind === 'ev' ? '#ff5fa2' : c.color); pv.g.appendChild(e); return e; }; const settled = c.proc.pts.length;
    while (settled - pv.i > 90) { mk().setAttribute('d', chunk(pv.i, pv.i + 80)); pv.i += 80; if (pv.el) pv.g.appendChild(pv.el); } if (!pv.el) pv.el = mk();
    d = chunk(pv.i, pts.length); if (pts.length === 1) { const w = wd(pts[0]); d = `M${F(pts[0].x - w)} ${F(pts[0].y)}a${F(w)} ${F(w)} 0 1 1 ${F(2 * w)} 0a${F(w)} ${F(w)} 0 1 1 ${F(-2 * w)} 0Z`; } pv.el.setAttribute('d', d);
  }
  // the classic brush, live: the area the tip really sweeps, piece by piece
  function previewFlash(c) {
    const Bn = c.B, pts = c.proc.pts.concat(c.proc.lead(null)), n = pts.length, use = c.proc.pen && Bn.fPr, { sq, k } = SWEEP.shape(Bn); if (!n) return; const W = Bn.size / 2, an = SWEEP.angles(pts.map((q, i) => { const a = pts[Math.max(0, i - 2)], b = pts[Math.min(n - 1, i + 2)]; return { tl: q.tl, az: q.az, tw: q.tw, dx: b.x - a.x, dy: b.y - a.y }; }), Bn), at = i => ({ x: pts[i].x, y: pts[i].y, r: Math.max(.12 * c.u, W * (use ? SWEEP.pw(Bn, pts[i].p) : 1)), a: an[i] });
    if (!c.pv) { c.view.innerHTML = `<g opacity="${Bn.op / 100}"></g>`; c.pv = { g: c.view.firstChild, i: 0, el: null }; } const pv = c.pv, mkp = () => { const e = document.createElementNS(NS, 'path'); e.setAttribute('fill', c.color); pv.g.appendChild(e); return e; }, run = (a, b) => { let s = ''; for (let i = Math.max(1, a); i < b; i++) s += SWEEP.piece(at(i - 1), at(i), sq, k); return s; };
    while (c.proc.pts.length - pv.i > 70) { mkp().setAttribute('d', run(pv.i, pv.i + 61)); pv.i += 60; if (pv.el) pv.g.appendChild(pv.el); } if (!pv.el) pv.el = mkp(); pv.el.setAttribute('d', n === 1 ? SWEEP.piece(at(0), null, sq, k) : run(pv.i, n));
  }
  const setOf = Bn => Bn.fl ? { smooth: Math.round(Bn.fSm * .5), stab: 0, simplify: Math.round(Bn.fSm * .3), corner: Bn.corner, precision: 100, out: Bn.fSm } : ({ smooth: Math.round(Bn.smooth * .5 + Bn.stream * .25), stab: Math.round(Math.min(100, Bn.stab * .7 + Bn.stream * .3)), simplify: Bn.simp, corner: Bn.corner, precision: Math.round(100 - Bn.simp * .8) });
  const rawOf = c => { const r = c.proc.raw; let v = 0; return r.map((s, i) => { if (i) { const dt = Math.max(.5, s.T - r[i - 1].T); v += (Math.min(1, Math.hypot(s.x - r[i - 1].x, s.y - r[i - 1].y) / c.u / dt / 3.2) - v) * Math.min(1, dt / 45); } return [s.x, s.y, s.p, Math.round(v * 100) / 100, Math.round(s.tl * 100) / 100, Math.round(s.az * 100) / 100, Math.round(s.tw)]; }); };
  const KEEP = ['size_p', 'size_v', 'size_t', 'size_w', 'size_r', 'pMin', 'pSm', 'simP', 'tIn', 'tOut', 'tMin', 'asp', 'ang', 'cap', 'curve'];
  const KEEPF = ['fl', 'fShp', 'fFlat', 'ang', 'rotBy', 'fPr', 'fMin', 'fMax', 'fSen', 'fThr', 'pSm', 'curve', 'fTilt', 'fTiltS'];
  function finishVector(c) {
    let raw = rawOf(c); if (!raw.length) return; if (raw.length > 4000) { const k = raw.length / 3000; raw = raw.filter((p, i) => i === raw.length - 1 || Math.floor(i / k) !== Math.floor((i - 1) / k)); }
    const B0 = c.B, b = {}, set = setOf(B0), mode = B0.mode, t0 = performance.now(); (B0.fl ? KEEPF : KEEP).forEach(k => b[k] = B0[k]); const base = { set, u: c.u, width: B0.size, color: c.color, pressure: c.proc.pen, brush: b }; let o = INK.build(raw, base), at = {};
    if (mode !== 'normal') { try { at = REGION.find(mode, o.bbox, [raw[0][0], raw[0][1]], c.u); } catch (e) { SAFE.report(e, 'paint-mode'); return U.toast(T('fm.fail')); } if (at.stop) return U.toast(T(at.stop)); if (at.rg) { o = INK.build(raw, Object.assign({ rg: at.rg }, base)); if (o.empty) return U.toast(T('fm.miss')); } }
    const op = B0.op / 100, joined = B0.fl && B0.mrg && (mode === 'normal' || mode === 'fills') ? REGION.merge(o.d(), c.color, op) : null, q = joined ? REGION.boxOf(joined) : o.bbox, pad = 2 * c.u, x0 = q.x0 - pad, y0 = q.y0 - pad, w = q.x1 - q.x0 + 2 * pad, h = q.y1 - q.y0 + 2 * pad;
    const it = DOC.make({ kind: 'shape', nameKey: 'shape.stroke', vb: `0 0 ${U.r2(w)} ${U.r2(h)}`, s: joined ? `<path d="${REGION.shift({ d: joined }, -x0, -y0).d}" fill="${c.color}"/>` : o.markup(x0, y0), x: x0 + w / 2, y: y0 + h / 2, w, h, op });
    if (B0.fl && B0.mrg) it.fm = c.color;
    if (!joined) { it.ink = { raw: raw.map(p => { const r = [U.r2(p[0] - x0), U.r2(p[1] - y0), Math.round(p[2] * 100) / 100, p[3], p[4]]; if (B0.fl && (p[5] || p[6])) r.push(p[5], p[6]); return r; }), w: B0.size, c: c.color, pr: c.proc.pen, u: c.u, set, b }; if (at.rg) it.ink.rg = REGION.shift(at.rg, -x0, -y0); }
    const host = at.after || at.before, par = host && DOC.parentOf(host.id), list = DOC.listOf(par || null); if (par) TF.setFromUnit(it, TF.mul(TF.inv(DOC.parentMatrix(host)), TF.unitMatrix(it)));
    if (host) list.splice(list.indexOf(host) + (at.after ? 1 : 0), 0, it); else list.push(it); if (par) DOC.fitAncestors(it.id);
    stats.last = { ms: performance.now() - t0, anchors: o.info && o.info.anchors }; if (mode !== 'selection') DOC.select([]); DOC.commit(); DOC.emit('all'); lastKind = 'v';
  }
  /* erasing vectors: the eraser line becomes a mask on each shape it crosses. The shape itself stays whole and editable. */
  const eraseTarget = () => { const p = target(), s = DOC.selected()[0]; if (B.S.eraseOn === 'vector') return 'vector'; if (B.S.eraseOn === 'paint') return 'paint'; if (s) return s.kind === 'paint' ? 'paint' : 'vector'; return p && lastKind !== 'v' ? 'paint' : 'vector'; };
  function finishErase(c) {
    const raw = rawOf(c), Bn = c.B, b = {}; if (!raw.length) return; KEEP.forEach(k => b[k] = Bn[k]); const pr = c.proc.pen, set = setOf(Bn), r = Bn.size / 2 + 2; let X0 = 1e9, Y0 = 1e9, X1 = -1e9, Y1 = -1e9; raw.forEach(p => { X0 = Math.min(X0, p[0] - r); Y0 = Math.min(Y0, p[1] - r); X1 = Math.max(X1, p[0] + r); Y1 = Math.max(Y1, p[1] + r); });
    const sel = new Set(); DOC.selected().filter(i => i.kind !== 'paint').forEach(i => { sel.add(i.id); if (i.children) DOC.walk(k => { sel.add(k.id); }, i.children); }); let n = 0;
    DOC.walk(i => {
      if (i.kind === 'group' || i.kind === 'paint' || !ok(i) || (sel.size && !sel.has(i.id))) return; const q = DOC.aabb([i]); if (q.x1 < X0 || q.y1 < Y0 || q.x0 > X1 || q.y0 > Y1) return;
      const vb = DOC.source(i).vb.split(/[\s,]+/).map(Number), M = TF.inv(TF.mul(DOC.parentMatrix(i), TF.mul(TF.unitMatrix(i), [1 / vb[2], 0, 0, 1 / vb[3], -.5 - vb[0] / vb[2], -.5 - vb[1] / vb[3]]))), k = Math.sqrt(Math.abs(M[0] * M[3] - M[1] * M[2])); if (!isFinite(k) || !k) return;
      const o = INK.build(raw.map(p => [...TF.ap(M, p[0], p[1]), p[2], p[3], p[4]]), { set, u: c.u * k, width: Bn.size * k, color: '#000', pressure: pr, brush: b }), d = o.d(), a = Math.round(Bn.op) / 100, l = i.er || []; i.er = l.length && l[l.length - 1].a === a ? [...l.slice(0, -1), { a, d: l[l.length - 1].d + d }] : [...l, { a, d }]; n++;
    });
    if (!n) return U.toast(T('pt.nothing')); if (Bn.hard < 60 || Bn.grain !== 'none') hintSoft(); DOC.commit(); DOC.emit('all');
  }
  let softTold = false; const hintSoft = () => { if (!softTold) { softTold = true; U.toast(T('pt.hardOnly'), 4200); } };
  const unerase = i => { delete i.er; DOC.commit(); DOC.emit('all'); };
  // mask markup around a shape's own drawing (viewBox units)
  function masked(i, s, vb, id) { if (!i.er) return s; const v = vb.split(/[\s,]+/).map(Number), x = v[0] - v[2], y = v[1] - v[3], w = v[2] * 3, h = v[3] * 3; return `<defs><mask id="${id}" maskUnits="userSpaceOnUse" x="${x}" y="${y}" width="${w}" height="${h}"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff"/>${i.er.map(e => `<path fill="#000" fill-opacity="${e.a}" d="${e.d}"/>`).join('')}</mask></defs><g mask="url(#${id})">${s}</g>`; }
  const validEr = l => Array.isArray(l) && l.length < 400 && l.every(e => e && typeof e.d === 'string' && /^[MLCQAZamlcqz\d\s.,-]*$/.test(e.d) && +e.a >= 0 && +e.a <= 1);

  /* ================= glue ================= */
  const subs = new Set(), emit = w => subs.forEach(f => f(w));
  function refresh() { // called when the tool, the brush, the selection or the document changed
    const t = ED.tool, b = isTool(t) && brush(t); if (!b || b.eng === 'v' || b.erase && eraseTarget() === 'vector') { if (ses) unmount(); return; } const it = target(); if (!it || DOC.isHidden(it)) { if (ses) unmount(); return; }
    if (ses && ses.fade) { drop(); } if (!ses || ses.id !== it.id) mount(it);
  }
  function hover(e) { if (!ring) return; const b = isTool(ED.tool) && eff(brush()), sh = b && b.fl && SWEEP.shape(b); const on = b && e && e.pointerType !== 'touch' && !ED.panning; ring.classList.toggle('on', !!on); if (!on) return; const r = ED.stageRect(), d = Math.max(4, b.size * ED.vp.z), s = ring.style; s.width = d + 'px'; s.height = d * (sh ? sh.k : b.eng === 'v' || b.tip === 'round' || b.tip === 'square' || b.tip === 'bristle' ? Math.max(.08, b.asp / 100) : 1) + 'px'; s.transform = `translate(${e.clientX - r.left}px,${e.clientY - r.top}px) translate(-50%,-50%) rotate(${sh ? (e && e.pointerType === 'pen' ? SWEEP.angles([{ tl: tiltOf(e)[0], az: tiltOf(e)[1], tw: e.twist || 0 }], b)[0] * 180 / Math.PI : b.ang) : b.rotBy === 'dir' ? 0 : b.ang}deg)`; s.borderRadius = (sh ? sh.sq : b.tip === 'square') ? '2px' : '50%'; }
  function init() {
    stage = document.getElementById('stage'); ovl = document.getElementById('ovl'); ring = document.createElement('div'); ring.id = 'brushRing'; ring.setAttribute('aria-hidden', 'true'); ovl.after(ring);
    const wrap = document.getElementById('canvasWrap'); wrap.addEventListener('pointermove', e => { if (isTool(ED.tool)) hover(e.target.closest('.dock,section,.btn') ? null : e); }); wrap.addEventListener('pointerleave', () => hover(null));
    ED.on(w => { if (w === 'zoom' || w === 'zooming') viewport(w); if (w === 'tool') { hover(null); refresh(); } });
    DOC.on(w => { if (w === 'all' || w === 'items') { if (ses) { const it = DOC.find(ses.id); if (!it) drop(); else { if (it.v !== ses.v) { if (cur) cancel(); reload(); } place(); } } if (w === 'all') refresh(); tidy(); } if (w === 'sel') refresh(); if (w === 'commit' && live().length) after(); });
    B.on(w => { if (w === 'use' || w === 'set') { if (!cur) refresh(); } }); setTimeout(sweepDB, 9000);
  }
  // painting in the selection: the selection has to be seen while the brush is in the hand
  const wantsSel = () => { const b = ED.tool === 'brush' && brush(); return !!b && b.eng === 'v' && b.mode === 'selection'; };
  return {
    wantsSel, setOf, init, isTool, brush, down, move, up, cancel, reject, fingerPans, note, target, addLayer, clearLayer, mergeLayers, live, hit, markup, masked, asFile, prepare, pack, validPack, validItem, validEr, adopt, png, render, paintTo, heavy, persist, eraseTarget, unerase, stats, seen, hover, refresh, drop,
    versions: VER, isEmpty, has, on: f => subs.add(f), get busy() { return !!cur; }, get session() { return ses; }, get stroke() { return cur; }, pxToDoc, split, nested, alphaAt,
    memory: () => ({ session: ses ? ses.S.bytes() : 0, undo: heavy.bytes || 0, tips: TIPS.bytes(), versions: VER.size }), resetStats: () => Object.assign(stats, { strokes: 0, frames: 0, ms: 0, max: 0, lat: 0, latN: 0, samples: 0, merged: 0, predicted: 0, dabs: 0, px: 0, slow: 0 })
  };
})();
