/* ===== SVG inspection: clean, analyse and validate an SVG before it is used =====
   Nothing is removed silently: every change made while cleaning is reported as a note. */
const INSPECT = (() => {
  const NS = 'http://www.w3.org/2000/svg';
  const UNSAFE = ['script', 'foreignObject', 'iframe', 'object', 'embed', 'audio', 'video', 'animate', 'animateTransform', 'animateMotion', 'set'];
  const GEO = new Set(['path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon']);
  const DEF_TAGS = new Set(['defs', 'lineargradient', 'radialgradient', 'clippath', 'mask', 'filter', 'pattern', 'symbol', 'marker', 'style', 'title', 'desc', 'metadata']);
  const toHex = c => {
    if (!c) return null; c = c.trim();
    if (/^#[0-9a-f]{3,8}$/i.test(c)) return U.norm(c.slice(0, 7).length === 4 ? c : c.slice(0, 7));
    const m = c.match(/^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i); if (m) return '#' + [m[1], m[2], m[3]].map(v => (+v).toString(16).padStart(2, '0')).join('');
    return null;
  };

  // returns {svg (Element), notes:[{lvl,key,p}]} — parsing + security cleaning + CSS inlining
  function parse(text) {
    const notes = [];
    let doc = new DOMParser().parseFromString(text, 'image/svg+xml');
    // drawing programs leave attributes of their own (i:extraneous="self") whose prefix is not declared: not valid XML, so drop them and read again
    if (doc.querySelector('parsererror')) doc = new DOMParser().parseFromString(text.replace(/\s(?!xml|xlink)[a-z][\w-]*:[\w-]+\s*=\s*("[^"]*"|'[^']*')/gi, ''), 'image/svg+xml');
    const svg = doc.documentElement;
    if (!svg || svg.nodeName.toLowerCase() !== 'svg' || doc.querySelector('parsererror')) { const e = new Error(T('ins.err.parse')); e.code = 'parse'; throw e; }
    // security: report each removal
    const removed = {};
    UNSAFE.forEach(t => svg.querySelectorAll(t).forEach(e => { removed[t] = (removed[t] || 0) + 1; e.remove(); }));
    let handlers = 0, ext = 0, raster = 0;
    svg.querySelectorAll('*').forEach(el => {
      [...el.attributes].forEach(a => {
        const nm = a.name.toLowerCase();
        if (nm.startsWith('on')) { el.removeAttribute(a.name); handlers++; }
        if ((nm === 'href' || nm === 'xlink:href')) {
          const v = a.value.trim();
          if (v.startsWith('#')) return;
          if (el.tagName.toLowerCase() === 'image' && /^data:image\/(png|jpe?g|gif|webp);/i.test(v)) { raster++; return; }
          el.removeAttribute(a.name); ext++;
        }
      });
    });
    Object.entries(removed).forEach(([t, n]) => notes.push({ lvl: 'warn', key: 'ins.removed', p: { tag: '<' + t + '>', n } }));
    if (handlers) notes.push({ lvl: 'warn', key: 'ins.handlers', p: { n: handlers } });
    if (ext) notes.push({ lvl: 'warn', key: 'ins.extref', p: { n: ext } });
    if (raster) notes.push({ lvl: 'warn', key: 'ins.raster', p: { n: raster } });
    // CSS <style> blocks would leak into the whole page: convert simple rules to inline styles
    const styles = [...svg.querySelectorAll('style')];
    if (styles.length) {
      let ok = 0, bad = 0;
      styles.forEach(st => {
        let sheet; try { sheet = new CSSStyleSheet(); sheet.replaceSync(st.textContent); } catch (e) { bad++; return; }
        [...sheet.cssRules].forEach(rule => {
          if (!rule.selectorText || /:(hover|focus|active|before|after|root)/.test(rule.selectorText)) { bad++; return; }
          let els; try { els = svg.querySelectorAll(rule.selectorText); } catch (e) { bad++; return; }
          els.forEach(el => { for (const prop of rule.style) { if (!el.style.getPropertyValue(prop)) el.style.setProperty(prop, rule.style.getPropertyValue(prop)); } });
          ok++;
        });
        st.remove();
      });
      notes.push({ lvl: 'info', key: 'ins.css', p: { n: ok } });
      if (bad) notes.push({ lvl: 'warn', key: 'ins.cssBad', p: { n: bad } });
    }
    return { svg, notes };
  }
  function viewBoxOf(svg, notes) {
    let vb = (svg.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
    const w = parseFloat(svg.getAttribute('width')), h = parseFloat(svg.getAttribute('height'));
    if (vb.length !== 4 || vb.some(v => !isFinite(v)) || vb[2] <= 0 || vb[3] <= 0) {
      vb = [0, 0, w > 0 ? w : 100, h > 0 ? h : 100];
      notes.push({ lvl: 'warn', key: 'ins.noViewBox', p: { vb: vb.join(' ') } });
    } else if (w > 0 && h > 0 && Math.abs(w / h - vb[2] / vb[3]) > 0.01 * (vb[2] / vb[3])) {
      notes.push({ lvl: 'warn', key: 'ins.aspect', p: { a: (w / h).toFixed(3), b: (vb[2] / vb[3]).toFixed(3) } });
    }
    const par = svg.getAttribute('preserveAspectRatio');
    if (par && par !== 'xMidYMid meet') notes.push({ lvl: 'info', key: 'ins.par', p: { v: par } });
    return { vb, w: w || null, h: h || null };
  }
  const serializeInner = svg => [...svg.childNodes].filter(n => n.nodeType === 1).map(n => new XMLSerializer().serializeToString(n)).join('').replace(/\sxmlns(:\w+)?="[^"]*"/g, '');
  // used for uploads and project files
  function clean(text) {
    const { svg, notes } = parse(text);
    const { vb } = viewBoxOf(svg, notes);
    return { vb: vb.join(' '), inner: serializeInner(svg), notes };
  }

  // full analysis of {vb, s} (already cleaned) mounted in the live DOM for real measurements
  function report(vbStr, markup, extraNotes = []) {
    const notes = [...extraNotes];
    const vb = vbStr.split(/[\s,]+/).map(Number);
    const m = document.createElementNS(NS, 'svg');
    m.setAttribute('viewBox', vbStr); m.setAttribute('width', 200); m.setAttribute('height', 200);
    m.setAttribute('style', 'position:absolute;left:-99999px;top:0;opacity:0;pointer-events:none');
    m.innerHTML = markup; document.body.appendChild(m);
    const stats = { elements: 0, paths: 0, shapes: 0, groups: 0, depth: 0, clipPaths: 0, masks: 0, gradients: 0, filters: 0, patterns: 0, transforms: 0, uses: 0, texts: 0, images: 0, defs: 0, inlineStyles: 0, opacity: 0, hidden: 0 };
    const fills = new Map(), strokes = new Map();
    const ids = new Set([...m.querySelectorAll('[id]')].map(e => e.id));
    const missing = new Set(); let broken = 0, empty = 0, outside = 0, invisible = 0;
    const flags = new Map();
    const add = (map, c) => { const h = toHex(c); if (h) map.set(h, (map.get(h) || 0) + 1); };
    const all = [...m.querySelectorAll('*')];
    all.forEach(el => {
      const tag = el.tagName.toLowerCase(); stats.elements++;
      let d = 0; for (let n = el.parentNode; n && n !== m; n = n.parentNode) d++; stats.depth = Math.max(stats.depth, d + 1);
      if (tag === 'g') stats.groups++;
      if (tag === 'path') stats.paths++;
      if (GEO.has(tag)) stats.shapes++;
      if (tag === 'clippath') stats.clipPaths++;
      if (tag === 'mask') stats.masks++;
      if (tag === 'lineargradient' || tag === 'radialgradient') stats.gradients++;
      if (tag === 'filter') stats.filters++;
      if (tag === 'pattern') stats.patterns++;
      if (tag === 'use') stats.uses++;
      if (tag === 'text') stats.texts++;
      if (tag === 'image') stats.images++;
      if (tag === 'defs') stats.defs++;
      if (el.hasAttribute('transform')) stats.transforms++;
      if (el.getAttribute('style')) stats.inlineStyles++;
      // references
      for (const a of el.attributes) {
        const v = a.value; let mm; const re = /url\(\s*['"]?#([^)'"]+)['"]?\s*\)/g;
        while ((mm = re.exec(v))) if (!ids.has(mm[1])) missing.add(mm[1]);
        if ((a.name === 'href' || a.name === 'xlink:href') && v.startsWith('#') && !ids.has(v.slice(1))) missing.add(v.slice(1));
      }
      if (!GEO.has(tag) && tag !== 'use' && tag !== 'text' && tag !== 'image') return;
      if (el.closest('defs,clipPath,mask,pattern,symbol,marker')) return;
      const cs = getComputedStyle(el);
      if (cs.fill && cs.fill !== 'none' && tag !== 'line') add(fills, cs.fill);
      if (cs.stroke && cs.stroke !== 'none') add(strokes, cs.stroke);
      if (parseFloat(cs.opacity) < 1 || parseFloat(cs.fillOpacity) < 1) stats.opacity++;
      const f = [];
      if (tag === 'path') {
        const dd = el.getAttribute('d') || '';
        if (!dd.trim()) { f.push('empty'); empty++; }
        else { try { const sp = SvgPath(dd); if (sp.err) { f.push('broken'); broken++; } } catch (e) { f.push('broken'); broken++; } }
      }
      const hidden = cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0 || (cs.fill === 'none' && (cs.stroke === 'none' || parseFloat(cs.strokeWidth) === 0));
      if (hidden) { f.push('hidden'); stats.hidden++; invisible++; }
      let bb = null; try { bb = el.getBBox(); } catch (e) { }
      if (bb && !f.includes('empty') && bb.width < 1e-6 && bb.height < 1e-6) { f.push('zero'); empty++; }
      if (bb && bb.width + bb.height > 0 && el.getCTM) {
        const C = el.getCTM(), sc = Math.min(200 / vb[2], 200 / vb[3]), ox = (200 - vb[2] * sc) / 2, oy = (200 - vb[3] * sc) / 2;
        if (C) {
          const pts = [[bb.x, bb.y], [bb.x + bb.width, bb.y], [bb.x, bb.y + bb.height], [bb.x + bb.width, bb.y + bb.height]].map(([x, y]) => [((C.a * x + C.c * y + C.e) - ox) / sc + vb[0], ((C.b * x + C.d * y + C.f) - oy) / sc + vb[1]]);
          const tol = Math.max(vb[2], vb[3]) * 0.01;
          if (pts.some(([x, y]) => x < vb[0] - tol || y < vb[1] - tol || x > vb[0] + vb[2] + tol || y > vb[1] + vb[3] + tol)) { f.push('outside'); outside++; }
        }
      }
      if (f.length) flags.set(el, f);
    });
    if (broken) notes.push({ lvl: 'error', key: 'ins.broken', p: { n: broken } });
    if (empty) notes.push({ lvl: 'warn', key: 'ins.empty', p: { n: empty } });
    if (invisible) notes.push({ lvl: 'warn', key: 'ins.invisible', p: { n: invisible } });
    if (outside) notes.push({ lvl: 'info', key: 'ins.outside', p: { n: outside } });
    if (missing.size) notes.push({ lvl: 'error', key: 'ins.missingRef', p: { ids: [...missing].slice(0, 6).map(x => '#' + x).join(', ') } });
    if (stats.texts) notes.push({ lvl: 'warn', key: 'ins.text', p: { n: stats.texts } });
    if (stats.filters) notes.push({ lvl: 'info', key: 'ins.filters', p: { n: stats.filters } });
    if (stats.uses) notes.push({ lvl: 'info', key: 'ins.uses', p: { n: stats.uses } });
    if (stats.gradients) notes.push({ lvl: 'info', key: 'ins.gradients', p: { n: stats.gradients } });
    if (stats.masks || stats.clipPaths) notes.push({ lvl: 'info', key: 'ins.clips', p: { c: stats.clipPaths, m: stats.masks } });
    if (!stats.shapes && !stats.images && !stats.texts && !stats.uses) notes.push({ lvl: 'error', key: 'ins.nothing' });
    // hierarchy
    let idx = 0;
    function node(el, depth) {
      const tag = el.tagName.toLowerCase(), i = idx++;
      el.setAttribute('data-ins', i);
      let bb = null; try { if (el.getBBox) bb = el.getBBox(); } catch (e) { }
      const cs = getComputedStyle(el);
      const kids = [...el.children].map(c => node(c, depth + 1));
      const geoT = GEO.has(tag) && tag !== 'line';
      return { i, tag, id: el.id || '', cls: el.getAttribute('class') || '', depth, fill: geoT && cs.fill !== 'none' ? toHex(cs.fill) : null, stroke: GEO.has(tag) && cs.stroke !== 'none' ? toHex(cs.stroke) : null, op: parseFloat(cs.opacity), transform: el.getAttribute('transform') || '', clip: el.getAttribute('clip-path') || '', mask: el.getAttribute('mask') || '', filter: el.getAttribute('filter') || '', def: DEF_TAGS.has(tag) || !!el.closest('defs'), bb: bb && bb.width + bb.height > 0 ? [bb.x, bb.y, bb.width, bb.height] : null, flags: flags.get(el) || [], kids };
    }
    const tree = [...m.children].map(c => node(c, 0));
    const tagged = serializeInner(m);
    m.remove();
    const lvl = notes.some(n => n.lvl === 'error') ? 'error' : notes.some(n => n.lvl === 'warn') ? 'warn' : 'ok';
    return { vb, stats, fills: [...fills.entries()].sort((a, b) => b[1] - a[1]), strokes: [...strokes.entries()].sort((a, b) => b[1] - a[1]), notes, tree, tagged, lvl };
  }
  // isolated preview of one element (by data-ins index) inside the tagged markup
  function isolate(rep, i) {
    const doc = new DOMParser().parseFromString(`<svg xmlns="${NS}">${rep.tagged}</svg>`, 'image/svg+xml');
    const root = doc.documentElement, target = root.querySelector(`[data-ins="${i}"]`);
    if (!target) return '';
    // hide every renderable that is not the target, its ancestor or its descendant (defs stay)
    root.querySelectorAll('*').forEach(el => {
      if (el === target || el.contains(target) || target.contains(el)) return;
      if (el.closest('defs,clipPath,mask,linearGradient,radialGradient,pattern,filter,symbol,marker')) return;
      if (DEF_TAGS.has(el.tagName.toLowerCase())) return;
      el.setAttribute('display', 'none');
    });
    return [...root.childNodes].map(n => n.nodeType === 1 ? new XMLSerializer().serializeToString(n) : '').join('').replace(/\sxmlns(:\w+)?="[^"]*"/g, '');
  }
  return { clean, parse, report, isolate, toHex };
})();
