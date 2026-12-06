/* ===== DB: key/value store on the platform database (PLATFORM.idb), falling back to PLATFORM.kv, then memory =====
   Everything is loaded into memory once at boot (DB.ready), so reads stay synchronous for the UI;
   writes are persisted in the background. */
const DB = (() => {
  const NAME = 'svg-emoji-maker', STORE = 'kv', VER = 1;
  const cache = new Map();
  let idb = null, mode = 'memory';
  const listeners = new Set();
  function openIDB() {
    return new Promise((res, rej) => {
      if (!PLATFORM.idb) return rej(new Error('no db'));
      let req;
      try { req = PLATFORM.idb.open(NAME, VER); } catch (e) { return rej(e); }
      req.onupgradeneeded = () => { const d = req.result; if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE); };
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
      req.onblocked = () => rej(new Error('blocked'));
    });
  }
  function all(d) {
    return new Promise((res, rej) => {
      const out = new Map();
      const tx = d.transaction(STORE, 'readonly'), st = tx.objectStore(STORE);
      const rq = st.openCursor();
      rq.onsuccess = () => { const c = rq.result; if (c) { out.set(c.key, c.value); c.continue(); } else res(out); };
      rq.onerror = () => rej(rq.error);
    });
  }
  const ready = (async () => {
    try {
      idb = await Promise.race([openIDB(), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 2500))]);
      (await all(idb)).forEach((v, k) => cache.set(k, v));
      mode = 'idb';
    } catch (e) {
      idb = null; mode = PLATFORM.persistent ? 'local' : 'memory';
      try { PLATFORM.kv.keys().forEach(k => { if (k.startsWith('emdb.')) cache.set(k.slice(5), JSON.parse(PLATFORM.kv.get(k))); }); } catch (e2) { mode = 'memory'; }
    }
    return mode;
  })();
  function persist(key, val) {
    if (mode === 'idb' && idb) {
      try {
        const tx = idb.transaction(STORE, 'readwrite'), st = tx.objectStore(STORE);
        val === undefined ? st.delete(key) : st.put(val, key);
        tx.onerror = () => console.warn('DB write failed', tx.error);
      } catch (e) { console.warn('DB write failed', e); }
    } else if (mode === 'local') {
      try { val === undefined ? PLATFORM.kv.del('emdb.' + key) : PLATFORM.kv.set('emdb.' + key, JSON.stringify(val)); } catch (e) { }
    }
  }
  const clone = v => v === undefined ? v : JSON.parse(JSON.stringify(v));
  return {
    ready,
    get mode() { return mode; },
    get: (key, def) => cache.has(key) ? clone(cache.get(key)) : def,
    set(key, val) { cache.set(key, clone(val)); persist(key, clone(val)); listeners.forEach(f => f(key)); return true; },
    del(key) { cache.delete(key); persist(key, undefined); listeners.forEach(f => f(key)); },
    keys: () => [...cache.keys()],
    on: f => listeners.add(f)
  };
})();
