/* ===== Renderer: items -> real SVG (same code path for canvas and export) ===== */
const R = (() => {
  const NS = 'http://www.w3.org/2000/svg';
  // 4 decimals: small viewBoxes (Twemoji is 36 units) need sub-pixel accuracy at large export sizes
  const f = v => { const n = Math.round(v * 1e4) / 1e4; return Object.is(n, -0) ? 0 : n; };
  const transformOf = it => TF.svgTransform(it);
  const styleCache = new Map();
  const GEO_TAGS = 'path,circle,ellipse,rect,polygon,polyline,line';
  // appearance overrides for a component: fill / stroke / stroke width / gradient
  function applyStyle(markup, st, it, vb) {
    if (!st || !Object.keys(st).length) return markup;
    const key = JSON.stringify(st) + '|' + it.w + '|' + (DOC.find(it.id) ? DOC.parentMatrix(it).slice(0, 4).join(',') : '') + '|' + vb + '|' + markup.length + markup.slice(0, 120) + markup.slice(-120);
    if (styleCache.has(key)) return styleCache.get(key);
    const doc = new DOMParser().parseFromString(`<svg xmlns="${NS}" xmlns:xlink="http://www.w3.org/1999/xlink">${markup}</svg>`, 'image/svg+xml');
    const root = doc.documentElement;
    const vw = +vb.split(/[\s,]+/)[2] || it.w;
    let ps = 1; try { const P = DOC.parentMatrix(it); ps = Math.sqrt(Math.abs(P[0] * P[3] - P[1] * P[2])) || 1; } catch (e) { }
    let gradId = null;
    const stop = (o, c) => { const [h, al] = splitAlpha(c); return `<stop offset="${f(o)}" stop-color="${h}"${al < 1 ? ` stop-opacity="${f(al)}"` : ''}/>`; };
    if (st.grad) {
      gradId = '__grad';
      const g = st.grad, a = (g.angle || 0) * Math.PI / 180, cx = Math.cos(a) / 2, cy = Math.sin(a) / 2;
      const pa = U.clamp(g.pa ?? 0, 0, 1), pb = U.clamp(g.pb ?? 1, pa, 1);
      const stops = stop(pa, g.a) + stop(pb, g.b);
      const el = g.type === 'radial'
        ? `<radialGradient id="${gradId}" cx=".5" cy=".5" r=".6">${stops}</radialGradient>`
        : `<linearGradient id="${gradId}" x1="${f(.5 - cx)}" y1="${f(.5 - cy)}" x2="${f(.5 + cx)}" y2="${f(.5 + cy)}">${stops}</linearGradient>`;
      root.insertAdjacentHTML('afterbegin', `<defs>${el}</defs>`);
    }
    const paint = (el, prop, c) => { const [h, al] = splitAlpha(c); el.setAttribute(prop, h); el.style.removeProperty(prop); if (al < 1) el.setAttribute(prop + '-opacity', f(al)); else el.removeAttribute(prop + '-opacity'); el.style.removeProperty(prop + '-opacity'); };
    const shapes = partsOfRoot(root);
    shapes.forEach((el, idx) => {
      if (gradId) { el.setAttribute('fill', `url(#${gradId})`); el.style.removeProperty('fill'); el.removeAttribute('fill-opacity'); }
      else if (st.fill) paint(el, 'fill', st.fill);
      if (st.stroke) { paint(el, 'stroke', st.stroke); if (!el.getAttribute('stroke-linejoin')) el.setAttribute('stroke-linejoin', 'round'); }
      if (st.sw != null) { el.setAttribute('stroke-width', f(st.sw * vw / Math.max(it.w * ps, 1e-3) * 1000) / 1000); el.style.removeProperty('stroke-width'); if (!st.stroke && !el.getAttribute('stroke')) el.setAttribute('stroke', '#1e1a2c'); }
      // colours set on one element only (never touches the other elements)
      const o = st.paths && st.paths[idx];
      if (o) { if (o.fill) paint(el, 'fill', o.fill); if (o.stroke) paint(el, 'stroke', o.stroke); }
    });
    // filters: blur (document px), brightness, saturation (%), hue rotation (°) — real SVG filters, so they export too
    const fl = st.flt;
    if (fl && (fl.blur || (fl.bright ?? 100) !== 100 || (fl.sat ?? 100) !== 100 || fl.hue)) {
      const k = vw / Math.max(it.w * ps, 1e-3);
      let fx = '';
      if (fl.hue) fx += `<feColorMatrix type="hueRotate" values="${f(fl.hue)}"/>`;
      if ((fl.sat ?? 100) !== 100) fx += `<feColorMatrix type="saturate" values="${f(fl.sat / 100)}"/>`;
      if ((fl.bright ?? 100) !== 100) { const b = f(fl.bright / 100); fx += `<feComponentTransfer><feFuncR type="linear" slope="${b}"/><feFuncG type="linear" slope="${b}"/><feFuncB type="linear" slope="${b}"/></feComponentTransfer>`; }
      if (fl.blur) fx += `<feGaussianBlur stdDeviation="${f(fl.blur * k * 1000) / 1000}"/>`;
      const wrap = doc.createElementNS(NS, 'g'); wrap.setAttribute('filter', 'url(#__flt)');
      [...root.childNodes].forEach(n => { if (!(n.nodeType === 1 && n.tagName.toLowerCase() === 'defs')) wrap.appendChild(n); });
      root.insertAdjacentHTML('afterbegin', `<defs><filter id="__flt" x="-50%" y="-50%" width="200%" height="200%" color-interpolation-filters="sRGB">${fx}</filter></defs>`);
      root.appendChild(wrap);
    }
    const out = [...root.childNodes].map(n => n.nodeType === 1 ? new XMLSerializer().serializeToString(n) : '').join('').replace(/\sxmlns(:\w+)?="[^"]*"/g, '');
    if (styleCache.size > 400) styleCache.clear();
    styleCache.set(key, out); return out;
  }
  // #rrggbbaa → ['#rrggbb', alpha]; anything else passes through with alpha 1
  function splitAlpha(c) { if (typeof c === 'string' && /^#[0-9a-f]{8}$/i.test(c)) return [c.slice(0, 7), Math.round(parseInt(c.slice(7), 16) / 255 * 1000) / 1000]; return [c, 1]; }
  // the paintable elements of a markup, in document order (index = st.paths key)
  function partsOfRoot(root) { return [...root.querySelectorAll(GEO_TAGS)].filter(el => !el.closest('defs,clipPath,mask,pattern,symbol,marker')); }
  function partsOf(markup) {
    const doc = new DOMParser().parseFromString(`<svg xmlns="${NS}" xmlns:xlink="http://www.w3.org/1999/xlink">${markup}</svg>`, 'image/svg+xml');
    const look = (el, prop) => { for (let e = el; e && e.nodeType === 1; e = e.parentNode) { const v = (e.style && e.style.getPropertyValue(prop)) || e.getAttribute(prop); if (v) return v.trim(); } return prop === 'fill' ? '#000000' : 'none'; };
    return partsOfRoot(doc.documentElement).map((el, idx) => ({ idx, tag: el.tagName, fill: look(el, 'fill'), stroke: look(el, 'stroke') }));
  }
  // the exact markup drawn for a leaf item (colour map → style → warp/perspective), without id prefixes
  function itemMarkup(it) {
    const src = DOC.source(it);
    let s = U.recolor(src.s, it.colors);
    if (it.style) s = applyStyle(s, it.style, it, src.vb);
    if (TF.isDeformed(it)) { try { s = TF.deform(TF.prepare(src.vb, s), it); } catch (e) { } }
    return { vb: src.vb, s };
  }
  // geometry of an item as one compound path in its parent space (for clip paths)
  function pathOf(it) {
    const m = full(Object.assign({}, it, { hide: false }), 'po');
    const p = TF.prepare('-4096 -4096 8192 8192', m, { split: false });
    return p.shapes.map(s => TF.geoD(s)).join(' ');
  }
  function inner(it, pfx = '', live = false) {
    if (it.kind === 'paint') return PAINT.markup(it, live);
    if (it.kind === 'group') {
      const sx = it.w / it.bw, sy = it.h / it.bh;
      let kids = it.children, defs = '', open = '', close = '';
      const cc = it.clip && kids.find(c => c.id === it.clip.id);
      if (cc) {
        kids = kids.filter(c => c !== cc);
        const cid = `${pfx}${it.id}_clip`;
        if (it.clip.type === 'mask') { defs = `<mask id="${cid}" maskUnits="userSpaceOnUse" x="-8192" y="-8192" width="16384" height="16384">${full(Object.assign({}, cc, { hide: false }), pfx + 'm')}</mask>`; open = `<g mask="url(#${cid})">`; }
        else { defs = `<clipPath id="${cid}" clipPathUnits="userSpaceOnUse"><path d="${pathOf(cc)}"/></clipPath>`; open = `<g clip-path="url(#${cid})">`; }
        close = '</g>';
      }
      return `<g transform="scale(${Math.round(sx * 1e5) / 1e5} ${Math.round(sy * 1e5) / 1e5})">${defs ? `<defs>${defs}</defs>` : ''}${open}${kids.map(c => full(c, pfx, live)).join('')}${close}</g>`;
    }
    const src = DOC.source(it);
    // colour map first, so colours the user picked in style/per-part settings are never re-mapped afterwards
    let s = U.recolor(src.s, it.colors);
    if (it.style) s = applyStyle(s, it.style, it, src.vb);
    if (TF.isDeformed(it)) { try { s = TF.deform(TF.prepare(src.vb, s), it); } catch (e) { console.warn('deform failed', e); } }
    s = PAINT.masked(it, U.prefixIds(s, pfx + it.id + '_'), src.vb, pfx + it.id + '_er');
    return `<svg x="${f(-it.w / 2)}" y="${f(-it.h / 2)}" width="${f(it.w)}" height="${f(it.h)}" viewBox="${src.vb}" preserveAspectRatio="none" overflow="visible">${s}</svg>`;
  }
  function full(it, pfx = '', live = false) {
    if (it.hide) return live ? `<g data-id="${it.id}" style="display:none"></g>` : '';
    const op = it.op < 1 ? ` opacity="${f(it.op)}"` : '';
    return `<g transform="${transformOf(it)}"${op}${live ? ` data-id="${it.id}"` : ''}>${inner(it, pfx, live)}</g>`;
  }
  function contentKey(it) {
    if (it.kind === 'paint') { const s = PAINT.session; return 'p' + it.v + it.w + ',' + it.h + (s && s.id === it.id && !s.fade ? 'x' : ''); }
    const er = it.er ? '|er' + it.er.reduce((n, e) => n + e.d.length, it.er.length * 7) : '';
    if (it.kind === 'group') return 'g' + it.w + ',' + it.h + ',' + it.bw + ',' + it.bh + JSON.stringify(it.children) + JSON.stringify(it.clip || null);
    return er + it.kind + (it.ref || '') + it.w + ',' + it.h + JSON.stringify(it.colors) + JSON.stringify(it.style || null) + (it.warp ? JSON.stringify(it.warp) : '') + (it.persp ? it.persp.join(',') : '')
      + (it.kind === 'shape' ? (it.geo ? JSON.stringify(it.geo.shapes) + it.geo.tpl.length : it.s.length + it.vb + it.s.slice(0, 80) + it.s.slice(-80)) : '');
  }

  /* ---- live canvas ---- */
  const nodes = new Map();   // top-level id -> {g, key}
  const subKeys = new Map(); // nested id -> content key
  let layer;
  function init() { layer = document.getElementById('items'); }
  function syncItem(it) {
    const top = !DOC.parentOf(it.id);
    if (!top) return syncNested(it);
    let n = nodes.get(it.id);
    if (!n) { const g = document.createElementNS(NS, 'g'); g.dataset.top = it.id; g.dataset.id = it.id; n = { g, key: '' }; nodes.set(it.id, n); }
    n.g.setAttribute('transform', transformOf(it));
    if (it.op < 1) n.g.setAttribute('opacity', it.op); else n.g.removeAttribute('opacity');
    n.g.style.display = it.hide ? 'none' : '';
    const k = contentKey(it);
    if (k !== n.key) { n.g.innerHTML = inner(it, '', true); n.key = k; }
    return n.g;
  }
  function nodeOf(id) { const q = `[data-id="${CSS.escape(id)}"]`, s = PAINT.session; return layer.querySelector(q) || (s && s.ag.querySelector(q)); }
  function syncNested(it) {
    const el = nodeOf(it.id); if (!el) return null;
    el.setAttribute('transform', transformOf(it));
    if (it.op < 1) el.setAttribute('opacity', it.op); else el.removeAttribute('opacity');
    const k = contentKey(it);
    if (subKeys.get(it.id) !== k) { el.innerHTML = inner(it, '', true); subKeys.set(it.id, k); }
    return el;
  }
  let known = new Set();
  function sync() {
    const live = new Set(), fresh = [], all = new Set(); let prev = null;
    DOC.walk(it => { all.add(it.id); });
    subKeys.clear(); let box = layer; const cut = PAINT.split(); // while a paint layer is in the hand, what lies above it lives in a second stage
    DOC.items.forEach(it => {
      // really new parts pop in; strokes, and parts that only moved into/out of a folder, do not
      if (!nodes.has(it.id) && it.kind !== 'shape' && it.kind !== 'paint' && !known.has(it.id) && !(it.children || []).some(c => known.has(c.id))) fresh.push(it);
      const g = syncItem(it); live.add(it.id);
      const expected = prev ? prev.nextSibling : box.firstChild;
      if (expected !== g || g.parentNode !== box) box.insertBefore(g, expected);
      prev = g; if (cut && cut.id === it.id) { box = cut.g; prev = null; }
    });
    for (const [id, n] of nodes) if (!live.has(id)) { nodes.delete(id); all.has(id) ? n.g.remove() : MOTION.exitNode(n.g); }
    known = all; PAINT.nested();
    if (fresh.length && fresh.length < 40) fresh.forEach((it, i) => MOTION.popItem(it, Math.min(i * 55, 420)));
  }
  function transformOnly(it) { const n = nodes.get(it.id); const el = n ? n.g : nodeOf(it.id); if (el) el.setAttribute('transform', transformOf(it)); }

  /* ---- export ---- */
  // paint layers go in as embedded pictures (call PAINT.prepare() first) or, for a pure vector file, not at all
  function exportSVG(o = {}) { return PAINT.asFile(() => writeSVG(o), o.vectorOnly); }
  function writeSVG({ bg = null, size = null, credit = true } = {}) {
    const W = DOC.W, H = DOC.H, used = new Set();
    DOC.walk(it => { if (it.kind === 'asset') used.add((AS.meta(it.ref) || {}).src); if (it.kind === 'shape' && it.from) used.add(it.from); });
    const cred = [];
    if (used.has('twemoji')) cred.push('Twemoji graphics (c) Twitter, Inc. and contributors, CC-BY 4.0 - https://github.com/jdecked/twemoji');
    if (used.has('noto')) cred.push('Noto Emoji (c) Google, Apache License 2.0 - https://github.com/googlefonts/noto-emoji');
    const meta = credit && cred.length ? `<!-- Made with SVG Emoji Maker. Includes: ${cred.join(' | ')} -->` : '';
    const sz = size ? `width="${size}" height="${size}"` : `width="${W}" height="${H}"`;
    const back = bg ? `<rect width="${W}" height="${H}" fill="${bg}"/>` : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${W} ${H}" ${sz}>${meta}${back}${DOC.items.map(i => full(i)).join('')}</svg>`;
  }
  let thumbN = 0;
  function thumbOf(it) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    TF.visualPoints(it).forEach(([x, y]) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); });
    const w = x1 - x0, h = y1 - y0, pad = Math.max(w, h) * 0.06 + 1;
    return `<svg viewBox="${f(x0 - pad)} ${f(y0 - pad)} ${f(w + 2 * pad)} ${f(h + 2 * pad)}" xmlns="${NS}">${full(Object.assign({}, it, { hide: false }), 't' + (++thumbN) + '_')}</svg>`;
  }
  function assetPreview(id) {
    const a = AS.get(id); if (!a) return '';
    return `<svg class="pv" viewBox="${a.vb}" xmlns="${NS}">${U.prefixIds(a.s, 'pv' + id.replace(/\W/g, '') + '_')}</svg>`;
  }
  return { init, sync, syncItem, transformOnly, exportSVG, full, inner, thumbOf, assetPreview, pathOf, applyStyle, nodes, nodeOf, itemMarkup, partsOf, splitAlpha };
})();
