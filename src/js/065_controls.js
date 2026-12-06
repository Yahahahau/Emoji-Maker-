/* ===== Reusable controls: colour maths (CLR), custom slider (SL), palettes (PAL), Color Studio (CS) ===== */

/* ---------- colour maths ---------- */
const CLR = (() => {
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const hx = n => Math.round(clamp(n, 0, 255)).toString(16).padStart(2, '0');
  // parse #rgb, #rgba, #rrggbb, #rrggbbaa, rgb()/rgba(), hsl()/hsla(), white/black/none → {r,g,b,a} or null
  function parse(s) {
    if (s == null) return null;
    s = String(s).trim().toLowerCase();
    if (s === 'white') return { r: 255, g: 255, b: 255, a: 1 };
    if (s === 'black') return { r: 0, g: 0, b: 0, a: 1 };
    let m = s.match(/^#?([0-9a-f]{3,8})$/);
    if (m) {
      let h = m[1];
      if (h.length === 3 || h.length === 4) h = [...h].map(c => c + c).join('');
      if (h.length !== 6 && h.length !== 8) return null;
      return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: h.length === 8 ? Math.round(parseInt(h.slice(6, 8), 16) / 255 * 1000) / 1000 : 1 };
    }
    m = s.match(/^rgba?\(\s*([\d.]+)%?[\s,]+([\d.]+)%?[\s,]+([\d.]+)%?(?:[\s,/]+([\d.]+)(%?))?\s*\)$/);
    if (m) return { r: +m[1], g: +m[2], b: +m[3], a: m[4] == null ? 1 : m[5] ? m[4] / 100 : +m[4] };
    m = s.match(/^hsla?\(\s*([\d.-]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%(?:[\s,/]+([\d.]+)(%?))?\s*\)$/);
    if (m) { const c = hsl2rgb(+m[1], +m[2], +m[3]); c.a = m[4] == null ? 1 : m[5] ? m[4] / 100 : +m[4]; return c; }
    return null;
  }
  const toHex = (c, withAlpha = true) => '#' + hx(c.r) + hx(c.g) + hx(c.b) + (withAlpha && c.a < 1 ? hx(c.a * 255) : '');
  function rgb2hsv({ r, g, b }) {
    r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    let h = 0; if (d) { if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; h *= 60; if (h < 0) h += 360; }
    return { h, s: mx ? d / mx * 100 : 0, v: mx * 100 };
  }
  function hsv2rgb(h, s, v) {
    s /= 100; v /= 100; const c = v * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = v - c;
    const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
    return { r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255 };
  }
  function rgb2hsl({ r, g, b }) {
    r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    let h = 0, s = 0;
    if (d) { s = d / (1 - Math.abs(2 * l - 1)); if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; h *= 60; if (h < 0) h += 360; }
    return { h, s: s * 100, l: l * 100 };
  }
  function hsl2rgb(h, s, l) {
    h = ((h % 360) + 360) % 360; s /= 100; l /= 100; const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
    const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
    return { r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255 };
  }
  const norm = s => { const c = parse(s); return c ? toHex(c) : null; };
  const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(c.r) + .7152 * f(c.g) + .0722 * f(c.b); };
  return { parse, toHex, rgb2hsv, hsv2rgb, rgb2hsl, hsl2rgb, norm, lum };
})();

/* ---------- custom slider ----------
   SL.html({...}) returns markup; one document-level controller handles every slider (mouse, touch, pen, keyboard).
   The numeric field inside carries data-* attributes, so the slider fires ordinary 'input' (while dragging)
   and 'change' (on release) events on it — existing handlers keep working. */
