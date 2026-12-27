/* ===== DEDUP: duplicate detection for the asset library =====
   Signals per asset:
     sha  – SHA-256 (Web Crypto) of the normalised markup (ids renamed, numbers rounded, attributes sorted, path data absolute)
     geo  – SHA-256 of the geometry only (all colours removed) → tells colour variants (skin tones, recolours) apart from copies
     fp   – raster fingerprint: 64-bit difference hash + 4×4 colour grid + coverage, rendered by the browser itself
   plus Unicode / metadata (emoji, name, source, kind).
   Rules: exact copies or visually identical copies of the same emoji from the same set are merged automatically
   (best copy kept, an alias keeps every old id working). Different emoji, skin-tone / gender variants and
   different art sets are never merged. Anything close but uncertain goes to manual review.
   User uploads are never removed automatically. */
const DEDUP = (() => {
  const NS = 'http://www.w3.org/2000/svg';
  const BUILD = (() => { try { return JSON.parse(U.blob('dedup-data')); } catch (e) { return null; } })();
  // build-time results: { sig: {id: [sha, geo, fp]}, aliases: {old: kept}, review: [[a, b, kind, score]], report: {...} }
  const sig = new Map(Object.entries((BUILD && BUILD.sig) || {}));

  /* ---------- normalisation ---------- */
  const r2 = v => { const n = Math.round(parseFloat(v) * 100) / 100; return Object.is(n, -0) ? '0' : String(n); };
  const nums = v => v.replace(/-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi, r2);
  function hex6(c) { c = c.toLowerCase(); return c.length === 4 ? '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3] : c; }
  const colorVal = v => v.replace(/#[0-9a-f]{3}(?![0-9a-f])|#[0-9a-f]{6}/gi, hex6).replace(/\bwhite\b/gi, '#ffffff').replace(/\bblack\b/gi, '#000000');
  const COLOR_ATTR = new Set(['fill', 'stroke', 'stop-color', 'color', 'flood-color', 'lighting-color', 'opacity', 'fill-opacity', 'stroke-opacity', 'stop-opacity']);
  const SKIP_TAG = new Set(['title', 'desc', 'metadata', 'script', 'style']);
  function normPath(d) {
    try { if (window.SvgPath) return window.SvgPath(d).abs().unshort().round(2).toString(); } catch (e) { }
    return nums(d.replace(/\s+/g, ' ').trim());
  }
  function serialize(vb, s, geoOnly) {
    const doc = new DOMParser().parseFromString(`<svg xmlns="${NS}" xmlns:xlink="http://www.w3.org/1999/xlink">${s}</svg>`, 'image/svg+xml');
    if (doc.querySelector('parsererror')) return (geoOnly ? 'g|' : 'c|') + vb + '|' + s.replace(/\s+/g, ' ');
    const ids = new Map(); let n = 0;
    doc.documentElement.querySelectorAll('[id]').forEach(el => ids.set(el.id, 'i' + (n++)));
    const ref = v => v.replace(/url\(\s*['"]?#([^)'"]+)['"]?\s*\)/g, (m, i) => `url(#${ids.get(i) || i})`);
    const out = [];
    const walk = el => {
      const tag = el.tagName.replace(/^.*:/, '').toLowerCase();
      if (SKIP_TAG.has(tag)) return;
      const attrs = [];
      for (const a of el.attributes) {
        const name = a.name.toLowerCase();
        if (/^(xmlns|data-|inkscape|sodipodi|class$|aria-|role$)/.test(name)) continue;
        let v = a.value.trim();
        if (name === 'id') { v = ids.get(a.value); }
        else if (name === 'href' || name === 'xlink:href') { v = v.startsWith('#') ? '#' + (ids.get(v.slice(1)) || v.slice(1)) : v; }
        else if (name === 'd') v = normPath(v);
        else if (name === 'style') {
          v = v.split(';').map(x => x.trim()).filter(Boolean).map(x => { const i = x.indexOf(':'); return [x.slice(0, i).trim().toLowerCase(), x.slice(i + 1).trim()]; })
            .filter(([k]) => !(geoOnly && COLOR_ATTR.has(k))).map(([k, x]) => k + ':' + nums(colorVal(ref(x)))).sort().join(';');
          if (!v) continue;
        } else {
          if (geoOnly && COLOR_ATTR.has(name)) continue;
          v = nums(colorVal(ref(v.replace(/\s+/g, ' '))));
        }
        if (geoOnly && tag === 'stop') continue;
        attrs.push(name + '=' + v);
      }
      attrs.sort();
      out.push('<' + tag + (attrs.length ? ' ' + attrs.join(' ') : '') + '>');
      [...el.children].forEach(walk);
      out.push('</' + tag + '>');
    };
    [...doc.documentElement.children].forEach(walk);
    return (geoOnly ? 'g|' : 'c|') + nums(vb) + '|' + out.join('');
  }
  async function sha(text) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('');
  }

  /* ---------- raster fingerprint ---------- */
  const cvs = {};
  function raster(vb, s, size = 32) {
    return new Promise((res, rej) => {
      const img = new Image();
      const url = URL.createObjectURL(new Blob([`<svg xmlns="${NS}" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${vb}" width="${size}" height="${size}" preserveAspectRatio="xMidYMid meet">${s}</svg>`], { type: 'image/svg+xml' }));
      img.onload = () => {
        const cv = cvs[size] || (cvs[size] = Object.assign(document.createElement('canvas'), { width: size, height: size }));
        const g = cv.getContext('2d', { willReadFrequently: true }); g.clearRect(0, 0, size, size); g.drawImage(img, 0, 0, size, size);
        URL.revokeObjectURL(url); res(g.getImageData(0, 0, size, size).data);
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('render')); };
      img.src = url;
    });
  }
  async function fingerprint(vb, s) {
    const S = 32, px = await raster(vb, s, S);
    const lum = new Float32Array(S * S), rgb = new Float32Array(S * S * 3); let cov = 0;
    for (let i = 0; i < S * S; i++) {
      const a = px[i * 4 + 3] / 255; cov += a;
      for (let k = 0; k < 3; k++) rgb[i * 3 + k] = px[i * 4 + k] * a + 255 * (1 - a); // over white
      lum[i] = .299 * rgb[i * 3] + .587 * rgb[i * 3 + 1] + .114 * rgb[i * 3 + 2];
    }
    const cell = (x0, x1, y0, y1, f) => { let t = 0, n = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { t += f(y * S + x); n++; } return t / Math.max(n, 1); };
    // 9×8 luminance grid → 64-bit dHash
    const grid = []; for (let y = 0; y < 8; y++) for (let x = 0; x < 9; x++) grid.push(cell(Math.floor(x * S / 9), Math.floor((x + 1) * S / 9), y * 4, y * 4 + 4, i => lum[i]));
    let bits = ''; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bits += grid[y * 9 + x] < grid[y * 9 + x + 1] ? '1' : '0';
    let dh = ''; for (let i = 0; i < 64; i += 4) dh += parseInt(bits.slice(i, i + 4), 2).toString(16);
    // 4×4 colour grid, 4 bits per channel
    let col = ''; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) for (let k = 0; k < 3; k++) col += Math.min(15, Math.round(cell(x * 8, x * 8 + 8, y * 8, y * 8 + 8, i => rgb[i * 3 + k]) / 17)).toString(16);
    return dh + col + Math.min(15, Math.round(cov / (S * S) * 15)).toString(16);
  }
  async function signature(vb, s) {
    const [a, b, c] = await Promise.all([sha(serialize(vb, s, false)), sha(serialize(vb, s, true)), fingerprint(vb, s).catch(() => '')]);
    return [a, b, c];
  }
  const POP = [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2, 3, 2, 3, 3, 4];
  function distance(fa, fb) {
    if (!fa || !fb || fa.length < 65 || fb.length < 65) return null;
    let ham = 0; for (let i = 0; i < 16; i++) ham += POP[parseInt(fa[i], 16) ^ parseInt(fb[i], 16)];
    let cd = 0; for (let i = 16; i < 64; i++) cd += Math.abs(parseInt(fa[i], 16) - parseInt(fb[i], 16));
    return { ham, color: cd / 48 * 17, cov: Math.abs(parseInt(fa[64], 16) - parseInt(fb[64], 16)) };
  }

  /* ---------- Unicode / metadata ---------- */
  const TONE = /[\u{1F3FB}-\u{1F3FF}]/gu, GENDER = /[♀♂]️?|‍/g;
  const baseChar = e => (e || '').replace(TONE, '').replace(GENDER, '').replace(/[\u{1F468}\u{1F469}\u{1F9D1}]/gu, 'P').replace(/️/g, '');
  const variationOf = (ma, mb) => ma.e && mb.e && ma.e !== mb.e && baseChar(ma.e) === baseChar(mb.e);
  const isUser = m => m.src === 'mine';
  const isLegacy = m => m.cats && m.cats.includes('legacy');
  function quality(m) { // which copy to keep
    return (isLegacy(m) ? 0 : 1000) + (isUser(m) ? 0 : 200) + Math.min(100, (m.tags || '').length) + (m.kind ? 5 : 0) - m.id.length / 100;
  }

  /* ---------- the scan ---------- */
  // items: [{m, sig:[sha, geo, fp]}] → {pairs, report}
  // second stage: compare the two assets pixel by pixel at a higher resolution
  const hiCache = new Map();
  async function hiRes(id, given) {
    if (hiCache.has(id)) return hiCache.get(id);
    const a = given || AS.get(id); let px = null;
    try { px = a ? await raster(a.vb, a.s, 96) : null; } catch (e) { }
    const vb = a ? a.vb.split(/[\s,]+/).map(Number) : [0, 0, 1, 1];
    const v = { px, ar: vb[2] / Math.max(vb[3], 1e-6) };
    if (hiCache.size > 400) hiCache.clear();
    hiCache.set(id, v); return v;
  }
  async function verify(idA, idB) {
    const [a, b] = await Promise.all([hiRes(idA), hiRes(idB)]);
    if (!a.px || !b.px) return 1;
    if (Math.abs(Math.log(a.ar / b.ar)) > .08) return 1;
    let diff = 0; const da = a.px, db = b.px;
    for (let i = 0; i < da.length; i += 4) if (Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]) + Math.abs(da[i + 3] - db[i + 3]) > 60) diff++;
    return diff / (da.length / 4);
  }
  async function analyse(items, decisions = {}) {
    const report = { scanned: items.length, exact: 0, visual: 0, removed: 0, review: 0, variations: 0, crossSet: 0 };
    const auto = [], review = [];
    const byShaGroups = new Map();
    items.forEach(x => { const k = x.sig[0]; if (!byShaGroups.has(k)) byShaGroups.set(k, []); byShaGroups.get(k).push(x); });
    const merged = new Set();
    const addAuto = (keep, drop, kind) => { if (merged.has(drop.m.id)) return; merged.add(drop.m.id); auto.push({ keep: keep.m.id, drop: drop.m.id, kind }); };
    const addReview = (a, b, kind, score) => { const key = pairKey(a.m.id, b.m.id); if (decisions[key]) return; review.push({ a: a.m.id, b: b.m.id, kind, score, key }); };
    // 1. exact copies
    byShaGroups.forEach(list => {
      if (list.length < 2) return;
      report.exact += list.length - 1;
      const sorted = [...list].sort((p, q) => quality(q.m) - quality(p.m)), keep = sorted[0];
      sorted.slice(1).forEach(x => { if (isUser(x.m) || isUser(keep.m)) addReview(keep, x, 'exact', 0); else addAuto(keep, x, 'exact'); });
    });
    // 2. visual copies (fingerprint), skipping pairs already identical
    const fpItems = items.filter(x => x.sig[2]); const cand = [];
    for (let i = 0; i < fpItems.length; i++) {
      const a = fpItems[i];
      for (let j = i + 1; j < fpItems.length; j++) {
        const b = fpItems[j];
        if (a.sig[0] === b.sig[0]) continue;
        const d = distance(a.sig[2], b.sig[2]); if (!d || d.ham > 6 || d.color > 12 || d.cov > 1) continue;
        cand.push([a, b, d]);
      }
    }
    for (const [a, b, d] of cand) {
      {
        const ma = a.m, mb = b.m;
        if (!isUser(ma) && !isUser(mb) && (ma.id.startsWith('np-') || mb.id.startsWith('np-') || (!ma.kind && !mb.kind && ma.src === mb.src && ma.e !== mb.e))) { report.variations++; continue; } // reviewed parts, and different emoji that look alike (clock faces)
        if (!isUser(ma) && !isUser(mb) && ma.src !== mb.src && !(isLegacy(ma) || isLegacy(mb))) { report.crossSet++; continue; } // Twemoji vs Noto: different artwork by design
        if (variationOf(ma, mb)) { report.variations++; continue; } // skin tone / gender variants are meaningful
        if (a.sig[1] === b.sig[1] && d.color > 2) { report.variations++; continue; } // same shapes, other colours = colour variant
        const px = await verify(ma.id, mb.id);
        if (px > .03) continue; // close at thumbnail size only: not a duplicate
        const identical = px <= .004;
        if (identical) report.visual++;
        const sameEmoji = ma.src === mb.src && ma.kind === mb.kind && (ma.e && ma.e === mb.e || (ma.kind && ma.cats.includes('components') && mb.cats.includes('components')));
        const legacyPair = isLegacy(ma) !== isLegacy(mb);
        if (identical && !isUser(ma) && !isUser(mb) && (sameEmoji || legacyPair)) {
          const [keep, drop] = quality(ma) >= quality(mb) ? [a, b] : [b, a]; addAuto(keep, drop, 'visual');
        } else if (!(isLegacy(ma) && isLegacy(mb))) addReview(a, b, identical ? 'visual' : 'similar', Math.round(px * 1000) / 10);
      }
    }
    // a hidden (legacy) asset only needs review against what users can actually see
    const vis = id => { const m = items.find(x => x.m.id === id); return m && !isLegacy(m.m); };
    const rv = review.filter(r => vis(r.a) || vis(r.b)).filter(r => !merged.has(r.a) && !merged.has(r.b));
    report.removed = auto.filter(x => !isLegacy(items.find(y => y.m.id === x.drop).m)).length;
    report.review = rv.length;
    return { auto, review: rv.sort((p, q) => p.score - q.score), report };
  }
  const pairKey = (a, b) => a < b ? a + '|' + b : b + '|' + a;

  /* ---------- runtime state: aliases + decisions (IndexedDB) ---------- */
  const buildAliases = (BUILD && BUILD.aliases) || {};
  let userAliases = {}, decisions = {};
  function loadState() { userAliases = DB.get('dedup.aliases', {}); decisions = DB.get('dedup.decisions', {}); }
  function resolve(id) { let n = 0; while (n++ < 8) { const nx = userAliases[id] || buildAliases[id]; if (!nx || nx === id) break; id = nx; } return id; }
  const isAliased = id => resolve(id) !== id;

  async function sigOf(m) {
    if (!isUser(m) && sig.has(m.id)) return sig.get(m.id);
    const a = AS.get(m.id); if (!a) return null;
    const s = await signature(a.vb, a.s); sig.set(m.id, s); return s;
  }
  // full scan (runtime): built-in signatures come from the build, uploads are hashed now
  async function scan(onProgress) {
    const metas = AS.allMetas().filter(m => !isAliased(m.id) && !isLegacy(m)); // hidden drawings only serve old projects
    const items = [];
    for (let i = 0; i < metas.length; i++) {
      const s = await sigOf(metas[i]); if (s) items.push({ m: metas[i], sig: s });
      if (onProgress && i % 50 === 0) { onProgress(i / metas.length); await new Promise(r => setTimeout(r)); }
    }
    const res = await analyse(items, decisions);
    const totalAuto = Object.keys(buildAliases).length;
    res.report.scanned = items.length + Object.keys(buildAliases).length + Object.keys(userAliases).length;
    res.report.removed += totalAuto + Object.keys(userAliases).length - res.auto.length;
    res.build = BUILD && BUILD.report;
    return res;
  }
  // a single new upload vs everything else: [{id, kind, score}]
  async function check(vb, s, exceptId) {
    const me = await signature(vb, s), out = [];
    const metas = AS.allMetas().filter(m => m.id !== exceptId && !isAliased(m.id));
    for (const m of metas) {
      const o = await sigOf(m); if (!o) continue;
      if (o[0] === me[0]) { out.push({ id: m.id, kind: 'exact', score: 0 }); continue; }
      const d = distance(me[2], o[2]);
      if (d && d.ham <= 6 && d.color <= 12 && d.cov <= 1 && !(o[1] === me[1] && d.color > 2)) out.push({ id: m.id, kind: 'cand', score: 0 });
    }
    // confirm thumbnail matches pixel by pixel at a higher resolution
    hiCache.delete('__upload'); await hiRes('__upload', { vb, s });
    for (const c of out) {
      if (c.kind === 'exact') continue;
      const px = await verify('__upload', c.id);
      c.kind = px <= .004 ? 'visual' : px <= .03 ? 'similar' : null; c.score = Math.round(px * 1000) / 10;
    }
    hiCache.delete('__upload');
    return { sig: me, matches: out.filter(c => c.kind).sort((a, b) => a.score - b.score).slice(0, 6) };
  }
  // user decision: keep both, or merge drop → keep (references follow; uploads are only removed when the user merges)
  function decide(a, b, choice) {
    decisions[pairKey(a, b)] = choice; DB.set('dedup.decisions', decisions);
  }
  function merge(keep, drop) {
    userAliases[drop] = keep; DB.set('dedup.aliases', userAliases);
    decide(keep, drop, 'merge:' + keep);
    AS.redirect(drop, keep);
  }
  function unmerge(drop) { delete userAliases[drop]; DB.set('dedup.aliases', userAliases); AS.rebuild(); }

  return { serialize, sha, signature, fingerprint, distance, analyse, scan, check, resolve, isAliased, merge, decide, unmerge, loadState, pairKey, buildReport: () => BUILD && BUILD.report, userMerges: () => ({ ...userAliases }), decisions: () => ({ ...decisions }) };
})();
