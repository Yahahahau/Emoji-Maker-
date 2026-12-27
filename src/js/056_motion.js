/* ===== Motion: one spring model for the whole interface =====
   MOTION.spring   - interruptible JS spring (sheets, viewport, parts on the canvas)
   MOTION.tune     - turns a theme's bounce into the CSS easing --ease (linear() samples of the same spring)
   MOTION.watch    - sliding highlight behind the active button of segmented controls, dock and navigation
   MOTION.flip     - list rows glide to their new place after a re-render
   Everything becomes instant when the system or the app asks for reduced motion. */
const MOTION = (() => {
  const mq = matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = () => mq.matches || document.documentElement.classList.contains('reduce');
  let bounce = .3, easing = 'cubic-bezier(.2,.8,.2,1)';

  function spring({ from = 0, to = 1, v = 0, dur = .42, b = bounce, step, done }) {
    let x = from, vel = v, last = 0, raf = 0, target = to, live = true;
    const w = 2 * Math.PI / dur, k = w * w, c = 2 * (1 - b) * w;
    const eps = Math.max(Math.abs(to - from) * .0015, .0015);
    const stop = () => { live = false; cancelAnimationFrame(raf); };
    if (reduced()) { step && step(to); done && done(); return { stop() { }, to() { }, get x() { return to; }, get v() { return 0; } }; }
    const tick = now => {
      if (!live) return;
      let dt = last ? Math.min(.05, (now - last) / 1000) : 1 / 60; last = now;
      for (; dt > 0; dt -= 1 / 240) { const h = Math.min(dt, 1 / 240); vel += (-k * (x - target) - c * vel) * h; x += vel * h; }
      if (Math.abs(x - target) < eps && Math.abs(vel) < eps * 40) { live = false; step(target); done && done(); return; }
      step(x); raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return { stop, to(t) { target = t; }, get x() { return x; }, get v() { return vel; } };
  }

  // the same spring as a CSS easing, so plain transitions overshoot like the JS ones
  function tune(b) {
    bounce = b;
    const z = 1 - b, decay = 6.4, w0 = decay / z, wd = w0 * Math.sqrt(1 - z * z), pts = [];
    for (let i = 0; i <= 28; i++) { const t = i / 28; pts.push(i === 28 ? 1 : +(1 - Math.exp(-decay * t) * (Math.cos(wd * t) + decay / wd * Math.sin(wd * t))).toFixed(4)); }
    const css = `linear(${pts.join(',')})`;
    easing = window.CSS && CSS.supports('transition-timing-function', css) ? css : `cubic-bezier(.3,${(1.1 + b).toFixed(2)},.5,1)`;
    document.documentElement.style.setProperty('--ease', easing);
  }

  /* ---- sliding highlight ---- */
  const last = new Map();
  const keyOf = el => el.id || Object.keys((el.querySelector('button') || {}).dataset || {})[0] || 'seg';
  function place(el) {
    const on = el.querySelector(':scope > button.on:not(.fab)'); let pill = el.querySelector(':scope > .ind');
    if (!pill) { pill = document.createElement('i'); pill.className = 'ind'; pill.setAttribute('aria-hidden', 'true'); el.prepend(pill); el.classList.add('hasInd'); }
    const key = keyOf(el);
    if (!on || !on.offsetWidth) { pill.style.opacity = 0; last.delete(key); return; }
    const r = { left: on.offsetLeft, top: on.offsetTop, width: on.offsetWidth, height: on.offsetHeight }, p = last.get(key);
    const px = o => ({ left: o.left + 'px', top: o.top + 'px', width: o.width + 'px', height: o.height + 'px' });
    Object.assign(pill.style, px(r), { opacity: 1 }); last.set(key, r);
    if (reduced() || (p && p.left === r.left && p.top === r.top && p.width === r.width)) return;
    pill.getAnimations().forEach(a => a.cancel());
    if (p) pill.animate([px(p), px(r)], { duration: 440, easing });
    else pill.animate([{ transform: 'scale(.5)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 300, easing });
  }
  let queued = false;
  const SEGS = '.seg,#toolDock,#mNav';
  function scan() { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; document.querySelectorAll(SEGS).forEach(el => { if (el.offsetParent !== null || el.id === 'mNav') place(el); }); }); }
  function watch() {
    const mo = new MutationObserver(ms => { if (ms.some(m => !(m.target.classList && (m.target.classList.contains('ind') || m.target.classList.contains('rplL'))))) scan(); });
    ['library', 'inspector', 'modalBox', 'penPop', 'mNav', 'toolDock'].forEach(id => { const el = document.getElementById(id); if (el) mo.observe(el, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] }); });
    addEventListener('resize', () => { last.clear(); scan(); }); scan();
    let t = 0; const ro = new ResizeObserver(() => { clearTimeout(t); t = setTimeout(scan, 90); }); ['library', 'inspector'].forEach(id => { const el = document.getElementById(id); if (el) ro.observe(el); }); // a side panel opening changes the width of its tabs
  }

  /* ---- list rows ---- */
  function flip(root, sel, attr, render) {
    const rows = () => [...root.querySelectorAll(sel)];
    const old = new Map(), before = rows();
    if (reduced() || before.length > 90) { render(); return; }
    before.forEach(r => old.set(r.getAttribute(attr), r.offsetTop));
    render();
    if (!old.size) return;
    rows().forEach(r => {
      const y = old.get(r.getAttribute(attr));
      if (y == null) r.animate([{ opacity: 0, transform: 'translateX(-14px) scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 360, easing });
      else if (Math.abs(y - r.offsetTop) > 1) r.animate([{ transform: `translateY(${y - r.offsetTop}px)` }, { transform: 'none' }], { duration: 400, easing });
    });
  }

  /* ---- parts on the artboard: pop in, shrink out ---- */
  const running = new Map();
  function popItem(it, delay = 0) {
    const n = R.nodes.get(it.id); if (!n || reduced()) return;
    const prev = running.get(it.id); if (prev) prev();
    let dead = false, s = null;
    const set = k => { const cur = DOC.find(it.id); if (cur && R.nodes.get(it.id) === n) n.g.setAttribute('transform', TF.svgTransform(cur) + (k === 1 ? '' : ` scale(${Math.max(.001, k).toFixed(4)})`)); };
    set(.001);
    const go = () => { if (!dead) s = spring({ from: .35, to: 1, dur: .46, b: Math.min(.55, bounce + .15), step: set, done: () => running.delete(it.id) }); };
    const t = setTimeout(go, delay);
    running.set(it.id, () => { dead = true; clearTimeout(t); s && s.stop(); set(1); running.delete(it.id); });
  }
  const settle = () => [...running.values()].forEach(f => f());
  function exitNode(g) {
    const fx = document.getElementById('fxLayer'), base = g.getAttribute('transform') || '';
    if (!fx || reduced() || fx.childElementCount > 14) { g.remove(); return; }
    g.removeAttribute('data-id'); g.removeAttribute('data-top'); g.querySelectorAll('[data-id]').forEach(e => e.removeAttribute('data-id'));
    fx.appendChild(g); const t0 = performance.now();
    const step = now => { const k = Math.min(1, (now - t0) / 190); if (k >= 1) { g.remove(); return; } g.setAttribute('transform', `${base} scale(${(1 - k * k * .85).toFixed(3)})`); g.setAttribute('opacity', (1 - k).toFixed(3)); requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  return { spring, tune, watch, scan, flip, popItem, settle, exitNode, reduced, get bounce() { return bounce; }, get easing() { return easing; } };
})();
