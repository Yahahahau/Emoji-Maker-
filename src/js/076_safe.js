/* ===== Safety net: automatic versions, crash guard, version history =====
   Versions live in the database (or memory where a host allows no storage). A version is taken while the
   person works, before anything replaces the whole artboard, and right after an unexpected error. */
const SAFE = (() => {
  const { esc } = U, KEY = 'versions', MAX = 14, EVERY = 90e3;
  let lastJSON = '', lastT = 0, dirty = false;
  const list = () => DB.get(KEY, []);
  function backup(why = 'auto') {
    if (!DOC.items.length) return false;
    const j = JSON.stringify(DOC.items); if (j === lastJSON) return false;
    const l = list(); if (l[0] && JSON.stringify(l[0].data.items) === j) { lastJSON = j; return false; }
    l.unshift({ id: U.uid(), t: Date.now(), why, data: IO.projectData(IO.projectName()) });
    DB.set(KEY, l.slice(0, MAX)); lastJSON = j; lastT = Date.now(); dirty = false; return true;
  }
  /* ---- errors: keep the work, tell the person once, keep running ---- */
  let told = 0; const log = [];
  function report(err, where) {
    const msg = String(err && err.message || err || '');
    if (!msg || /ResizeObserver loop|^Script error\.?$|AbortError/.test(msg)) return;
    log.push({ t: Date.now(), where, msg }); if (log.length > 30) log.shift();
    try { backup('error'); } catch (e) { }
    if (Date.now() - told > 20000) { told = Date.now(); try { U.toast(T('safe.err'), 6000, { label: T('safe.history'), run: open }); } catch (e) { } }
  }
  addEventListener('error', e => report(e.error || e.message, 'error'));
  addEventListener('unhandledrejection', e => report(e.reason, 'promise'));

  function open() {
    const l = list(), loc = I18N.lang === 'th' ? 'th-TH' : 'en-GB';
    const pic = v => { try { return `<svg viewBox="0 0 ${DOC.W} ${DOC.H}" xmlns="http://www.w3.org/2000/svg">${v.data.items.map(i => R.full(i, 'v' + v.id)).join('')}</svg>`; } catch (e) { return ''; } };
    IO.openModal(`<h3>${esc(T('safe.history'))}<button class="btn sq" data-close aria-label="${esc(T('common.close'))}">${icon('x')}</button></h3><p class="note" style="margin-top:0">${esc(T(PLATFORM.persistent ? 'safe.note' : 'safe.noteMem'))}</p>
      ${l.length ? `<div class="projList">${l.map(v => `<button class="proj" data-ver="${v.id}"><div class="pt">${pic(v)}</div><b>${esc(new Date(v.t).toLocaleString(loc, { dateStyle: 'short', timeStyle: 'short' }))}</b><div class="note">${esc(T('safe.why.' + v.why))}</div></button>`).join('')}</div>` : `<div class="empty">${esc(T('safe.empty'))}</div>`}`, b => {
      b.onclick = e => {
        if (e.target.closest('[data-close]')) return IO.closeModal();
        const n = e.target.closest('[data-ver]'); if (!n) return; const v = list().find(k => k.id === n.dataset.ver); if (!v) return;
        backup('replace'); try { ED.cancelMode(); IO.loadData(v.data, true); IO.closeModal(); ED.fit(0, true); U.toast(T('safe.restored'), 5000, { label: T('top.undo'), run: () => DOC.undo() }); } catch (err) { U.toast(err.message); }
      };
    });
  }
  function init() {
    DOC.on(w => { if (w === 'commit') { dirty = true; if (Date.now() - lastT > EVERY) { if (!lastT) lastT = Date.now(); else backup(); } } });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && dirty) backup(); });
  }
  return { init, backup, open, list, report, log };
})();
