/* ===== Platform: Sekai build =====
   Sekai does not allow browser storage inside games, so everything lives in memory for the session.
   (Sekai's own save bridge is not documented for apps yet; projects can still be kept with Export -> Project JSON.) */
const PLATFORM = (() => {
  const mem = new Map();
  const kv = { get: k => mem.has(k) ? mem.get(k) : null, set: (k, v) => { mem.set(k, String(v)); }, del: k => { mem.delete(k); }, keys: () => [...mem.keys()] };
  return { name: 'sekai', kv, idb: null, persistent: false };
})();
