'use strict';
/* ===== Util ===== */
const U = (() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  let n = 0;
  const uid = () => 'e' + Date.now().toString(36) + (n++).toString(36);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rad = d => d * Math.PI / 180;
  const rot = (x, y, deg) => { const r = rad(deg), c = Math.cos(r), s = Math.sin(r); return [x * c - y * s, x * s + y * c]; };
  const r2 = v => Math.round(v * 100) / 100;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const store = {
    get(k, d) { try { const v = PLATFORM.kv.get(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { PLATFORM.kv.set(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    del(k) { try { PLATFORM.kv.del(k); } catch (e) { } }
  };
  // embedded data by name: from the decoded asset pack, or from its own <script> block (each block is read once, then freed)
  function blob(id) {
    const P = window.ASSET_PACK; if (P && P.has(id)) { const v = P.get(id); P.delete(id); return v; }
    const el = document.getElementById(id); if (!el) return null; const v = el.textContent; el.remove(); return v;
  }
  // Prefix ids so several copies of the same SVG (gradients etc.) never collide
  function prefixIds(markup, p) {
    if (markup.indexOf('id="') < 0) return markup;
    return markup
      .replace(/\bid="([^"]+)"/g, (m, i) => `id="${p}${i}"`)
      .replace(/url\(\s*['"]?#([^)'"]+)['"]?\s*\)/g, (m, i) => `url(#${p}${i})`)
      .replace(/(xlink:href|href)="#([^"]+)"/g, (m, a, i) => `${a}="#${p}${i}"`);
  }
  // colors used in markup (fill / stroke / stop-color), ignoring url(#id) refs
  const COLOR_RE = /(?<![\w(#-])#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})(?![0-9a-zA-Z_-])/g;
  function norm(c) { c = c.toLowerCase(); if (c.length === 4) c = '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3]; return c; }
  function colorsOf(markup) {
    const seen = new Map();
    const body = markup.replace(/\b(id|href|xlink:href)="[^"]*"/g, '');
    let m; COLOR_RE.lastIndex = 0;
    while ((m = COLOR_RE.exec(body))) { const c = norm(m[0]); seen.set(c, (seen.get(c) || 0) + 1); }
    // also named white/black commonly used
    return [...seen.entries()].sort((a, b) => b[1] - a[1]).map(e => e[0]);
  }
  function recolor(markup, map) {
    if (!map || !Object.keys(map).length) return markup;
    return markup.replace(COLOR_RE, m => map[norm(m)] || m);
  }
  // sanitize SVG text -> {vb, inner, notes}; the full inspection lives in INSPECT
  const sanitizeSVG = text => INSPECT.clean(text);
  function download(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = name; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  let tt;
  // optional action button (e.g. Undo) inside the toast
  function toast(msg, ms = 2400, action) {
    const t = $('#toast'); t.textContent = msg;
    if (action) { const b = document.createElement('button'); b.className = 'tAct'; b.textContent = action.label; b.onclick = () => { t.classList.remove('show'); action.run(); }; t.appendChild(b); t.classList.add('act'); } else t.classList.remove('act');
    t.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), ms);
  }
  const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  return { $, $$, blob, uid, clamp, rad, rot, r2, esc, store, prefixIds, colorsOf, recolor, norm, sanitizeSVG, download, toast, debounce };
})();

