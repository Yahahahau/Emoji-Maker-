/* ===== Platform: normal web build (artifact, GitHub Pages, any browser) =====
   PLATFORM.kv  - small synchronous string store (settings, autosave)
   PLATFORM.idb - IndexedDB factory for larger data (uploads, projects), or null */
const PLATFORM = (() => {
  let ls = null; try { ls = window.localStorage; ls.getItem('x'); } catch (e) { ls = null; }
  const mem = new Map();
  const kv = ls ? {
    get: k => ls.getItem(k), set: (k, v) => ls.setItem(k, v), del: k => ls.removeItem(k),
    keys: () => { const o = []; for (let i = 0; i < ls.length; i++) o.push(ls.key(i)); return o; }
  } : { get: k => mem.has(k) ? mem.get(k) : null, set: (k, v) => { mem.set(k, String(v)); }, del: k => { mem.delete(k); }, keys: () => [...mem.keys()] };
  let idb = null; try { idb = window.indexedDB || null; } catch (e) { idb = null; }
  return { name: 'web', kv, idb, persistent: !!ls };
})();