const SL = (() => {
  const VARIANTS = {
    opacity: { min: 0, max: 100, step: 1, unit: '%' }, stroke: { min: 0, max: 40, step: .5, unit: 'px' },
    rotation: { min: -180, max: 180, step: 1, unit: '°' }, scale: { min: 10, max: 400, step: 1, unit: '%' },
    blur: { min: 0, max: 40, step: .5, unit: 'px' }, brightness: { min: 0, max: 200, step: 1, unit: '%' },
    saturation: { min: 0, max: 200, step: 1, unit: '%' }, hue: { min: -180, max: 180, step: 1, unit: '°' },
    hue360: { min: 0, max: 360, step: 1, unit: '°' }, red: { min: 0, max: 255, step: 1 }, green: { min: 0, max: 255, step: 1 }, blue: { min: 0, max: 255, step: 1 },
    alpha: { min: 0, max: 100, step: 1, unit: '%' }, gradpos: { min: 0, max: 100, step: 1, unit: '%' }, angle: { min: 0, max: 360, step: 1, unit: '°' },
    percent: { min: 0, max: 100, step: 1, unit: '%' }, amount: { min: -100, max: 100, step: 1 }, size: { min: 1, max: 40, step: 1, unit: 'px' }
  };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // o: {variant, label, attrs (string of data-* for the number field), value, min, max, step, unit, def (double-click reset), compact, hideMinMax, color (for opacity tint)}
  function html(o) {
    const v = Object.assign({}, VARIANTS[o.variant] || {}, o);
    const val = v.value == null || v.value === '' ? (v.def ?? v.min) : v.value;
    const id = 'sl' + Math.random().toString(36).slice(2, 8);
    const center = v.min < 0 && v.max > 0;
    return `<div class="sld ${v.compact ? 'compact' : ''} ${center ? 'center' : ''}" data-variant="${esc(v.variant || 'default')}" data-min="${v.min}" data-max="${v.max}" data-step="${v.step || 1}" ${v.def != null ? `data-def="${v.def}"` : ''} ${v.color ? `style="--sl-c:${esc(v.color)}"` : ''}>
      <div class="sldHead">${v.label ? `<label class="sldLbl" for="${id}">${esc(v.label)}</label>` : ''}<span class="sldVal"><input class="sldNum" id="${id}" type="number" inputmode="decimal" min="${v.min}" max="${v.max}" step="${v.step || 1}" value="${val}" ${v.attrs || ''} aria-label="${esc(v.aria || v.label || '')}">${v.unit ? `<span class="sldUnit">${esc(v.unit)}</span>` : ''}</span></div>
      <div class="sldTrack" role="slider" tabindex="0" aria-label="${esc(v.aria || v.label || '')}" aria-valuemin="${v.min}" aria-valuemax="${v.max}" aria-valuenow="${val}"><div class="sldRail"></div><div class="sldFill"></div><div class="sldThumb"><span class="sldTip"></span></div></div>
      ${v.hideMinMax ? '' : `<div class="sldMM"><span>${v.min}${v.unit || ''}</span><span>${v.max}${v.unit || ''}</span></div>`}
    </div>`;
  }
  const parts = el => { const r = el.closest('.sld'); return r && { root: r, num: r.querySelector('.sldNum'), track: r.querySelector('.sldTrack'), fill: r.querySelector('.sldFill'), thumb: r.querySelector('.sldThumb'), tip: r.querySelector('.sldTip') }; };
  const lim = r => ({ min: +r.dataset.min, max: +r.dataset.max, step: +r.dataset.step || 1 });
  const snap = (v, { min, max, step }) => { v = Math.min(max, Math.max(min, v)); const n = Math.round((v - min) / step) * step + min; const d = (String(step).split('.')[1] || '').length; return +n.toFixed(d); };
  // draw one slider from its number field
  function paint(root) {
    const p = parts(root); if (!p) return;
    const L = lim(p.root); let v = parseFloat(p.num.value); if (!isFinite(v)) v = L.min;
    const t = (Math.min(L.max, Math.max(L.min, v)) - L.min) / (L.max - L.min || 1);
    p.thumb.style.left = (t * 100) + '%';
    if (p.root.classList.contains('center')) { const z = (0 - L.min) / (L.max - L.min); p.fill.style.left = Math.min(z, t) * 100 + '%'; p.fill.style.width = Math.abs(t - z) * 100 + '%'; }
    else { p.fill.style.left = '0'; p.fill.style.width = t * 100 + '%'; }
    p.track.setAttribute('aria-valuenow', v);
    p.track.setAttribute('aria-valuetext', v + (p.root.querySelector('.sldUnit') ? p.root.querySelector('.sldUnit').textContent : ''));
    p.tip.textContent = v + (p.root.querySelector('.sldUnit') ? p.root.querySelector('.sldUnit').textContent : '');
  }
  const refresh = (scope = document) => scope.querySelectorAll('.sld').forEach(paint);
  function setValue(p, v, kind) {
    const nv = snap(v, lim(p.root));
    const changed = String(nv) !== p.num.value;
    p.num.value = nv; paint(p.root);
    if (changed || kind === 'change') p.num.dispatchEvent(new Event(kind, { bubbles: true }));
  }
  let drag = null, raf = 0, pendingX = 0;
  function fromX(p, x) { const r = p.track.getBoundingClientRect(), L = lim(p.root); return L.min + Math.min(1, Math.max(0, (x - r.left) / (r.width || 1))) * (L.max - L.min); }
  function init() {
    document.addEventListener('pointerdown', e => {
      const tr = e.target.closest('.sldTrack'); if (!tr || e.button > 0) return;
      const p = parts(tr); if (p.num.disabled) return;
      e.preventDefault(); tr.focus({ preventScroll: true });
      try { tr.setPointerCapture(e.pointerId); } catch (er) { }
      drag = { p, id: e.pointerId, start: p.num.value };
      p.root.classList.add('press');
      setValue(p, fromX(p, e.clientX), 'input');
    }, { passive: false });
    document.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return;
      pendingX = e.clientX;
      if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (drag) setValue(drag.p, fromX(drag.p, pendingX), 'input'); });
    });
    const end = e => {
      if (!drag || e.pointerId !== drag.id) return;
      if (raf) { cancelAnimationFrame(raf); raf = 0; setValue(drag.p, fromX(drag.p, pendingX || e.clientX), 'input'); }
      const p = drag.p; p.root.classList.remove('press'); drag = null; pendingX = 0;
      p.num.dispatchEvent(new Event('change', { bubbles: true }));
    };
    document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
    document.addEventListener('keydown', e => {
      const tr = e.target.closest && e.target.closest('.sldTrack'); if (!tr) return;
      const p = parts(tr), L = lim(p.root), v = parseFloat(p.num.value) || 0, big = Math.max(L.step * 10, (L.max - L.min) / 10);
      let nv = null;
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') nv = v + (e.shiftKey ? big : L.step);
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') nv = v - (e.shiftKey ? big : L.step);
      else if (e.key === 'PageUp') nv = v + big; else if (e.key === 'PageDown') nv = v - big;
      else if (e.key === 'Home') nv = L.min; else if (e.key === 'End') nv = L.max;
      if (nv == null) return;
      e.preventDefault(); e.stopPropagation();
      setValue(p, nv, 'input'); p.num.dispatchEvent(new Event('change', { bubbles: true }));
    }, true);
    // typing in the number field keeps the track in sync; out-of-range values are clamped on commit
    document.addEventListener('input', e => { if (e.target.classList && e.target.classList.contains('sldNum')) paint(e.target.closest('.sld')); }, true);
    document.addEventListener('change', e => {
      if (!(e.target.classList && e.target.classList.contains('sldNum'))) return;
      const p = parts(e.target), v = parseFloat(e.target.value);
      if (isFinite(v)) { const nv = snap(v, lim(p.root)); if (nv !== v) e.target.value = nv; } paint(p.root);
    }, true);
    document.addEventListener('dblclick', e => {
      const th = e.target.closest('.sldThumb, .sldTrack'); if (!th) return;
      const p = parts(th); if (p.root.dataset.def == null) return;
      setValue(p, +p.root.dataset.def, 'input'); p.num.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }
  return { html, refresh, paint, init, VARIANTS };
})();

