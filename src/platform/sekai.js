/* ===== Platform: Sekai build =====
   Sekai does not allow browser storage inside games, so everything lives in memory for the session.
   (Sekai's own save bridge is not documented for apps yet; projects can still be kept with Export -> Project JSON.) */
const PLATFORM = (() => {
  const mem = new Map();
  const kv = { get: k => mem.has(k) ? mem.get(k) : null, set: (k, v) => { mem.set(k, String(v)); }, del: k => { mem.delete(k); }, keys: () => [...mem.keys()] };
  /* Host bridge: 'upload_image' {image: dataUrl} -> 'receive_upload_image' {hostUrl} (Sekai's photo helper).
     One request at a time, matched by taskId; a host that does not answer ends in an error, never in silence. */
  let busy = null;
  function uploadImage(dataUrl, ms = 25000) {
    if (busy) return busy;
    busy = new Promise((res, rej) => {
      const taskId = 'img-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      const end = (f, v) => { clearTimeout(t); removeEventListener('message', on); busy = null; f(v); };
      const on = e => {
        const m = e.data; if (e.source !== window.parent || !m || m.origin !== 'sekai_gaming_iframe_api' || m.type !== 'receive_upload_image' || m.taskId !== taskId) return;
        const d = m.data || {}, u = d.hostUrl || (d.data && d.data.hostUrl);
        /^https:\/\//.test(u || '') ? end(res, u) : end(rej, new Error('no-url'));
      };
      const t = setTimeout(() => end(rej, new Error('timeout')), ms);
      addEventListener('message', on);
      window.parent.postMessage({ origin: 'sekai_gaming_iframe_api', type: 'upload_image', taskId, data: { image: dataUrl } }, '*');
    });
    return busy;
  }
  const openUrl = u => { try { if (window.sekaiBridge && typeof window.sekaiBridge.openUrl === 'function') { window.sekaiBridge.openUrl(u); return true; } } catch (e) { } return false; };
  // the frame belongs to the host: sizes come from the page box, not from viewport units
  const fh = () => { const d = document.documentElement; d.style.setProperty('--fh', d.clientHeight + 'px'); d.style.setProperty('--fw', d.clientWidth + 'px'); };
  fh(); addEventListener('resize', fh); if (window.ResizeObserver) new ResizeObserver(fh).observe(document.documentElement);
  return { name: 'sekai', kv, idb: null, persistent: false, uploadImage, openUrl };
})();
