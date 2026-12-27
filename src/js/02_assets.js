/* ===== Asset Store: lazy, per-category chunks embedded as JSON ===== */
const AS = (() => {
  const raw = JSON.parse(U.blob('asset-index'));
  const cats = raw.cats.map(([id, th, en]) => ({ id, th, en }));
  const metas = new Map();
  let list = [];
  const all = [];
  for (const [id, src, e, n, nt, tags, c, kind] of raw.index) {
    const m = { id, src, e, n, nt, tags, cats: c.split(','), kind, prim: c.split(',')[0] };
    m.hay = (n + ' ' + nt + ' ' + tags + ' ' + e + ' ' + c).toLowerCase();
    metas.set(id, m); all.push(m);
  }
  // visible library = everything except hidden legacy ids and merged duplicates
  const visible = m => !m.cats.includes('legacy') && !DEDUP.isAliased(m.id);
  function rebuild() { list = all.filter(visible); return list.length; }
  rebuild();
  const svgs = new Map();         // id -> {vb, s}
  const loaded = new Set();
  function loadChunk(cat) {
    if (loaded.has(cat)) return;
    loaded.add(cat);
    const txt = U.blob('chunk-' + cat); if (!txt) return;
    for (const [id, vb, s] of JSON.parse(txt)) svgs.set(id, { vb, s });
  }
  // user uploads
  let uploads = U.store.get('em.uploads', []);
  const saveUploads = () => DB.mode === 'idb' || DB.mode === 'local' ? DB.set('uploads', uploads) : U.store.set('em.uploads', uploads);
  // after the database is open: move uploads out of the small store (much more room in the database) and register them
  function attachDB() {
    const fromDB = DB.get('uploads', null);
    if (fromDB) { fromDB.forEach(u => { if (!uploads.some(x => x.id === u.id)) uploads.push(u); }); }
    uploads.forEach(u => { if (!metas.has(u.id)) regUpload(u); });
    if (DB.mode === 'idb') { DB.set('uploads', uploads); try { PLATFORM.kv.del('em.uploads'); } catch (e) { } }
    // references to merged / legacy ids are redirected to the kept asset
    favs = new Set([...favs].map(DEDUP.resolve)); saveFavs();
    recent = [...new Set(recent.map(DEDUP.resolve))]; U.store.set('em.recent', recent);
    userColl.forEach(c => c.ids = [...new Set(c.ids.map(DEDUP.resolve))]); saveColl();
    rebuild();
  }
  function regUpload(u) {
    const m = { id: u.id, src: 'mine', e: '', n: u.n, nt: u.n, tags: 'upload mine ของฉัน', cats: ['mine'], kind: '', prim: 'mine', hay: (u.n + ' upload อัปโหลด').toLowerCase() };
    metas.set(u.id, m); svgs.set(u.id, { vb: u.vb, s: u.s });
    if (!all.includes(m)) all.push(m);
    return m;
  }
  uploads.forEach(regUpload);
  let favs = new Set(U.store.get('em.favs', []));

  // an older drawing that this build does not carry falls back to the current drawing of the same emoji
  const current = id => { if (metas.has(id)) return id; const n = id.replace(/^(noto|tw|na)-/, '').replace(/-fe0f/g, ''); return n === id ? id : ['na-' + n, 'tw-' + n, 'tw-' + n + '-fe0f'].find(k => metas.has(k)) || id; };
  function get(id) {
    id = current(DEDUP.resolve(id));
    if (svgs.has(id)) return svgs.get(id);
    const m = metas.get(id);
    if (m) loadChunk(m.prim);
    return svgs.get(id) || null;
  }
  function query({ cat = 'faces', src = 'all', q = '' }) {
    q = q.trim().toLowerCase();
    let out;
    if (q) {
      const words = q.split(/\s+/);
      out = list.filter(m => words.every(w => m.hay.includes(w)));
    } else if (cat === 'fav') out = [...favs].map(i => metas.get(i)).filter(Boolean);
    else if (cat === 'mine') out = list.filter(m => m.src === 'mine');
    else out = list.filter(m => m.cats.includes(cat));
    if (src !== 'all') out = out.filter(m => m.src === src || m.src === 'mine');
    return out;
  }
  function addUpload(name, vb, s) {
    const u = { id: 'up-' + U.uid(), n: name, vb, s };
    uploads.push(u);
    if (!saveUploads()) U.toast(T('io.uploadSession'));
    const m = regUpload(u); rebuild(); return m;
  }
  function removeUpload(id) {
    uploads = uploads.filter(u => u.id !== id); saveUploads();
    const m = metas.get(id); metas.delete(id); const i = all.indexOf(m); if (i >= 0) all.splice(i, 1); favs.delete(id); saveFavs(); rebuild();
  }
  // used when loading a project that embeds assets we do not have
  function ensure(id, data) {
    if (get(id)) return;
    if (data) { svgs.set(id, data); if (!metas.has(id)) metas.set(id, { id, src: 'mine', e: '', n: id, nt: id, tags: '', cats: [], kind: '', prim: 'mine', hay: id }); }
  }
  const saveFavs = () => U.store.set('em.favs', [...favs]);
  /* recently used */
  let recent = U.store.get('em.recent', []);
  function pushRecent(id) { recent = [id, ...recent.filter(x => x !== id)].slice(0, 48); U.store.set('em.recent', recent); }
  /* collections: curated kits (built from the real asset index) + the user's own */
  const has = (m, re) => re.test(m.hay);
  const CURATED = [
    { id: 'k-face', nk: 'coll.face', dk: 'coll.face.d', pick: m => m.cats.includes('components') && ['base', 'eyes', 'mouth'].includes(m.kind) && m.src === 'noto', limit: 240 },
    { id: 'k-monster', nk: 'coll.monster', dk: 'coll.monster.d', pick: m => m.kind === 'hair' || (m.cats.includes('fantasy') && m.src === 'noto'), limit: 60 },
    { id: 'k-wear', nk: 'coll.wear', dk: 'coll.wear.d', pick: m => m.cats.includes('accessories') || (m.cats.includes('clothing') && has(m, /hat|cap|crown|glasses|bow|ribbon/)), limit: 40 },
    { id: 'k-party', nk: 'coll.party', dk: 'coll.party.d', pick: m => m.src === 'noto' && (m.cats.includes('decor') || has(m, /sparkle|star|confetti|balloon|heart/)), limit: 48 },
    { id: 'k-hands', nk: 'coll.hands', dk: 'coll.hands.d', pick: m => m.src === 'noto' && m.cats.includes('body') && has(m, /hand|finger|thumb|fist|wave|clap|palm|arm|muscle/), limit: 48 },
    { id: 'k-cute', nk: 'coll.cute', dk: 'coll.cute.d', pick: m => m.src === 'noto' && (m.cats.includes('catsdogs') || m.cats.includes('animals')) && has(m, /face/), limit: 48 },
  ];
  let userColl = U.store.get('em.coll', []);
  const saveColl = () => U.store.set('em.coll', userColl);
  function collections() {
    return [...userColl.map(c => ({ ...c, desc: T('coll.mine'), user: true, items: c.ids.map(i => metas.get(i)).filter(Boolean) })),
    ...CURATED.map(c => ({ ...c, name: T(c.nk), desc: T(c.dk), items: list.filter(c.pick).slice(0, c.limit) }))];
  }
  function createColl(name) { const c = { id: 'u-' + U.uid(), name, ids: [] }; userColl.unshift(c); saveColl(); return c; }
  function addToColl(cid, id) { const c = userColl.find(x => x.id === cid); if (c && !c.ids.includes(id)) { c.ids.push(id); saveColl(); return true; } return false; }
  function removeFromColl(cid, id) { const c = userColl.find(x => x.id === cid); if (c) { c.ids = c.ids.filter(x => x !== id); saveColl(); } }
  // after a merge: every reference to `drop` now points to `keep`; a merged upload is removed only because the user chose to merge
  function redirect(drop, keep) {
    if (favs.has(drop)) { favs.delete(drop); favs.add(keep); saveFavs(); }
    recent = [...new Set(recent.map(x => x === drop ? keep : x))]; U.store.set('em.recent', recent);
    userColl.forEach(c => c.ids = [...new Set(c.ids.map(x => x === drop ? keep : x))]); saveColl();
    let changed = false; DOC.walk(it => { if (it.kind === 'asset' && it.ref === drop) { it.ref = keep; changed = true; } });
    if (uploads.some(u => u.id === drop)) { uploads = uploads.filter(u => u.id !== drop); saveUploads(); }
    rebuild();
    if (changed) DOC.commit();
  }
  function deleteColl(cid) { userColl = userColl.filter(c => c.id !== cid); saveColl(); }
  return {
    cats, get, query, meta: id => metas.get(current(DEDUP.resolve(id))) || metas.get(id), addUpload, removeUpload, ensure, attachDB, rebuild, redirect,
    allMetas: () => all.slice(), isUpload: id => uploads.some(u => u.id === id), resolve: id => DEDUP.resolve(id),
    catCount: c => list.filter(m => m.cats.includes(c)).length,
    isFav: id => favs.has(id),
    toggleFav(id) { favs.has(id) ? favs.delete(id) : favs.add(id); saveFavs(); return favs.has(id); },
    count: () => list.length,
    label: m => I18N.lang === 'th' ? (m.nt || m.n) : (m.n ? m.n[0].toUpperCase() + m.n.slice(1) : ''),
    catName: c => I18N.lang === 'th' ? c.th : c.en,
    pushRecent, recent: () => recent.map(i => metas.get(i)).filter(Boolean),
    collections, userCollections: () => userColl, createColl, addToColl, removeFromColl, deleteColl
  };
})();