/* ---------- palettes, recent colours (IndexedDB through DB) ---------- */
const PAL = (() => {
  const PRESETS = [
    { id: 'pastel', colors: ['#ffd1dc', '#ffe5b4', '#fff5ba', '#c1f0c1', '#b5e8f7', '#c9c7f5', '#f3c6f1', '#fbe0d0'] },
    { id: 'vibrant', colors: ['#ff1744', '#ff9100', '#ffea00', '#00e676', '#00b0ff', '#2979ff', '#d500f9', '#ff4081'] },
    { id: 'neutral', colors: ['#ffffff', '#f2f0ed', '#d9d5cf', '#b3ada4', '#8a847a', '#5e5952', '#37332f', '#111111'] },
    { id: 'warm', colors: ['#fff1c1', '#ffd166', '#ffb347', '#ff8c42', '#f25c54', '#d7263d', '#a4161a', '#6a040f'] },
    { id: 'cool', colors: ['#e0fbfc', '#a8dadc', '#76c7c0', '#48cae4', '#0096c7', '#3a86ff', '#4361ee', '#3f37c9'] },
    { id: 'mono', colors: ['#f8f9fa', '#e9ecef', '#ced4da', '#adb5bd', '#6c757d', '#495057', '#343a40', '#212529'] },
    { id: 'neon', colors: ['#39ff14', '#ccff00', '#fff01f', '#ff6ec7', '#ff073a', '#bc13fe', '#04d9ff', '#0ff0fc'] },
    { id: 'earth', colors: ['#f1e3c6', '#d9b98b', '#b08968', '#7f5539', '#9c6644', '#606c38', '#283618', '#3d2b1f'] }
  ];
  let palettes = [], recent = [];
  const MAX_RECENT = 24;
  function init() {
    palettes = DB.get('palettes', null);
    if (!Array.isArray(palettes)) palettes = [];
    recent = DB.get('recentColors', []);
  }
  const save = () => DB.set('palettes', palettes);
  const uid = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  return {
    PRESETS, init,
    list: () => palettes,
    get: id => palettes.find(p => p.id === id),
    create(name, colors = []) { const p = { id: uid(), name, colors: [...colors] }; palettes.push(p); save(); return p; },
    rename(id, name) { const p = palettes.find(x => x.id === id); if (p) { p.name = name; save(); } },
    remove(id) { const i = palettes.findIndex(x => x.id === id); if (i < 0) return null; const [p] = palettes.splice(i, 1); save(); return { p, i }; },
    restore({ p, i }) { palettes.splice(i, 0, p); save(); },
    duplicate(id, name) { const p = palettes.find(x => x.id === id); if (!p) return null; const c = { id: uid(), name, colors: [...p.colors] }; palettes.splice(palettes.indexOf(p) + 1, 0, c); save(); return c; },
    move(id, d) { const i = palettes.findIndex(x => x.id === id), j = i + d; if (i < 0 || j < 0 || j >= palettes.length) return; [palettes[i], palettes[j]] = [palettes[j], palettes[i]]; save(); },
    addColor(id, c) { const p = palettes.find(x => x.id === id); if (!p) return false; c = CLR.norm(c); if (!c || p.colors.includes(c)) return false; p.colors.push(c); save(); return true; },
    removeColor(id, idx) { const p = palettes.find(x => x.id === id); if (p) { p.colors.splice(idx, 1); save(); } },
    moveColor(id, from, to) { const p = palettes.find(x => x.id === id); if (!p || to < 0 || to >= p.colors.length) return; const [c] = p.colors.splice(from, 1); p.colors.splice(to, 0, c); save(); },
    recent: () => recent,
    pushRecent(c) { c = CLR.norm(c); if (!c) return; recent = [c, ...recent.filter(x => x !== c)].slice(0, MAX_RECENT); DB.set('recentColors', recent); },
    clearRecent() { recent = []; DB.set('recentColors', recent); }
  };
})();

