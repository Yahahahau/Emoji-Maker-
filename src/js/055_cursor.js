/* ===== Cursor manager =====
   Uses the supplied SVG cursor files (embedded as #cursor-data, built by cursors_build.py).
   - Mouse / trackpad (incl. iPad with a pointer device): CSS cursors rasterised from the SVGs at
     1x/2x(/3x), with the measured hotspot, rotated on demand for resize/skew handles.
   - Touch / pen: no permanent cursor. A small indicator follows the finger only while an editing
     gesture runs (move, resize, rotate, skew, warp, perspective, pivot, nodes) and fades out after.
   - Falls back to native CSS cursors when an image cannot be decoded or the user picks "System". */
const CURSOR = (() => {
  let man = {};
  try { man = JSON.parse((document.getElementById('cursor-data') || {}).textContent || '{}'); } catch (e) { man = {}; }
  const prefs = Object.assign({ mode: 'custom', size: 'm', touch: true }, U.store.get('em.cursor', {}));
  const SCALE = { s: 0.84, m: 1, l: 1.24 };
  const imgs = {}, cssCache = new Map(), rasCache = new Map(), listeners = new Set();
  let ready = false, canvasOK = true;
  const svgURL = n => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(man[n].svg);
  const setFn = (() => {
    try { for (const f of ['image-set', '-webkit-image-set']) if (CSS.supports('cursor', `${f}(url("data:,a") 1x) 1 1, auto`)) return f; } catch (e) { }
    return null;
  })();
  // native keyword -> cursor spec
  const KW = { default: 'select', auto: 'select', pointer: 'select', grab: 'grab', grabbing: 'grabbing', move: 'move', 'not-allowed': 'na', crosshair: 'cross', alias: 'rotate', 'ew-resize': 'resize:0', 'ns-resize': 'resize:90', 'nwse-resize': 'resize:45', 'nesw-resize': 'resize:135' };
  const RZ = ['resize-ew', 'resize-nwse', 'resize-ns', 'resize-nesw'], RZN = ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'];

  /* "resize:37" -> { n: 'resize-nwse', a: -8, fb: 'nwse-resize' } */
  function resolve(spec) {
    spec = KW[spec] || spec || 'select';
    const [k, arg] = String(spec).split(':'), a = arg == null ? 0 : ((+arg % 180) + 180) % 180;
    if (k === 'resize') {
      const i = Math.round(a / 45) % 4; let rem = a - i * 45; if (rem > 90) rem -= 180;
      if (Math.abs(rem) < 4) rem = 0;
      return { n: RZ[i], a: Math.round(rem / 5) * 5, fb: RZN[i] };
    }
    if (k === 'skew') {
      const v = a > 45 && a < 135, rem0 = v ? a - 90 : (a > 90 ? a - 180 : a), rem = Math.abs(rem0) < 4 ? 0 : Math.round(rem0 / 5) * 5;
      return { n: v ? 'skew-v' : 'skew-h', a: rem, fb: v ? 'ns-resize' : 'ew-resize' };
    }
    const m = man[k];
    return { n: k, a: 0, fb: m ? m.fallback : (k in KW ? k : 'default') };
  }
  const boxSize = n => Math.min(32, Math.round(man[n].size * SCALE[prefs.size] || man[n].size));

  /* draw cursor n rotated by a° into an S×S CSS-px box at device scale k */
  function raster(n, a, k) {
    const key = n + '|' + a + '|' + k + '|' + prefs.size;
    if (rasCache.has(key)) return rasCache.get(key);
    const m = man[n], im = imgs[n]; let out = null;
    if (m && im && canvasOK) {
      try {
        const S = boxSize(n), [x0, y0, x1, y1] = m.bbox, bw = x1 - x0, bh = y1 - y0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
        const r = a * Math.PI / 180, co = Math.cos(r), si = Math.sin(r);
        const sc = (S - 1.5) / Math.max(bw * Math.abs(co) + bh * Math.abs(si), bw * Math.abs(si) + bh * Math.abs(co));
        const P = Math.round(S * k), c = document.createElement('canvas'); c.width = c.height = P;
        const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
        g.scale(k, k); g.translate(S / 2, S / 2); g.rotate(r); g.scale(sc, sc); g.translate(-cx, -cy);
        g.drawImage(im, 0, 0, m.vb[0], m.vb[1]);
        const hx0 = (m.hot[0] - cx) * sc, hy0 = (m.hot[1] - cy) * sc;
        const hx = U.clamp(Math.round(S / 2 + hx0 * co - hy0 * si), 0, S - 1), hy = U.clamp(Math.round(S / 2 + hx0 * si + hy0 * co), 0, S - 1);
        out = { url: c.toDataURL('image/png'), hx, hy, S };
      } catch (e) { canvasOK = false; out = null; }   // e.g. a tainted canvas: fall back to the SVG itself
    }
    rasCache.set(key, out); return out;
  }

  /* CSS cursor value for a spec ("select", "resize:30", native keyword…) */
  function css(spec) {
    const key = String(spec) + '|' + prefs.mode + '|' + prefs.size + '|' + ready;
    if (cssCache.has(key)) return cssCache.get(key);
    const { n, a, fb } = resolve(spec);
    let v = fb;
    if (prefs.mode !== 'system' && ready && man[n] && imgs[n]) {
      const r1 = raster(n, a, 1);
      if (r1) {
        const hi = [2]; if ((window.devicePixelRatio || 1) > 2) hi.push(3);
        if (setFn) {
          const parts = [`url("${r1.url}") 1x`]; hi.forEach(k => { const r = raster(n, a, k); if (r) parts.push(`url("${r.url}") ${k}x`); });
          v = `${setFn}(${parts.join(', ')}) ${r1.hx} ${r1.hy}, url("${r1.url}") ${r1.hx} ${r1.hy}, ${fb}`;
          if (!CSS.supports('cursor', v)) v = `url("${r1.url}") ${r1.hx} ${r1.hy}, ${fb}`;
        } else v = `url("${r1.url}") ${r1.hx} ${r1.hy}, ${fb}`;
      } else if (!a) {
        // no canvas: the SVG file itself as the cursor image (scaled hotspot)
        const m = man[n], S = boxSize(n), k = S / Math.max(m.vb[0], m.vb[1]);
        v = `url("${svgURL(n)}") ${Math.round(m.hot[0] * k)} ${Math.round(m.hot[1] * k)}, ${fb}`;
      }
    }
    cssCache.set(key, v); return v;
  }

  /* app-wide CSS variables used by style.css (each var has a native fallback) */
  const VARS = { select: 'select', grab: 'grab', grabbing: 'grabbing', move: 'move', na: 'na', draw: 'draw', cross: 'cross' };
  function applyVars() {
    const st = document.documentElement.style;
    for (const [v, s] of Object.entries(VARS)) {
      if (prefs.mode === 'system' || !ready) st.removeProperty('--cur-' + v); else st.setProperty('--cur-' + v, css(s));
    }
    document.documentElement.classList.toggle('cur-custom', prefs.mode !== 'system' && ready);
  }

  /* ---------- locked cursor during an interaction (any element under the pointer) ---------- */
  let lockOwner = null;
  function lock(spec, owner = 'editor') {
    lockOwner = owner;
    document.documentElement.style.setProperty('--cur', css(spec));
    document.documentElement.classList.add('cur-lock');
  }
  function unlock(owner) {
    if (owner && lockOwner && owner !== lockOwner) return;
    lockOwner = null; document.documentElement.classList.remove('cur-lock');
  }

  /* ---------- touch / pen feedback ---------- */
  const T = { el: null, img: null, id: null, x: 0, y: 0, raf: 0, hideT: 0, spec: null };
  const TOUCH_MAP = { grabbing: 'move', grab: 'move' };
  function touchEl() {
    if (T.el) return T.el;
    T.el = document.createElement('div'); T.el.id = 'touchCur'; T.el.setAttribute('aria-hidden', 'true');
    T.img = document.createElement('img'); T.img.alt = ''; T.img.draggable = false; T.el.appendChild(T.img);
    document.body.appendChild(T.el); return T.el;
  }
  const place = () => { T.raf = 0; if (T.el) T.el.style.transform = `translate3d(${Math.round(T.x)}px,${Math.round(T.y)}px,0)`; };
  function touchShow(spec, e) {
    if (!e || e.pointerType === 'mouse' || !prefs.touch || !ready) return;
    spec = TOUCH_MAP[spec] || spec;
    const { n, a } = resolve(spec); if (!man[n]) return;
    const el = touchEl(), S = Math.round(boxSize(n) * 1.45);
    if (T.spec !== spec) {
      T.spec = spec; const r = raster(n, a, Math.max(2, Math.ceil(window.devicePixelRatio || 1)));
      T.img.src = r ? r.url : svgURL(n); T.img.style.transform = r ? '' : `rotate(${a}deg)`;
      T.img.style.width = T.img.style.height = S + 'px';
    }
    clearTimeout(T.hideT); T.id = e.pointerId;
    // sit up-left of the finger so it is not hidden under it
    T.ox = -S - 18; T.oy = -S - 30; T.x = e.clientX + T.ox; T.y = e.clientY + T.oy; place();
    el.classList.add('show'); document.documentElement.classList.add('touch-cur');
  }
  function touchHide() {
    if (!T.el || T.id == null) return;
    T.id = null; T.el.classList.remove('show'); document.documentElement.classList.remove('touch-cur');
    clearTimeout(T.hideT); T.hideT = setTimeout(() => { T.spec = null; }, 220);
  }
  const touchActive = () => T.id != null;

  /* ---------- input-modality tracking (mouse / touch / pen, hybrids) ---------- */
  let lastType = matchMedia('(any-pointer:fine)').matches && !matchMedia('(pointer:coarse)').matches ? 'mouse' : 'touch';
  function setType(t) { if (t === lastType) return; lastType = t; document.documentElement.dataset.input = t; }

  function init() {
    document.documentElement.dataset.input = lastType;
    const opt = { capture: true, passive: true };
    addEventListener('pointerdown', e => { setType(e.pointerType || 'mouse'); }, opt);
    addEventListener('pointermove', e => {
      if (e.pointerType === 'mouse' && lastType !== 'mouse' && (e.movementX || e.movementY)) setType('mouse');
      if (T.id === e.pointerId) { T.x = e.clientX + T.ox; T.y = e.clientY + T.oy; if (!T.raf) T.raf = requestAnimationFrame(place); }
    }, opt);
    const end = e => { if (T.id === e.pointerId) touchHide(); };
    addEventListener('pointerup', end, opt); addEventListener('pointercancel', end, opt);
    // never leave a cursor or indicator stuck
    addEventListener('blur', () => { touchHide(); unlock(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { touchHide(); unlock(); } });
    addEventListener('pointerup', e => { if (!e.buttons) requestAnimationFrame(() => { if (lockOwner === 'editor' && typeof ED !== 'undefined' && !ED.interacting()) unlock(); }); }, opt);

    const names = Object.keys(man);
    return Promise.all(names.map(n => new Promise(res => {
      const im = new Image();
      im.onload = () => { imgs[n] = im; res(); }; im.onerror = () => res();
      im.src = svgURL(n);
    }))).then(() => {
      ready = names.some(n => imgs[n]); cssCache.clear(); applyVars();
      listeners.forEach(f => f('ready'));
    });
  }
  function setPref(k, v) {
    prefs[k] = v; U.store.set('em.cursor', prefs); cssCache.clear(); rasCache.clear(); T.spec = null; applyVars();
    listeners.forEach(f => f('prefs'));
  }
  return {
    init, css, resolve, lock, unlock, touchShow, touchHide, touchActive, setPref, prefs, on: f => listeners.add(f),
    get ready() { return ready; }, get input() { return lastType; }, names: () => Object.keys(man), info: n => man[n] && { file: man[n].file, substitute: man[n].substitute, hot: man[n].hot, size: boxSize(n) },
    _debug: { raster, imgs, setFn: () => setFn },
  };
})();
