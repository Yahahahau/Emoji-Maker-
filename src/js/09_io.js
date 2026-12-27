const APP_VERSION = '3.0';
/* ===== IO: export, projects, settings, credits ===== */
const IO = (() => {
  const { $, esc } = U;
  const modal = () => $('#modal'), box = () => $('#modalBox');
  function open(html) { CURSOR.unlock(); CURSOR.touchHide(); box().classList.remove('wide', 'xwide'); box().innerHTML = html; hydrateIcons(box());
    if (!modal().classList.contains('show')) returnTo = document.activeElement;
    const h = box().querySelector('h3'), app = $('#app'); if (h) { h.id = 'modalTitle'; box().setAttribute('aria-labelledby', 'modalTitle'); }
    modal().classList.add('show'); if (app) app.inert = true; box().tabIndex = -1; box().focus({ preventScroll: true }); }
  let returnTo = null;
  function trap(e) {
    if (e.key !== 'Tab' || !modal().classList.contains('show') || document.getElementById('picView') || document.querySelector('.cstudio.show')) return;
    const f = [...box().querySelectorAll('button,a[href],input,textarea,select,summary,[tabindex="0"]')].filter(x => !x.disabled && x.offsetParent !== null); if (!f.length) return;
    const i = f.indexOf(document.activeElement);
    if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
  }
  function closeModal() { CURSOR.unlock(); CURSOR.touchHide(); modal().classList.remove('show'); const app = $('#app'); if (app) app.inert = false; if (returnTo && returnTo.isConnected && returnTo !== document.body) returnTo.focus({ preventScroll: true }); returnTo = null; setTimeout(() => { if (!modal().classList.contains('show')) box().innerHTML = ''; }, 220); }
  const head = t => `<h3>${esc(t)}<button class="btn sq" data-close aria-label="${esc(T('common.close'))}">${icon('x')}</button></h3>`;
  function openModal(html, setup) { open(html); setup && setup(box()); }

  /* ---- downloads: artifact capability when present, normal download elsewhere ---- */
  let dlP = null;
  function dlCap() { if (!dlP) dlP = (window.claude && typeof window.claude.use === 'function') ? window.claude.use('downloads').catch(() => null) : Promise.resolve(null); return dlP; }
  async function saveFile(filename, data, mime) {
    const dl = await dlCap();
    if (dl) {
      try { await dl.save({ filename, data }); U.toast(T('io.saved', { f: filename })); return true; }
      catch (err) {
        const c = err && err.code;
        if (c === 'declined') { U.toast(T('io.declined')); return false; }
        if (c === 'rate_limited') { U.toast(T('io.rate')); return false; }
        if (c === 'host_unavailable') { U.toast(T('io.hostNo')); return false; }
      }
    }
    if (framed()) return 'preview'; // sandboxed hosts (e.g. Sekai) drop downloads silently: let the caller show the preview page
    U.download(data instanceof Blob ? data : new Blob([data], { type: mime }), filename);
    return true;
  }
  const framed = () => { try { return window.self !== window.top; } catch (e) { return true; } };
  const blobToDataURL = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b); });

  /* ---- save preview page: works where downloads are blocked (long-press / right-click save, copy, share) ---- */
  // Full-screen picture and nothing else, so press-and-hold gives the phone's own "Save image" menu.
  // (In Sekai a download link replaces the whole app with the picture: that works too, but the work is gone.)
  function pictureView(png, name) {
    const url = URL.createObjectURL(png), v = document.createElement('div'), from = document.activeElement;
    v.id = 'picView'; v.setAttribute('role', 'dialog'); v.setAttribute('aria-modal', 'true'); v.setAttribute('aria-label', T('sp.full'));
    v.innerHTML = `<div class="pvBar"><button class="btn solid" id="pvBack">${icon('back2')}<span class="lbl">${esc(T('sp.backApp'))}</span></button><p>${esc(T(matchMedia('(pointer:coarse)').matches ? 'sp.hold' : 'sp.hintMouse'))}</p></div><div class="pvStage"><img src="${url}" alt="${esc(name)}.png" draggable="true"></div>`;
    document.body.appendChild(v); requestAnimationFrame(() => v.classList.add('show'));
    const close = () => { removeEventListener('keydown', key, true); v.classList.remove('show'); setTimeout(() => { v.remove(); URL.revokeObjectURL(url); }, 240); if (from && from.isConnected) from.focus({ preventScroll: true }); };
    const key = ev => { if (ev.key === 'Escape') { ev.stopPropagation(); close(); } if (ev.key === 'Tab') { ev.preventDefault(); $('#pvBack').focus(); } };
    addEventListener('keydown', key, true); $('#pvBack').onclick = close; $('#pvBack').focus({ preventScroll: true });
  }
  async function savePreview({ fmt, name, png, svg, json, back }) {
    const file = png ? new File([png], name + '.png', { type: 'image/png' }) : null;
    const canShare = !!(file && navigator.canShare && (() => { try { return navigator.canShare({ files: [file] }); } catch (e) { return false; } })());
    const canClipImg = !!(png && navigator.clipboard && navigator.clipboard.write && window.ClipboardItem);
    const inHost = PLATFORM.name === 'sekai' && framed(), canLink = !!(png && inHost && PLATFORM.uploadImage);
    const src = png ? await blobToDataURL(png) : null;
    const text = fmt === 'json' ? json : svg;
    const touch = matchMedia('(pointer:coarse)').matches;
    const B = (id, ic, key, cls = 'solid') => `<button class="btn ${cls}" id="${id}">${icon(ic)}<span class="lbl">${esc(T(key))}</span></button>`;
    open(`${head(T('sp.title'))}
      ${src ? `<div class="preview spImg"><img id="spImg" src="${src}" alt="${esc(name)}.png" draggable="true"></div>
      <p class="spHint">${icon('info')}<span>${esc(T(touch ? 'sp.hintTouch' : 'sp.hintMouse'))}</span></p>` : ''}
      <div class="spBtns">
        ${png ? B('spFull', 'fit', 'sp.full', 'primary') : ''}
        ${canShare ? B('spShare', 'upload', 'sp.share') : ''}
        ${canClipImg ? B('spCopyImg', 'image', 'sp.copyImg') : ''}
        ${text ? B('spCopyTxt', 'code', fmt === 'json' ? 'sp.copyJson' : 'sp.copySvg') : ''}
        ${inHost ? '' : B('spDl', 'export', 'sp.tryDl', '')}
      </div>
      ${canLink ? `<section class="spLink" aria-live="polite"><b>${esc(T('sp.linkT'))}</b><p class="note">${esc(T('sp.linkD'))}</p><div class="spBtns">${B('spLink', 'upload', 'sp.linkGo')}</div></section>` : ''}
      ${text ? `<details class="spCode" ${fmt === 'png' ? '' : 'open'}><summary>${esc(T(fmt === 'json' ? 'sp.json' : 'sp.svg'))}</summary><textarea class="inp spTa" id="spTa" readonly spellcheck="false" aria-label="${esc(T(fmt === 'json' ? 'sp.json' : 'sp.svg'))}"></textarea></details>` : ''}
      ${inHost && png ? `<details class="spCode"><summary>${esc(T('sp.pageT'))}</summary><p class="note">${esc(T('sp.pageD'))}</p>${B('spDl', 'image', 'sp.pageGo')}</details>` : ''}
      <div class="mrow" style="justify-content:flex-start;margin:14px 0 0"><button class="btn" id="spBack">${icon('chev')}<span class="lbl">${esc(T('sp.back'))}</span></button></div>`);
    const ta = $('#spTa'); if (ta) { ta.value = text; ta.onfocus = () => ta.select(); }
    const b = box();
    b.onclick = e => { if (e.target.closest('[data-close]')) closeModal(); };
    $('#spBack').onclick = () => back ? back() : closeModal();
    if ($('#spFull')) $('#spFull').onclick = () => pictureView(png, name);
    if ($('#spShare')) $('#spShare').onclick = () => {
      navigator.share({ files: [file], title: name }).then(() => { }, err => { if (err && err.name !== 'AbortError') U.toast(T('sp.shareFail')); });
    };
    if ($('#spCopyImg')) $('#spCopyImg').onclick = () => {
      const items = { 'image/png': Promise.resolve(png) };
      navigator.clipboard.write([new ClipboardItem(items)]).then(() => U.toast(T('sp.copiedImg')), () => U.toast(T('sp.copyBlocked')));
    };
    if ($('#spCopyTxt')) $('#spCopyTxt').onclick = () => copyText(text, T('io.copied'));
    if (canLink) linkSection(b.querySelector('.spLink'), src);
    if ($('#spDl')) $('#spDl').onclick = () => {
      const fn = name + '.' + fmt, data = fmt === 'png' ? png : new Blob([text], { type: fmt === 'svg' ? 'image/svg+xml' : 'application/json' });
      if (inHost) { U.download(png, name + '.png'); return; }
      U.download(data, fn); U.toast(T('sp.dlMaybe'));
    };
  }
  // idle -> uploading -> link ready, or failed with a retry
  function linkSection(el, dataUrl) {
    const row = el.querySelector('.spBtns'), note = el.querySelector('.note');
    const go = async () => {
      const btn = $('#spLink'); btn.disabled = true; btn.setAttribute('aria-busy', 'true'); btn.querySelector('.lbl').textContent = T('sp.linkBusy');
      try {
        const u = await PLATFORM.uploadImage(dataUrl); if (!el.isConnected) return;
        note.textContent = T('sp.linkOk');
        row.innerHTML = `<a class="btn primary" id="spOpen" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${icon('image')}<span class="lbl">${esc(T('sp.linkOpen'))}</span></a><button class="btn solid" id="spCopyLink">${icon('copy')}<span class="lbl">${esc(T('sp.linkCopy'))}</span></button>`;
        $('#spOpen').onclick = ev => { if (PLATFORM.openUrl(u)) ev.preventDefault(); };
        $('#spCopyLink').onclick = () => copyText(u, T('sp.linkCopied'));
      } catch (err) {
        if (!el.isConnected) return;
        note.textContent = T('sp.linkFail'); btn.disabled = false; btn.removeAttribute('aria-busy'); btn.querySelector('.lbl').textContent = T('sp.linkRetry');
      }
    };
    $('#spLink').onclick = go;
  }
  async function copyText(t, msg) {
    try { await navigator.clipboard.writeText(t); U.toast(msg); }
    catch (e) {
      const ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = 0; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); U.toast(msg); } catch (e2) { U.toast(T('io.copyFail')); }
      ta.remove();
    }
  }
  // pictures go through the compositor when the document holds paint layers
  function svgToPng(svg, px) {
    if (PAINT.live().length) return PAINT.png(px, ex.bg === 'transparent' ? null : ex.bg === 'white' ? '#ffffff' : ex.color);
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })), img = new Image();
      img.onload = () => { const c = document.createElement('canvas'); c.width = c.height = px; c.getContext('2d').drawImage(img, 0, 0, px, px); URL.revokeObjectURL(url); c.toBlob(b => b ? res(b) : rej(new Error(T('io.pngFail'))), 'image/png'); };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error(T('io.renderFail'))); };
      img.src = url;
    });
  }

  /* ---- export ---- */
  const ex = Object.assign({ fmt: 'png', size: 1024, bg: 'transparent', color: '#ffffff', name: 'my-emoji' }, U.store.get('em.export', {}));
  function exportDialog() {
    let any = false; DOC.walk(i => { if (!i.hide && i.kind !== 'group') any = true; }); const paint = PAINT.live().filter(i => !DOC.isHidden(i) && !PAINT.isEmpty(i.v)).length;
    if (!any) { U.toast(T('io.empty')); return; }
    const F = { png: ['PNG', 'io.f.png'], svg: ['SVG', 'io.f.svg'], json: ['JSON', 'io.f.json'] };
    open(`${head(T('io.exportTitle'))}
      <div class="exGrid"><div class="preview" id="exPrev"></div>
      <div class="exSide">
        <div class="frow"><span class="flab">${esc(T('io.format'))}</span><div class="seg tall" id="exFmt">${Object.entries(F).map(([k, [n, d]]) => `<button data-v="${k}"><b>${n}</b><small>${esc(T(d))}</small></button>`).join('')}</div></div>
        <div class="frow" id="rowSize"><span class="flab">${esc(T('io.resolution'))}</span><div class="fline"><div class="seg" id="exSize">${[256, 512, 1024, 2048].map(z => `<button data-v="${z}">${z}</button>`).join('')}</div><label class="field exPx"><input id="exSizeIn" type="number" min="16" max="4096" step="1" aria-label="${esc(T('io.resolution'))}"><em>px</em></label></div></div>
        <div class="frow" id="rowBg"><span class="flab">${esc(T('io.background'))}</span><div class="fline"><div class="seg" id="exBg"><button data-v="transparent">${esc(T('io.bg.none'))}</button><button data-v="white">${esc(T('set.bg.white'))}</button><button data-v="color">${esc(T('io.bg.color'))}</button></div><button class="cbtn" id="exColor" aria-label="${esc(T('io.bg.color'))}" data-tip="${esc(T('io.bg.color'))}"></button></div></div>
        ${paint ? `<div class="frow" id="rowVec"><label class="toggle"><span>${esc(T('pt.vecOnly'))}<br><span class="note">${esc(T('pt.vecOnlyD', { n: paint }))}</span></span><input type="checkbox" id="exVec" ${ex.vec ? 'checked' : ''}></label></div>` : ''}
        <div class="frow"><label class="flab" for="exName">${esc(T('io.filename'))}</label><div class="fext"><input class="inp" id="exName"><span id="exExt"></span></div></div>
        <div class="note" id="exNote"></div>
      </div></div>
      <div class="mFoot"><button class="btn" id="exCopy">${icon('code')}<span class="lbl">${esc(T('io.copySvg'))}</span></button><span class="grow"></span><button class="btn solid" id="exPrevBtn">${icon('image')}<span class="lbl">${esc(T('sp.open'))}</span></button><button class="btn primary" id="exGo">${icon('export')}<span class="lbl">${esc(T('io.save'))}</span></button></div>`);
    box().classList.add('wide');
    const bgVal = () => ex.bg === 'transparent' ? null : ex.bg === 'white' ? '#ffffff' : ex.color;
    const vec = () => paint > 0 && ex.fmt === 'svg' && !!ex.vec; let shot = 0;
    const sync = async () => {
      U.store.set('em.export', ex);
      box().querySelectorAll('#exFmt button').forEach(b => b.classList.toggle('on', b.dataset.v === ex.fmt));
      box().querySelectorAll('#exSize button').forEach(b => b.classList.toggle('on', +b.dataset.v === ex.size));
      box().querySelectorAll('#exBg button').forEach(b => b.classList.toggle('on', b.dataset.v === ex.bg));
      $('#exExt').textContent = '.' + ex.fmt; $('#exSizeIn').value = ex.size; $('#exColor').style.setProperty('--c', ex.color); $('#exColor').style.display = ex.bg === 'color' ? '' : 'none';
      $('#rowSize').style.display = ex.fmt === 'png' ? '' : 'none'; $('#rowBg').style.display = ex.fmt === 'json' ? 'none' : '';
      if ($('#rowVec')) $('#rowVec').style.display = ex.fmt === 'svg' ? '' : 'none'; const my = ++shot; if (paint) { await PAINT.prepare(); if (my !== shot || !$('#exPrev')) return; }
      const svg = R.exportSVG({ bg: bgVal(), vectorOnly: vec() });
      if (paint && !vec()) { const c = await PAINT.render(512, bgVal()); if (my !== shot || !$('#exPrev')) return; $('#exPrev').innerHTML = ''; c.setAttribute('role', 'img'); c.setAttribute('aria-label', T('io.preview')); $('#exPrev').appendChild(c); }
      else $('#exPrev').innerHTML = `<img alt="${esc(T('io.preview'))}" src="${URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))}">`;
      $('#exNote').textContent = ex.fmt === 'svg' ? T('io.noteSvg', { kb: Math.round(svg.length / 1024) }) + (paint ? ' · ' + T(vec() ? 'pt.noteVec' : 'pt.noteMix', { n: paint }) : '') : ex.fmt === 'png' ? T('io.notePng', { s: ex.size }) + (ex.bg === 'transparent' ? ' · ' + T('io.bg.none') : '') : T('io.noteJson');
    };
    box().onclick = e => {
      if (e.target.closest('[data-close]')) return closeModal();
      const b = e.target.closest('.seg button');
      if (b) { const p = b.parentElement.id; if (p === 'exFmt') ex.fmt = b.dataset.v; if (p === 'exSize') ex.size = +b.dataset.v; if (p === 'exBg') ex.bg = b.dataset.v; sync(); }
    };
    if ($('#exVec')) $('#exVec').onchange = e => { ex.vec = e.target.checked; sync(); };
    $('#exSizeIn').onchange = e => { ex.size = U.clamp(Math.round(+e.target.value || 512), 16, 4096); sync(); };
    $('#exColor').onclick = e => { const start = ex.color; CS.open({ color: start, anchor: e.currentTarget, title: T('io.bg.color'), alpha: false, onInput: c => { ex.color = c; sync(); }, onApply: c => { ex.color = c; sync(); }, onCancel: () => { ex.color = start; sync(); } }); };
    $('#exName').value = ex.name; $('#exName').oninput = e => { ex.name = e.target.value.replace(/[^\p{L}\p{N} ._-]/gu, '').trim() || 'my-emoji'; U.store.set('em.export', ex); };
    $('#exCopy').onclick = () => copyText(R.exportSVG({ bg: bgVal(), vectorOnly: vec() }), T('io.copied'));
    // everything the preview page may need, rendered before it opens so share/copy run straight from a tap
    const outputs = async () => {
      if (ex.fmt === 'json') return { json: JSON.stringify(await projectFile(ex.name)) };
      if (paint) await PAINT.prepare(); const svg = R.exportSVG({ bg: bgVal(), vectorOnly: vec() });
      const px = ex.fmt === 'png' ? ex.size : 1024;
      return { svg, png: await svgToPng(R.exportSVG({ bg: bgVal(), size: px }), px) };
    };
    $('#exPrevBtn').onclick = async () => { const b = $('#exPrevBtn'); b.disabled = true; try { savePreview(Object.assign({ fmt: ex.fmt, name: ex.name, back: exportDialog }, await outputs())); } catch (err) { U.toast(err.message || T('io.exportFail')); b.disabled = false; } };
    $('#exGo').onclick = async () => {
      const b = $('#exGo'); b.disabled = true;
      try {
        const r = await outputs();
        const res = ex.fmt === 'svg' ? await saveFile(ex.name + '.svg', r.svg, 'image/svg+xml')
          : ex.fmt === 'png' ? await saveFile(ex.name + '.png', r.png, 'image/png')
          : await saveFile(ex.name + '.json', r.json, 'application/json');
        if (res === 'preview') return savePreview(Object.assign({ fmt: ex.fmt, name: ex.name, back: exportDialog }, r));
      } catch (err) { U.toast(err.message || T('io.exportFail')); }
      if (b.isConnected) b.disabled = false;
    };
    sync();
  }

  /* ---- project data ---- */
  function projectData(name) {
    if (PAINT.live().length) PAINT.persist(); // the save names its pictures, so they have to be on disk too
    const assets = {};
    DOC.walk(it => { if (it.kind === 'asset' && it.ref.startsWith('up-')) assets[it.ref] = AS.get(it.ref); });
    return { app: 'svg-emoji-maker', version: 3, name: name || current.name || 'emoji', size: [DOC.W, DOC.H], items: DOC.items, assets, saved: new Date().toISOString() };
  }
  // a file carries its paint layers inside; saves in this browser only name them
  async function projectFile(name) { const d = projectData(name); if (PAINT.live().length) d.paint = await PAINT.pack(); return d; }
  function validItem(it) {
    return it && typeof it === 'object' && typeof it.id === 'string' && ['asset', 'shape', 'group', 'paint'].includes(it.kind) && (it.kind !== 'paint' || PAINT.validItem(it)) && (!it.er || PAINT.validEr(it.er)) && [it.x, it.y, it.w, it.h].every(Number.isFinite)
      && (it.kind !== 'group' || (Array.isArray(it.children) && it.children.every(validItem) && Number.isFinite(it.bw) && Number.isFinite(it.bh)))
      && (it.kind !== 'shape' || ((typeof it.s === 'string' || (it.geo && typeof it.geo.tpl === 'string' && Array.isArray(it.geo.shapes))) && typeof it.vb === 'string'));
  }
  const cleanMarkup = (vb, s) => INSPECT.clean(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${esc(vb)}">${s}</svg>`).inner;
  function loadData(data, keepHistory) {
    if (!data || data.app !== 'svg-emoji-maker' || !Array.isArray(data.items)) throw new Error(T('io.notProject'));
    if (!data.items.every(validItem)) throw new Error(T('io.corrupt'));
    if (!PAINT.validPack(data.paint)) throw new Error(T('io.corrupt')); PAINT.adopt(data.items, data.paint);
    Object.entries(data.assets || {}).forEach(([id, a]) => { if (a && typeof a.s === 'string') { const c = INSPECT.clean(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${esc(a.vb)}">${a.s}</svg>`); AS.ensure(id, { vb: c.vb, s: c.inner }); } });
    DOC.walk(it => {
      if (it.kind === 'shape') { if (it.geo) it.geo.tpl = cleanMarkup(it.vb, it.geo.tpl); else it.s = cleanMarkup(it.vb, it.s); }
      if (it.src && it.src.item && it.src.item.kind === 'shape' && typeof it.src.item.s === 'string') it.src.item.s = cleanMarkup(it.src.item.vb, it.src.item.s);
      it.colors = it.colors || {}; it.fx = it.fx || 1; it.fy = it.fy || 1; it.op = it.op ?? 1; it.rot = it.rot || 0; it.skx = +it.skx || 0; it.sky = +it.sky || 0; it.px = +it.px || 0; it.py = +it.py || 0;
      if (!(it.warp && Array.isArray(it.warp.d) && it.warp.d.length === (it.warp.c + 1) * (it.warp.r + 1) * 2)) it.warp = null;
      if (!(Array.isArray(it.persp) && it.persp.length === 8)) it.persp = null;
    }, data.items);
    DOC.setItems(data.items, keepHistory);
    if (data.name != null) setProjectName(data.name, true);
  }

  /* ---- autosave + named projects (this browser only) ---- */
  let current = U.store.get('em.currentMeta', { id: null, name: '' });
  function status(kind, key, p) { const el = $('#saveState'); if (!el) return; el.className = 'pill hideM ' + kind; el.dataset.key = key; el.dataset.p = JSON.stringify(p || {}); el.querySelector('.st').textContent = T(key, p); el.dataset.tip = T(kind === 'err' ? 'save.full' : key === 'save.saved' ? (PLATFORM.persistent ? 'save.savedTip' : 'save.memTip') : key, p); if (key === 'save.saved' && !PLATFORM.persistent) { el.querySelector('.st').textContent = T('save.mem'); el.classList.add('mem'); } }
  // small store first; when it is full the database takes over, and the newer of the two is used at start
  function store(d) {
    if (U.store.set('em.autosave', d)) { if (DB.get('autosave', null)) DB.del('autosave'); return true; }
    if (DB.mode !== 'idb') return false; DB.set('autosave', d); return true;
  }
  const writeAuto = () => { const ok = store(projectData(current.name)); ok ? status('', 'save.saved', { t: new Date().toLocaleTimeString(I18N.lang === 'th' ? 'th-TH' : 'en-GB', { hour: '2-digit', minute: '2-digit' }) }) : status('err', 'save.full'); };
  const autosave = U.debounce(writeAuto, 600);
  const projectName = () => current.name || '';
  function setProjectName(n, silent) { current.name = n; U.store.set('em.currentMeta', current); const pn = $('#projName'); if (pn && pn.value !== n) pn.value = n; if (!silent) { status('saving', 'save.saving'); autosave(); } }
  // newest readable save; a damaged one is kept aside and the latest good version is opened instead
  function restore() {
    const a = U.store.get('em.autosave', null), b = DB.get('autosave', null), d = b && (!a || String(b.saved) > String(a.saved)) ? b : a;
    let bad = !a && PLATFORM.kv.get('em.autosave') != null;
    if (d && d.items && d.items.length) { try { loadData(d); return true; } catch (e) { console.warn(e); bad = true; } }
    if (!bad) return false;
    DB.set('autosave-damaged', String(PLATFORM.kv.get('em.autosave') || '').slice(0, 4e6));
    for (const v of SAFE.list()) { try { loadData(v.data); setTimeout(() => U.toast(T('safe.recovered'), 6000), 800); return true; } catch (e) { } }
    return false;
  }
  // named projects live in the database when there is one (far more room); the old copy is left untouched
  const projectsList = () => (DB.mode === 'idb' && DB.get('projects', null)) || U.store.get('em.projects', []);
  const saveProjects = l => DB.mode === 'idb' ? DB.set('projects', l) : U.store.set('em.projects', l);
  const detach = () => { current = { id: null, name: '' }; U.store.set('em.currentMeta', current); };
  function saveAs(name) {
    const list = projectsList(), data = projectData(name);
    let p = current.id && list.find(x => x.id === current.id && x.name === name);
    if (p) Object.assign(p, { data, updated: Date.now() }); else { p = { id: U.uid(), name, data, updated: Date.now() }; list.unshift(p); }
    if (!saveProjects(list)) { U.toast(T('io.storageFull')); return; }
    current = { id: p.id, name }; U.store.set('em.currentMeta', current); setProjectName(name, true);
    U.toast(T('io.projSaved', { n: name }));
  }
  function quickSave() { if (current.id) saveAs(current.name); else projects(); }
  function projects() {
    const list = projectsList();
    const thumb = p => { try { return `<svg viewBox="0 0 ${DOC.W} ${DOC.H}" xmlns="http://www.w3.org/2000/svg">${p.data.items.map(it => R.full(it, 'p' + p.id)).join('')}</svg>`; } catch (e) { return ''; } };
    const loc = I18N.lang === 'th' ? 'th-TH' : 'en-GB';
    open(`${head(T('io.projects'))}
      <div class="mrow"><input class="inp" id="pName" placeholder="${esc(T('io.projName'))}" style="flex:1" value="${esc(current.name || '')}"><button class="btn primary" id="pSave">${icon('save')}<span class="lbl">${esc(T('io.saveProj'))}</span></button></div>
      <div class="note" style="margin-bottom:12px">${esc(T('io.projNote'))}</div>
      ${list.length ? `<div class="projList">${list.map(p => `<div class="proj" data-pid="${p.id}" role="button" tabindex="0"><div class="pt">${thumb(p)}</div><b>${esc(p.name)}</b><div class="note">${new Date(p.updated).toLocaleString(loc, { dateStyle: 'short', timeStyle: 'short' })}</div><button class="btn sq del" data-pdel="${p.id}" aria-label="${esc(T('act.delete'))}" data-tip="${esc(T('act.delete'))}">${icon('trash')}</button></div>`).join('')}</div>` : `<div class="empty">${esc(T('io.noProjects'))}</div>`}
      <div class="mrow" style="margin-top:6px"><button class="btn solid" id="pOpen">${icon('folder')}<span class="lbl">${esc(T('io.openJson'))}</span></button><button class="btn solid" id="pPaste">${icon('paste')}<span class="lbl">${esc(T('io.pasteJson'))}</span></button><button class="btn solid" id="pExport">${icon('export')}<span class="lbl">${esc(T('io.exportJson'))}</span></button><input type="file" id="pFile" accept=".json,application/json" hidden></div>`);
    box().onclick = e => {
      if (e.target.closest('[data-close]')) return closeModal();
      const del = e.target.closest('[data-pdel]');
      if (del) { e.stopPropagation(); if (del.dataset.armed) { saveProjects(projectsList().filter(p => p.id !== del.dataset.pdel)); if (current.id === del.dataset.pdel) current = { id: null, name: current.name }; projects(); } else { del.dataset.armed = 1; del.classList.add('on'); U.toast(T('io.tapAgain')); } return; }
      const pr = e.target.closest('[data-pid]');
      if (pr) { const p = projectsList().find(x => x.id === pr.dataset.pid); try { ED.cancelMode(); loadData(p.data); current = { id: p.id, name: p.name }; setProjectName(p.name, true); closeModal(); ED.fit(); U.toast(T('io.opened', { n: p.name })); } catch (err) { U.toast(err.message); } }
    };
    $('#pSave').onclick = () => { saveAs($('#pName').value.trim() || T('io.defaultName')); projects(); };
    $('#pOpen').onclick = () => $('#pFile').click();
    $('#pPaste').onclick = pasteDialog;
    $('#pExport').onclick = async () => saveFile(($('#pName').value.trim() || 'emoji-project') + '.json', JSON.stringify(await projectFile($('#pName').value.trim())), 'application/json');
    $('#pFile').onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      try { const d = JSON.parse(await f.text()); ED.cancelMode(); loadData(d); current = { id: null, name: d.name || '' }; closeModal(); ED.fit(); U.toast(T('io.openedFile')); } catch (err) { U.toast(err.message || T('io.readFail')); }
    };
  }
  const newDoc = () => STARTER.newDialog();
  // for hosts that block downloads and file pickers: copy the project code out, paste it back in
  function pasteDialog() {
    open(`${head(T('io.pasteJson'))}<p class="note" style="margin-top:0">${esc(T('io.pasteNote'))}</p><textarea class="inp spTa" id="ptTa" spellcheck="false" aria-label="${esc(T('io.pasteJson'))}"></textarea><div class="mrow" style="justify-content:flex-end;margin:12px 0 0"><button class="btn solid" data-close>${esc(T('common.cancel'))}</button><button class="btn primary" id="ptOk">${esc(T('io.pasteOpen'))}</button></div>`);
    box().onclick = e => { if (e.target.closest('[data-close]')) closeModal(); };
    $('#ptOk').onclick = () => { try { const d = JSON.parse($('#ptTa').value); SAFE.backup('replace'); ED.cancelMode(); loadData(d, true); current = { id: null, name: d.name || '' }; closeModal(); ED.fit(0, true); U.toast(T('io.openedFile')); } catch (err) { U.toast(err instanceof SyntaxError ? T('io.readFail') : err.message || T('io.readFail')); } };
  }
  function credits() {
    open(`${head(T('cr.title'))}<div class="credits"><ul style="padding-left:18px;margin:0">
      <li><b>Twemoji</b> — ${esc(T('cr.twemoji'))} <b>CC-BY 4.0</b> · <code>@twemoji/svg</code> v15.0.0<br><a href="https://github.com/jdecked/twemoji" target="_blank" rel="noopener">github.com/jdecked/twemoji</a></li>
      <li><b>Noto Emoji</b> — ${esc(T('cr.noto'))} <b>Apache License 2.0</b> · Unicode 18 (2026)<br><a href="https://github.com/googlefonts/noto-emoji" target="_blank" rel="noopener">github.com/googlefonts/noto-emoji</a></li>
      <li><b>Emojibase</b> — ${esc(T('cr.emojibase'))} (MIT) · <code>emojibase-data</code> v18<br><a href="https://emojibase.dev" target="_blank" rel="noopener">emojibase.dev</a></li>
      <li><b>${esc(T('cr.icons'))}</b> — ${esc(T(ICON_SOURCE.key))} · ${esc(ICON_SOURCE.license)}${ICON_SOURCE.links.map((u, i) => `<br><a href="${u}" target="_blank" rel="noopener">${i ? 'Icons from SVG Repo' : 'Solar Icons · 480 Design'}</a>`).join('')}</li>
      <li><b>svgpath</b> (MIT) — ${esc(T('cr.svgpath'))} · v2.6.0</li>
      <li><b>Paper.js</b> (MIT) — ${esc(T('cr.paper'))} · v0.12.18 · <a href="http://paperjs.org" target="_blank" rel="noopener">paperjs.org</a></li>
      ${document.getElementById('music-data') ? `<li><b>Different Heaven &amp; EH!DE — My Heart</b> — ${esc(T('cr.music'))}</li>` : ''}
      <li><b>${esc(T('cr.partsT'))}</b> — ${esc(T('cr.parts'))}</li>
    </ul><p class="note">${esc(T('cr.note'))}</p><p class="note">SVG Emoji Maker ${APP_VERSION} · ${esc(T('cr.count', { n: AS.count() }))}</p></div>`);
    box().onclick = e => { if (e.target.closest('[data-close]')) closeModal(); };
  }
  let setTab = 'look';
  function settings() {
    const o = ED.opts;
    const tg = (k, l, d) => `<label class="toggle"><span>${esc(T(l))}${d ? `<br><span class="note">${esc(T(d))}</span>` : ''}</span><input type="checkbox" data-sopt="${k}" ${o[k] ? 'checked' : ''}></label>`;
    const seg = (id, attr, list, cur) => `<div class="seg" id="${id}">${list.map(([k, n, x]) => `<button data-${attr}="${k}" class="${String(cur) === String(k) ? 'on' : ''}" ${x || ''}>${esc(n)}</button>`).join('')}</div>`;
    const row = (l, ctl, d) => `<div class="srow"><span>${esc(T(l))}${d ? `<span class="note">${esc(T(d))}</span>` : ''}</span>${ctl}</div>`;
    const music = !!document.getElementById('music-data');
    const px = l => l.map(g => [g, g + ' px']);
    const PANES = {
      look: ['palette', `${THEME.pickerHTML()}<div class="srows">${row('set.lang', seg('sLang', 'l', [['en', 'English', 'lang="en"'], ['th', 'ไทย', 'lang="th"']], I18N.lang))}${tg('reduce', 'set.reduce', 'set.reduceD')}</div>`],
      canvas: ['grid', `<div class="srows">${row('set.bg', seg('sBg', 'b', [['checker', T('set.bg.checker')], ['white', T('set.bg.white')], ['dark', T('set.bg.dark')]], o.bg))}${tg('grid', 'set.grid')}${row('set.gridSize', seg('sGrid', 'g', px([8, 16, 32]), o.gridSize))}${tg('snap', 'set.snap', 'set.snapD')}${tg('guides', 'set.guides', 'set.guidesD')}${tg('snapCenter', 'set.snapCenter', 'set.snapCenterD')}${row('set.nudge', seg('sNudge', 'n', px([1, 2, 4, 8]), o.nudge))}</div>`],
      cursor: ['cursor', `<div class="srows">${row('set.cursor', seg('sCur', 'cm', [['custom', T('set.cursor.custom')], ['system', T('set.cursor.system')]], CURSOR.prefs.mode))}${row('set.cursorSize', seg('sCurSz', 'cz', [['s', 'S'], ['m', 'M'], ['l', 'L']], CURSOR.prefs.size))}<label class="toggle"><span>${esc(T('set.touchCur'))}<br><span class="note">${esc(T('set.touchCurD'))}</span></span><input type="checkbox" data-curtouch ${CURSOR.prefs.touch ? 'checked' : ''}></label></div>`]
    };
    if (music) PANES.sound = ['music', `<div class="srows"><label class="toggle"><span>${esc(T('set.music'))}<br><span class="note">${esc(T('set.musicD'))}</span></span><input type="checkbox" data-music ${MUSIC.prefs.on && (MUSIC.playing || MUSIC.blocked) ? 'checked' : ''}></label><div>${SL.html({ variant: 'percent', label: T('set.musicVol'), attrs: 'data-musicvol', value: MUSIC.prefs.vol, def: 35, compact: true })}</div></div>`];
    if (!PANES[setTab]) setTab = 'look';
    open(`${head(T('set.title'))}<div class="setGrid"><div class="setNav" role="tablist" id="setNav">${Object.entries(PANES).map(([k, [i]]) => `<button role="tab" aria-selected="${k === setTab}" class="${k === setTab ? 'on' : ''}" data-pane="${k}">${icon(i)}<span>${esc(T('set.p.' + k))}</span></button>`).join('')}</div><div class="setPanes">${Object.entries(PANES).map(([k, [, h]]) => `<div role="tabpanel" data-paneof="${k}" ${k === setTab ? '' : 'hidden'}>${h}</div>`).join('')}</div></div>`);
    box().classList.add('wide');
    SL.refresh(box());
    const b = box();
    b.onclick = e => {
      if (e.target.closest('[data-close]')) return closeModal();
      const pn = e.target.closest('[data-pane]');
      if (pn) { setTab = pn.dataset.pane; b.querySelectorAll('[data-pane]').forEach(x => { x.classList.toggle('on', x === pn); x.setAttribute('aria-selected', x === pn); }); b.querySelectorAll('[data-paneof]').forEach(x => { x.hidden = x.dataset.paneof !== setTab; }); return; }
      const l = e.target.closest('[data-l]'); if (l) { I18N.setLang(l.dataset.l); settings(); return; }
      const cm = e.target.closest('[data-cm]'), cz = e.target.closest('[data-cz]');
      if (cm || cz) { if (cm) CURSOR.setPref('mode', cm.dataset.cm); else CURSOR.setPref('size', cz.dataset.cz); e.target.closest('.seg').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === (cm || cz))); return; }
      const g = e.target.closest('[data-g]'), n = e.target.closest('[data-n]'), bg = e.target.closest('[data-b]');
      if (g) ED.setOpt('gridSize', +g.dataset.g); if (n) ED.setOpt('nudge', +n.dataset.n); if (bg) ED.setOpt('bg', bg.dataset.b);
      if (g || n || bg) e.target.closest('.seg').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === (g || n || bg)));
    };
    b.onchange = e => { if (e.target.dataset.sopt) ED.setOpt(e.target.dataset.sopt, e.target.checked); if ('curtouch' in e.target.dataset) CURSOR.setPref('touch', e.target.checked); if ('music' in e.target.dataset) MUSIC.setOn(e.target.checked); };
    b.oninput = e => { if ('musicvol' in e.target.dataset) MUSIC.setVol(parseFloat(e.target.value) || 0); };
  }
  function init() {
    document.addEventListener('keydown', trap);
    modal().addEventListener('pointerdown', e => { if (e.target === modal()) closeModal(); });
    DOC.on(w => { if (w === 'commit') { status('saving', 'save.saving'); autosave(); } });
    const flush = () => { if (DOC.items.length || U.store.get('em.autosave', null)) store(projectData(current.name)); };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
    I18N.on(() => { const el = $('#saveState'); if (el && el.dataset.key) el.querySelector('.st').textContent = T(el.dataset.key, JSON.parse(el.dataset.p || '{}')); });
    status('', 'save.ready');
    dlCap();
  }
  return { init, savePreview, exportDialog, projects, credits, newDoc, closeModal, openModal, quickSave, restore, detach, saveFile, settings, projectName, setProjectName, loadData, projectData, projectFile, projectList: projectsList };
})();

/* ===== Boot ===== */
window.APP_READY = (async function boot() {
  try { await DB.ready; } catch (e) { }
  DEDUP.loadState(); AS.attachDB();
  if (typeof PAL !== 'undefined') PAL.init();
  const curReady = CURSOR.init();
  await BRUSH.init(); RIPPLE.init(); MUSIC.init();
  SL.init(); R.init(); ED.init(); PAINT.init(); STARTER.init(); UI.init(); STUDIO.init(); IO.init(); SAFE.init();
  if (!IO.restore()) DOC.commit();
  ED.fit(); UI.refreshAll();
  await Promise.race([curReady, new Promise(r => setTimeout(r, 2000))]);
  return true;
})();