/* ---------- Color Studio ----------
   CS.open({ color, original, anchor (DOMRect|Element), title, onInput(hex), onApply(hex), onCancel(), alpha:true })
   Live preview through onInput; Cancel restores `original` through onInput then calls onCancel. */
const CS = (() => {
  let st = null; // {h,s,v,a, prev, orig, opts}
  let el = null, bg = null;
  const $ = (s, r = el) => r.querySelector(s);
  const isMobile = () => window.matchMedia('(max-width: 720px)').matches;
  const cur = () => { const c = CLR.hsv2rgb(st.h, st.s, st.v); c.a = st.a; return c; };
  const hex = () => CLR.toHex(cur(), st.opts.alpha !== false);
  function build() {
    el = document.createElement('div'); el.id = 'cstudio'; el.className = 'cstudio'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
    bg = document.createElement('div'); bg.className = 'csBg';
    document.body.append(bg, el);
    bg.addEventListener('pointerdown', () => close(false));
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('click', onClick);
    el.addEventListener('input', onInput);
    el.addEventListener('change', onChange);
    el.addEventListener('keydown', onKey);
    el.addEventListener('dragstart', e => { const sw = e.target.closest('[data-pidx]'); if (sw) { e.dataTransfer.setData('text/plain', sw.dataset.pidx); e.dataTransfer.effectAllowed = 'move'; } });
    el.addEventListener('dragover', e => { if (e.target.closest('[data-pidx]')) e.preventDefault(); });
    el.addEventListener('drop', e => { const sw = e.target.closest('[data-pidx]'); if (!sw) return; e.preventDefault(); const from = +e.dataTransfer.getData('text/plain'); PAL.moveColor(sw.dataset.pal, from, +sw.dataset.pidx); renderPalettes(); });
  }
  const T_ = (k, p) => T(k, p);
  const icn = n => icon(n);
  function shell() {
    const presetName = id => T_('pal.' + id);
    el.innerHTML = `<div class="csHead"><b>${U.esc(st.opts.title || T_('cs.title'))}</b><button class="btn sq" data-cs="cancel" aria-label="${U.esc(T_('common.close'))}">${icn('x')}</button></div>
      <div class="csBody">
        <div class="csMain">
          <div class="csSV" tabindex="0" role="slider" aria-label="${U.esc(T_('cs.sv'))}" aria-valuetext=""><div class="csSVw"></div><div class="csSVb"></div><div class="csSVdot"></div></div>
          <div class="csBars">
            <div class="csBar csHue" tabindex="0" role="slider" aria-label="${U.esc(T_('cs.hue'))}" aria-valuemin="0" aria-valuemax="360"><div class="csKnob"></div></div>
            ${st.opts.alpha === false ? '' : `<div class="csBar csAlpha" tabindex="0" role="slider" aria-label="${U.esc(T_('cs.alpha'))}" aria-valuemin="0" aria-valuemax="100"><div class="csAlphaFill"></div><div class="csKnob"></div></div>`}
          </div>
          <div class="csCompare"><div class="csSw csPrev" data-cs="usePrev" role="button" tabindex="0" aria-label="${U.esc(T_('cs.previous'))}"><span></span></div><div class="csSw csNow"><span></span></div>
            <div class="csCmpLbl"><span>${U.esc(T_('cs.previous'))}</span><span>${U.esc(T_('cs.current'))}</span></div></div>
          <div class="csFmt" role="tablist">${['hex', 'rgb', 'hsl'].map(k => `<button data-fmt="${k}" class="${(st.fmt || 'hex') === k ? 'on' : ''}">${k.toUpperCase()}</button>`).join('')}</div>
          <div class="csFields"></div>
          <div class="csTools">
            <button class="btn tiny" data-cs="copy">${icn('copy')}<span class="lbl">${U.esc(T_('cs.copy'))}</span></button>
            <button class="btn tiny" data-cs="paste">${icn('paste')}<span class="lbl">${U.esc(T_('cs.paste'))}</span></button>
            ${st.orig ? `<button class="btn tiny" data-cs="reset">${icn('reset')}<span class="lbl">${U.esc(T_('cs.reset'))}</span></button>` : ''}
          </div>
        </div>
        <div class="csSide">
          <div class="csSec"><div class="csSecH"><b>${U.esc(T_('cs.recent'))}</b><button class="btn tiny ghost" data-cs="clearRecent">${U.esc(T_('cs.clear'))}</button></div><div class="csSwatches" id="csRecent"></div></div>
          <div class="csSec"><div class="csSecH"><b>${U.esc(T_('cs.palettes'))}</b><button class="btn tiny" data-cs="newPal">${icn('plus')}<span class="lbl">${U.esc(T_('cs.newPal'))}</span></button></div><div id="csPals"></div></div>
          <div class="csSec"><div class="csSecH"><b>${U.esc(T_('cs.presets'))}</b></div>${PAL.PRESETS.map(p => `<div class="csPal preset"><div class="csPalH"><span>${U.esc(presetName(p.id))}</span><button class="btn tiny ghost" data-cs="copyPreset" data-pid="${p.id}">${U.esc(T_('cs.saveCopy'))}</button></div><div class="csSwatches">${p.colors.map(c => `<button class="csS" style="--c:${c}" data-pick="${c}" aria-label="${c}" data-tip="${c}"></button>`).join('')}</div></div>`).join('')}</div>
        </div>
      </div>
      <div class="csFoot"><span class="note csHint"></span><button class="btn solid" data-cs="cancel">${U.esc(T_('cs.cancel'))}</button><button class="btn primary" data-cs="apply">${icn('check')}<span class="lbl">${U.esc(T_('cs.apply'))}</span></button></div>`;
    hydrateIcons(el);
    renderFields(); renderRecent(); renderPalettes();
  }
  function renderFields() {
    const c = cur(), f = $('.csFields');
    const num = (k, v, max, lbl) => `<label class="csF"><span>${lbl}</span><input type="number" inputmode="decimal" data-ch="${k}" min="0" max="${max}" step="1" value="${Math.round(v)}" aria-label="${lbl}"></label>`;
    const fmt = st.fmt || 'hex';
    let h = '';
    if (fmt === 'hex') h = `<label class="csF wide"><span>HEX</span><input type="text" data-ch="hex" spellcheck="false" autocomplete="off" maxlength="9" value="${hex()}" aria-label="HEX"></label>`;
    else if (fmt === 'rgb') h = num('r', c.r, 255, 'R') + num('g', c.g, 255, 'G') + num('b', c.b, 255, 'B');
    else { const l = CLR.rgb2hsl(c); h = num('hh', l.h, 360, 'H') + num('hs', l.s, 100, 'S') + num('hl', l.l, 100, 'L'); }
    if (st.opts.alpha !== false) h += num('a', st.a * 100, 100, 'A %');
    f.innerHTML = h;
    // RGB channel sliders (custom slider component)
    f.insertAdjacentHTML('beforeend', fmt === 'rgb' ? `<div class="csCh">${[['r', 'red'], ['g', 'green'], ['b', 'blue']].map(([k, v]) => SL.html({ variant: v, attrs: `data-chs="${k}"`, value: Math.round(c[k]), label: k.toUpperCase(), compact: true, hideMinMax: true })).join('')}</div>` : '');
    SL.refresh(f);
    paintChannels();
  }
  function paintChannels() {
    const c = cur();
    el.querySelectorAll('.csCh .sld').forEach(s => {
      const k = s.querySelector('[data-chs]').dataset.chs;
      const a = { ...c, [k]: 0 }, b = { ...c, [k]: 255 };
      s.style.setProperty('--sl-grad', `linear-gradient(90deg, ${CLR.toHex(a, false)}, ${CLR.toHex(b, false)})`);
    });
  }
  const sw = (c, attrs = '') => `<button class="csS" style="--c:${c}" data-pick="${c}" aria-label="${c}" data-tip="${c}" ${attrs}></button>`;
  function renderRecent() {
    const r = PAL.recent(), box = $('#csRecent');
    box.innerHTML = r.length ? r.map(c => sw(c)).join('') : `<span class="note">${U.esc(T_('cs.noRecent'))}</span>`;
  }
  function renderPalettes() {
    const box = $('#csPals'), list = PAL.list();
    box.innerHTML = list.length ? list.map((p, i) => `<div class="csPal" data-palid="${p.id}">
        <div class="csPalH"><input class="csPalName" data-rename="${p.id}" value="${U.esc(p.name)}" aria-label="${U.esc(T_('cs.rename'))}">
          <button class="btn tiny sq ghost" data-cs="palUp" data-pid="${p.id}" ${i === 0 ? 'disabled' : ''} aria-label="${U.esc(T_('cs.moveUp'))}" data-tip="${U.esc(T_('cs.moveUp'))}">${icn('up')}</button>
          <button class="btn tiny sq ghost" data-cs="palDown" data-pid="${p.id}" ${i === list.length - 1 ? 'disabled' : ''} aria-label="${U.esc(T_('cs.moveDown'))}" data-tip="${U.esc(T_('cs.moveDown'))}">${icn('down')}</button>
          <button class="btn tiny sq ghost" data-cs="palCopy" data-pid="${p.id}" aria-label="${U.esc(T_('cs.copyPal'))}" data-tip="${U.esc(T_('cs.copyPal'))}">${icn('code')}</button>
          <button class="btn tiny sq ghost" data-cs="palDup" data-pid="${p.id}" aria-label="${U.esc(T_('cs.dupPal'))}" data-tip="${U.esc(T_('cs.dupPal'))}">${icn('copy')}</button>
          <button class="btn tiny sq ghost danger" data-cs="palDel" data-pid="${p.id}" aria-label="${U.esc(T_('cs.delete'))}" data-tip="${U.esc(T_('cs.delete'))}">${icn('trash')}</button></div>
        <div class="csSwatches">${p.colors.map((c, k) => sw(c, `draggable="true" data-pal="${p.id}" data-pidx="${k}"`)).join('')}<button class="csS add" data-cs="addTo" data-pid="${p.id}" aria-label="${U.esc(T_('cs.addColor'))}" data-tip="${U.esc(T_('cs.addColor'))}">${icn('plus')}</button></div>
        ${p.colors.length ? `<span class="note">${U.esc(T_('cs.palHint'))}</span>` : `<span class="note">${U.esc(T_('cs.empty'))}</span>`}
      </div>`).join('') : `<span class="note">${U.esc(T_('cs.noPal'))}</span>`;
    hydrateIcons(box);
  }
  // paint the picker from state
  function paint(skipFields) {
    const c = cur(), pure = CLR.toHex(CLR.hsv2rgb(st.h, 100, 100), false), solid = CLR.toHex(c, false);
    $('.csSV').style.background = pure;
    const dot = $('.csSVdot'); dot.style.left = st.s + '%'; dot.style.top = (100 - st.v) + '%'; dot.style.background = solid;
    $('.csSV').setAttribute('aria-valuetext', `${T_('cs.sat')} ${Math.round(st.s)}%, ${T_('cs.bright')} ${Math.round(st.v)}%`);
    const hk = $('.csHue .csKnob'); hk.style.left = (st.h / 360 * 100) + '%'; hk.style.background = pure; $('.csHue').setAttribute('aria-valuenow', Math.round(st.h));
    const al = $('.csAlpha'); if (al) { al.querySelector('.csAlphaFill').style.background = `linear-gradient(90deg, ${solid}00, ${solid})`; const k = al.querySelector('.csKnob'); k.style.left = st.a * 100 + '%'; k.style.background = solid; al.setAttribute('aria-valuenow', Math.round(st.a * 100)); }
    $('.csNow span').style.background = hex(); $('.csPrev span').style.background = st.prev;
    if (!skipFields) {
      el.querySelectorAll('[data-ch]').forEach(inp => {
        if (inp === document.activeElement) return;
        const k = inp.dataset.ch, l = CLR.rgb2hsl(c);
        inp.value = k === 'hex' ? hex() : k === 'a' ? Math.round(st.a * 100) : k === 'hh' ? Math.round(l.h) : k === 'hs' ? Math.round(l.s) : k === 'hl' ? Math.round(l.l) : Math.round(c[k]);
      });
      el.querySelectorAll('[data-chs]').forEach(inp => { inp.value = Math.round(c[inp.dataset.chs]); });
      SL.refresh(el); paintChannels();
    }
    el.querySelectorAll('.csS[data-pick]').forEach(b => b.classList.toggle('on', CLR.norm(b.dataset.pick) === CLR.norm(hex())));
    scheduleEmit();
  }
  let emitRaf = 0;
  function scheduleEmit() { if (emitRaf) return; emitRaf = requestAnimationFrame(() => { emitRaf = 0; if (st && st.opts.onInput) st.opts.onInput(hex()); }); }
  function setColor(c, keepHue) {
    const p = typeof c === 'string' ? CLR.parse(c) : c; if (!p) return false;
    const hsv = CLR.rgb2hsv(p);
    st.s = hsv.s; st.v = hsv.v; if (!(keepHue && (hsv.s === 0 || hsv.v === 0))) st.h = hsv.h;
    st.a = p.a == null ? 1 : p.a;
    return true;
  }
  // 2-D and 1-D pointer areas
  let drag = null, pend = null, raf = 0;
  function onDown(e) {
    const sv = e.target.closest('.csSV'), hue = e.target.closest('.csHue'), al = e.target.closest('.csAlpha');
    const area = sv || hue || al; if (!area || e.button > 0) return;
    e.preventDefault(); area.focus({ preventScroll: true });
    try { area.setPointerCapture(e.pointerId); } catch (er) { }
    drag = { area, kind: sv ? 'sv' : hue ? 'hue' : 'alpha', id: e.pointerId };
    area.classList.add('press'); move(e.clientX, e.clientY);
    const mv = ev => { if (ev.pointerId !== drag.id) return; pend = [ev.clientX, ev.clientY]; if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (pend && drag) move(...pend); }); };
    const up = ev => { if (!drag || ev.pointerId !== drag.id) return; if (pend) move(...pend); drag.area.classList.remove('press'); drag = null; pend = null; area.removeEventListener('pointermove', mv); area.removeEventListener('pointerup', up); area.removeEventListener('pointercancel', up); };
    area.addEventListener('pointermove', mv); area.addEventListener('pointerup', up); area.addEventListener('pointercancel', up);
  }
  function move(x, y) {
    const r = drag.area.getBoundingClientRect(), tx = Math.min(1, Math.max(0, (x - r.left) / r.width)), ty = Math.min(1, Math.max(0, (y - r.top) / r.height));
    if (drag.kind === 'sv') { st.s = tx * 100; st.v = (1 - ty) * 100; }
    else if (drag.kind === 'hue') st.h = tx * 360;
    else st.a = Math.round(tx * 100) / 100;
    paint();
  }
  function onKey(e) {
    e.stopPropagation(); // keys inside the studio never reach canvas shortcuts
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(false); return; }
    if (e.key === 'Enter' && e.target.matches('[data-ch="hex"]')) { e.preventDefault(); commitField(e.target); return; }
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); close(true); return; }
    const a = e.target.closest('.csSV, .csHue, .csAlpha'); if (!a) return;
    const step = e.shiftKey ? 10 : 1; let used = true;
    if (a.classList.contains('csSV')) {
      if (e.key === 'ArrowLeft') st.s = Math.max(0, st.s - step); else if (e.key === 'ArrowRight') st.s = Math.min(100, st.s + step);
      else if (e.key === 'ArrowUp') st.v = Math.min(100, st.v + step); else if (e.key === 'ArrowDown') st.v = Math.max(0, st.v - step); else used = false;
    } else if (a.classList.contains('csHue')) {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') st.h = (st.h - step + 360) % 360; else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') st.h = (st.h + step) % 360;
      else if (e.key === 'Home') st.h = 0; else if (e.key === 'End') st.h = 359; else used = false;
    } else {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') st.a = Math.max(0, Math.round((st.a - step / 100) * 100) / 100); else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') st.a = Math.min(1, Math.round((st.a + step / 100) * 100) / 100);
      else if (e.key === 'Home') st.a = 0; else if (e.key === 'End') st.a = 1; else used = false;
    }
    if (used) { e.preventDefault(); paint(); }
  }
  function commitField(t) {
    const k = t.dataset.ch, v = t.value.trim();
    if (k === 'hex') { if (setColor(v.startsWith('#') ? v : '#' + v, true)) { t.classList.remove('bad'); paint(); } else t.classList.add('bad'); return; }
    const n = parseFloat(v); if (!isFinite(n)) return;
    const c = cur();
    if (k === 'a') st.a = Math.min(1, Math.max(0, n / 100));
    else if (k === 'r' || k === 'g' || k === 'b') { c[k] = Math.min(255, Math.max(0, n)); setColor(c, true); }
    else { const l = CLR.rgb2hsl(c); if (k === 'hh') l.h = ((n % 360) + 360) % 360; if (k === 'hs') l.s = Math.min(100, Math.max(0, n)); if (k === 'hl') l.l = Math.min(100, Math.max(0, n)); const r = CLR.hsl2rgb(l.h, l.s, l.l); r.a = st.a; setColor(r, true); if (k === 'hh') st.h = l.h; }
    paint(true);
  }
  function onInput(e) {
    const t = e.target;
    if (t.dataset.ch) { if (t.dataset.ch === 'hex') { const v = t.value.trim(); if (/^#?([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(v)) commitField(t); } else commitField(t); return; }
    if (t.dataset.chs) { const c = cur(); c[t.dataset.chs] = +t.value; setColor(c, true); paint(true); el.querySelectorAll('[data-ch]').forEach(inp => { if (inp.dataset.ch === t.dataset.chs) inp.value = Math.round(+t.value); }); paintChannels(); }
  }
  function onChange(e) {
    const t = e.target;
    if (t.dataset.ch) { commitField(t); paint(); }
    if (t.dataset.rename) { PAL.rename(t.dataset.rename, t.value.trim() || T_('cs.palName', { n: PAL.list().length })); }
  }
  async function onClick(e) {
    const pick = e.target.closest('[data-pick]');
    if (pick && !e.target.closest('[data-cs]')) { setColor(pick.dataset.pick); paint(); return; }
    const f = e.target.closest('[data-fmt]'); if (f) { st.fmt = f.dataset.fmt; try { localStorage.setItem('em.csfmt', st.fmt); } catch (er) { } el.querySelectorAll('[data-fmt]').forEach(b => b.classList.toggle('on', b === f)); renderFields(); paint(); return; }
    const b = e.target.closest('[data-cs]'); if (!b) return;
    const a = b.dataset.cs, pid = b.dataset.pid;
    switch (a) {
      case 'apply': close(true); break;
      case 'cancel': close(false); break;
      case 'usePrev': setColor(st.prev); paint(); break;
      case 'reset': setColor(st.orig); paint(); hint(T_('cs.resetDone')); break;
      case 'copy': {
        const v = hex();
        try { await navigator.clipboard.writeText(v); hint(T_('cs.copied', { c: v })); }
        catch (er) { const inp = el.querySelector('[data-ch="hex"]'); if (inp) { inp.focus(); inp.select(); try { document.execCommand('copy'); hint(T_('cs.copied', { c: v })); } catch (e2) { hint(T_('cs.copyManual')); } } else hint(v); }
        break;
      }
      case 'paste': {
        let txt = null;
        try { txt = await navigator.clipboard.readText(); } catch (er) { }
        if (txt && setColor(txt.trim().startsWith('#') || /^(rgb|hsl)/i.test(txt.trim()) ? txt.trim() : '#' + txt.trim())) { paint(); hint(T_('cs.pasted', { c: hex() })); }
        else { if ((st.fmt || 'hex') !== 'hex') { st.fmt = 'hex'; el.querySelectorAll('[data-fmt]').forEach(x => x.classList.toggle('on', x.dataset.fmt === 'hex')); renderFields(); } const inp = el.querySelector('[data-ch="hex"]'); inp.focus(); inp.select(); hint(T_('cs.pasteHint')); }
        break;
      }
      case 'clearRecent': PAL.clearRecent(); renderRecent(); break;
      case 'newPal': { const p = PAL.create(T_('cs.palName', { n: PAL.list().length + 1 }), [hex()]); renderPalettes(); const inp = el.querySelector(`[data-rename="${p.id}"]`); if (inp) { inp.focus(); inp.select(); } break; }
      case 'addTo': if (!PAL.addColor(pid, hex())) hint(T_('cs.already')); renderPalettes(); paint(true); break;
      case 'palUp': PAL.move(pid, -1); renderPalettes(); break;
      case 'palDown': PAL.move(pid, 1); renderPalettes(); break;
      case 'palDup': { const p = PAL.get(pid); PAL.duplicate(pid, T_('cs.copyOf', { n: p.name })); renderPalettes(); break; }
      case 'palCopy': { const p = PAL.get(pid); const txt = p.colors.join(' '); try { await navigator.clipboard.writeText(txt); hint(T_('cs.palCopied', { n: p.colors.length })); } catch (er) { hint(txt); } break; }
      case 'palDel': {
        const r = PAL.remove(pid); renderPalettes();
        if (r) U.toast(T_('cs.palDeleted', { n: r.p.name }), 5000, { label: T_('cs.undo'), run: () => { PAL.restore(r); if (st) renderPalettes(); } });
        break;
      }
      case 'copyPreset': { const pr = PAL.PRESETS.find(x => x.id === pid); PAL.create(T_('pal.' + pid), pr.colors); renderPalettes(); hint(T_('cs.presetSaved')); break; }
    }
  }
  // remove a colour from a palette: right-click / long-press on it
  function onContext(e) {
    const s = e.target.closest('[data-pidx]'); if (!s) return;
    e.preventDefault(); PAL.removeColor(s.dataset.pal, +s.dataset.pidx); renderPalettes(); paint(true); hint(T_('cs.removed'));
  }
  let hintT = 0;
  function hint(t) { const h = $('.csHint'); if (!h) return; h.textContent = t; clearTimeout(hintT); hintT = setTimeout(() => { if (h) h.textContent = ''; }, 3200); }
  function place(anchor) {
    el.classList.toggle('sheet', isMobile());
    if (isMobile()) { el.style.left = el.style.top = ''; return; }
    const r = anchor ? (anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : anchor) : { left: innerWidth / 2, right: innerWidth / 2, top: innerHeight / 3, bottom: innerHeight / 3 };
    const w = el.offsetWidth, h = el.offsetHeight, m = 10;
    let x = r.left - w - 12; if (x < m) x = r.right + 12; if (x + w > innerWidth - m) x = Math.max(m, innerWidth - w - m);
    let y = Math.min(Math.max(m, r.top - 40), innerHeight - h - m);
    el.style.left = x + 'px'; el.style.top = Math.max(m, y) + 'px';
  }
  function open(opts) {
    if (!el) { build(); el.addEventListener('contextmenu', onContext); }
    if (st) close(false, true);
    const p = CLR.parse(opts.color) || { r: 0, g: 0, b: 0, a: 1 };
    st = { h: 0, s: 0, v: 0, a: 1, prev: CLR.toHex(p), orig: opts.original ? CLR.norm(opts.original) : null, opts, fmt: (() => { try { return localStorage.getItem('em.csfmt') || 'hex'; } catch (e) { return 'hex'; } })() };
    setColor(p);
    shell(); paint();
    el.classList.add('show'); bg.classList.add('show'); bg.classList.toggle('dim', isMobile());
    place(opts.anchor);
    const f0 = el.querySelector('.csSV'); if (f0 && !isMobile()) f0.focus({ preventScroll: true });
  }
  function close(apply, silent) {
    if (!st) return;
    const o = st.opts, v = hex(), prev = st.prev;
    if (emitRaf) { cancelAnimationFrame(emitRaf); emitRaf = 0; }
    st = null;
    el.classList.remove('show'); bg.classList.remove('show');
    if (silent) return;
    if (apply) { PAL.pushRecent(v); o.onApply && o.onApply(v); }
    else { o.onInput && o.onInput(prev); o.onCancel && o.onCancel(); }
  }
  window.addEventListener('resize', () => { if (st) place(st.opts.anchor); });
  // Escape closes the studio from anywhere (and never reaches canvas shortcuts)
  document.addEventListener('keydown', e => { if (st && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(false); } }, true);
  return { open, close, isOpen: () => !!st, value: () => st && hex() };
})();
