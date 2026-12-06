/* ===== Ripple: Material-style press feedback on buttons =====
   One delegated listener. The ripple lives in its own clipped layer inside the button
   (border-radius inherited), so tooltips/badges on the button are never clipped and the button's
   own layout is untouched. Expands from the pointer while pressed, fades on release; keyboard
   activation gets a centred ripple. Off when the system or the app asks for reduced motion. */
const RIPPLE = (() => {
  const SEL = 'button, .btn, [role=button], summary, .tile, label.toggle';
  const SKIP = '#stage, #ovl, .sld, .sldTrack, .csSV, .csBar, input, textarea, select, [data-noripple], .sw, .cbtn, .csS';
  const MAX = 4;
  const mq = matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = () => mq.matches || document.documentElement.classList.contains('reduce');
  const live = new Map();   // pointerId -> ripple element

  function host(t) {
    const h = t && t.closest && t.closest(SEL);
    if (!h || h.closest(SKIP) || h.disabled || h.getAttribute('aria-disabled') === 'true') return null;
    const r = h.getBoundingClientRect(); if (r.width < 8 || r.height < 8) return null;
    return h;
  }
  function layer(h) {
    let L = h.querySelector(':scope > .rplL');
    if (!L) {
      if (getComputedStyle(h).position === 'static') h.classList.add('rplPos');
      L = document.createElement('span'); L.className = 'rplL'; L.setAttribute('aria-hidden', 'true'); h.appendChild(L);
    }
    return L;
  }
  function spawn(h, x, y) {
    const r = h.getBoundingClientRect(), L = layer(h);
    const px = x == null ? r.width / 2 : x - r.left, py = y == null ? r.height / 2 : y - r.top;
    const rad = Math.hypot(Math.max(px, r.width - px), Math.max(py, r.height - py));
    while (L.children.length >= MAX) L.firstChild.remove();
    const el = document.createElement('span'); el.className = 'rpl';
    el.style.cssText = `left:${px - rad}px;top:${py - rad}px;width:${rad * 2}px;height:${rad * 2}px`;
    L.appendChild(el);
    const dur = Math.min(520, 260 + rad * 1.6);
    el._grow = el.animate([{ transform: 'scale(.08)', opacity: 1 }, { transform: 'scale(1)', opacity: 1 }], { duration: dur, easing: 'cubic-bezier(.2,.7,.25,1)', fill: 'forwards' });
    el._t0 = performance.now(); el._dur = dur; el._host = h;
    return el;
  }
  function release(el) {
    if (!el || el._out) return; el._out = true;
    // let the expansion reach at least ~60% before fading so quick taps still read as a ripple
    const wait = Math.max(0, el._dur * 0.45 - (performance.now() - el._t0));
    setTimeout(() => {
      const a = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, easing: 'ease-out', fill: 'forwards' });
      a.onfinish = () => el.remove();
    }, wait);
    setTimeout(() => el.remove(), wait + 900);   // safety net
  }
  function init() {
    document.addEventListener('pointerdown', e => {
      if (e.button > 0 || reduced()) return;
      const h = host(e.target); if (!h) return;
      release(live.get(e.pointerId));
      live.set(e.pointerId, spawn(h, e.clientX, e.clientY));
    }, { passive: true });
    const end = e => { const el = live.get(e.pointerId); if (el) { live.delete(e.pointerId); release(el); } };
    ['pointerup', 'pointercancel'].forEach(t => document.addEventListener(t, end, { passive: true, capture: true }));
    // finger drifts off a button / scroll starts: fade
    document.addEventListener('pointerleave', e => { const el = live.get(e.pointerId); if (el && e.target === el._host) end(e); }, { passive: true, capture: true });
    addEventListener('blur', () => { live.forEach(release); live.clear(); });
    document.addEventListener('keydown', e => {
      if ((e.key !== 'Enter' && e.key !== ' ') || e.repeat || reduced()) return;
      const h = host(document.activeElement); if (!h || h !== document.activeElement) return;
      release(spawn(h));
    });
  }
  return { init, _host: host };
})();
