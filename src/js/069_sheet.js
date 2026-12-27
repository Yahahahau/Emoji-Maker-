/* ===== Bottom sheets (phones): spring-driven, draggable, three stops (closed / half / full) =====
   Follows the finger 1:1, rubber-bands past the top stop, keeps the release velocity and settles on the
   stop the throw points at. Content is padded to the visible part only once the sheet is at rest. */
const SHEET = (() => {
  const EXTRA = 60;               // the panel continues below the screen edge, so overshoot never shows a gap
  let cur = null, onClose = null, onRest = null;
  // inline !important: some hosts add their own !important rules for panel height and visibility
  const css = (p, k, v) => v === '' ? p.style.removeProperty(k) : p.style.setProperty(k, v, 'important');
  const st = new Map();           // panel -> {y, H, half, spring}
  const bg = () => document.getElementById('sheetBg');
  function measure(p) {
    const vh = innerHeight, lib = p.id === 'library';
    const H = Math.max(200, vh - 62), half = Math.min(H, lib ? (vh <= 820 ? Math.min(vh * .62, 560) : Math.min(vh * .56, 600)) : Math.min(vh * .54, 560));
    const s = st.get(p) || { y: H + EXTRA, snap: 'closed' }; Object.assign(s, { H, half: Math.round(half) }); st.set(p, s);
    css(p, 'height', H + EXTRA + 'px');
    return s;
  }
  const yOf = (s, snap) => snap === 'full' ? 0 : snap === 'half' ? s.H - s.half : s.H + EXTRA;
  function put(p, s, y) {
    s.y = y; css(p, 'transform', `translateY(${y.toFixed(2)}px)`);
    if (p === cur) bg().style.opacity = U.clamp((s.H - y) / s.half, 0, 1);
  }
  const pad = (p, s, y) => { css(p, 'padding-bottom', EXTRA + Math.max(0, y) + 'px'); };
  function go(p, snap, v = 0) {
    const s = st.get(p) || measure(p); s.spring && s.spring.stop();
    s.snap = snap; const to = yOf(s, snap);
    if (snap === 'closed') p.classList.remove('open'); else { p.classList.add('open'); if (to < s.y) pad(p, s, to); }
    p.classList.add('moving'); css(p, 'visibility', 'visible');
    s.spring = MOTION.spring({
      from: s.y, to, v, dur: snap === 'closed' ? .34 : .42, b: snap === 'closed' ? 0 : Math.min(.32, MOTION.bounce), step: y => put(p, s, y),
      done: () => { p.classList.remove('moving'); s.spring = null; if (snap === 'closed') { css(p, 'padding-bottom', ''); css(p, 'visibility', 'hidden'); } else pad(p, s, to); }
    });
    if (snap !== 'closed' && onRest) onRest(p, s.H - to);
  }
  function open(p, snap = 'half') {
    const old = cur; cur = p; measure(p);
    if (old && old !== p) go(old, 'closed');
    bg().classList.add('show'); go(p, snap);
  }
  function close(v = 0) { if (!cur) return; const p = cur; cur = null; go(p, 'closed', v); const b = bg(); b.classList.remove('show'); b.style.opacity = ''; }
  // desktop layout: remove everything the sheets set inline
  function reset() { cur = null; bg().classList.remove('show'); bg().style.opacity = ''; st.forEach((s, p) => { s.spring && s.spring.stop(); p.classList.remove('open', 'moving'); ['transform', 'height', 'padding-bottom', 'visibility'].forEach(k => css(p, k, '')); }); st.clear(); }
  function init(handlers) {
    onClose = handlers.close; onRest = handlers.rest;
    document.querySelectorAll('.grabZone').forEach(g => {
      const p = g.parentElement; let d = null;
      g.addEventListener('pointerdown', e => {
        if (p !== cur || e.target.closest('button,input')) return;
        const s = st.get(p); s.spring && s.spring.stop(); s.spring = null;
        d = { y0: e.clientY, sy: s.y, t: e.timeStamp, y: e.clientY, v: 0, moved: false }; g.setPointerCapture(e.pointerId); p.classList.add('moving'); pad(p, s, 0);
      });
      g.addEventListener('pointermove', e => {
        if (!d) return; const s = st.get(p), dt = Math.max(1, e.timeStamp - d.t);
        d.v = d.v * .6 + (e.clientY - d.y) / dt * 1000 * .4; d.y = e.clientY; d.t = e.timeStamp; if (Math.abs(e.clientY - d.y0) > 4) d.moved = true;
        let y = d.sy + e.clientY - d.y0; if (y < 0) y = -EXTRA * (1 - 1 / (1 - y / 160)); put(p, s, y);
      });
      const end = e => {
        if (!d) return; const s = st.get(p), k = d; d = null;
        if (!k.moved) { go(p, s.snap === 'full' ? 'half' : 'full'); return; }   // a tap on the handle toggles the height
        const aim = s.y + k.v * .16, stops = [['full', 0], ['half', s.H - s.half], ['closed', s.H]];
        // from full height a flick stops at half first, unless the sheet was really dragged past it
        if (s.snap === 'full' && s.y < s.H - s.half + 60) stops.pop();
        const best = stops.reduce((a, b) => Math.abs(b[1] - aim) < Math.abs(a[1] - aim) ? b : a)[0];
        if (best === 'closed') onClose(k.v); else go(p, best, k.v);
      };
      g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end);
    });
    addEventListener('resize', () => { if (cur) { const s = measure(cur); go(cur, s.snap === 'closed' ? 'half' : s.snap); } });
  }
  return { init, open, close, reset, get current() { return cur; }, visible: p => { const s = st.get(p); return s && s.snap !== 'closed' ? s.H - yOf(s, s.snap) : 0; } };
})();
