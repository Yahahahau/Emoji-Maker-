/* ===== UI layer: popovers, tooltips, library, inspector, layer tree, inspection dialog, toolbars ===== */
const UI = (() => {
  const { $, $$, esc } = U;
  const mq = q => matchMedia(q).matches;
  const isMobile = () => mq('(max-width:720px)');
  const isNarrowTablet = () => !isMobile() && mq('(max-width:1023px)');
  const app = () => $('#app');

  /* ================= Popover menus ================= */
  const pop = () => $('#pop');
  let popOpen = false, popAnchor = null;
  function renderMenu(items) {
    return items.map((m, i) => {
      if (!m) return '';
      if (m === 'sep') return '<hr>';
      if (m.head) return `<div class="ph">${esc(m.head)}</div>`;
      if (m.grid) return `<div class="pgrid">${m.grid.map((g, j) => `<button class="mi" data-mi="${i}.${j}" aria-label="${esc(g.label)}" data-tip="${esc(g.label)}">${icon(g.icon)}</button>`).join('')}</div>`;
      return `<button class="mi ${m.on ? 'on' : ''} ${m.danger ? 'danger' : ''}" data-mi="${i}" role="menuitem" ${m.disabled ? 'disabled aria-disabled="true"' : ''}>${m.icon ? icon(m.icon) : '<span style="width:18px"></span>'}<span>${esc(m.label)}</span>${m.k ? `<span class="k">${esc(KEYS.text(m.k))}</span>` : ''}</button>`;
    }).join('');
  }
  function menu(anchor, items) {
    items = items.filter(Boolean);
    const el = pop(); hideTip();
    el.innerHTML = renderMenu(items);
    el.onclick = e => {
      const b = e.target.closest('[data-mi]'); if (!b) return;
      const [i, j] = b.dataset.mi.split('.').map(Number);
      const m = j == null ? items[i] : items[i].grid[j];
      closeFloating(); m.run && m.run();
    };
    el.style.left = '0px'; el.style.top = '0px';
    const w = el.offsetWidth, h = el.offsetHeight, vw = innerWidth, vh = innerHeight, M = 8;
    let x, y, ox = '50%', oy = '0';
    if (anchor.x != null) { x = anchor.x; y = anchor.y; ox = '0'; if (x + w > vw - M) { x = anchor.x - w; ox = '100%'; } if (y + h > vh - M) { y = anchor.y - h; oy = '100%'; } }
    else { x = (anchor.left + anchor.right) / 2 - w / 2; y = anchor.bottom + 6; if (y + h > vh - M) { y = anchor.top - h - 6; oy = '100%'; } }
    x = U.clamp(x, M, Math.max(M, vw - w - M)); y = U.clamp(y, M, Math.max(M, vh - h - M));
    el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.setProperty('--ox', ox); el.style.setProperty('--oy', oy);
    requestAnimationFrame(() => el.classList.add('show'));
    popOpen = true; popAnchor = anchor;
    const first = el.querySelector('.mi:not([disabled])'); if (first && !mq('(pointer:coarse)')) first.focus({ preventScroll: true });
  }
  function closeFloating() { if (popOpen) { pop().classList.remove('show'); popOpen = false; } $('#penPop').classList.remove('show'); hideTip(); }
  document.addEventListener('pointerdown', e => { if (popOpen && !e.target.closest('#pop') && !e.target.closest('[data-menu]')) closeFloating(); }, true);
  pop().addEventListener('keydown', e => {
    const list = $$('.mi:not([disabled])', pop()); const i = list.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); (list[i + 1] || list[0]).focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); (list[i - 1] || list[list.length - 1]).focus(); }
    if (e.key === 'Escape') { e.stopPropagation(); closeFloating(); }
  });

  /* ================= Tooltips (hover on mouse, long-press on touch) ================= */
  const tip = () => $('#tip');
  let tipT = 0, suppressClick = false;
  function showTip(el) {
    const t = el.dataset.tip || el.getAttribute('aria-label'); if (!t || (popOpen && !el.closest('#pop'))) return;
    tip().innerHTML = esc(t) + (el.dataset.k ? `<kbd>${esc(KEYS.text(el.dataset.k))}</kbd>` : '');
    const r = el.getBoundingClientRect(), tw = tip().offsetWidth, th = tip().offsetHeight;
    let y = r.bottom + 8; if (y + th > innerHeight - 8) y = r.top - th - 8;
    tip().style.left = U.clamp(r.left + r.width / 2 - tw / 2, 8, innerWidth - tw - 8) + 'px'; tip().style.top = y + 'px';
    tip().classList.add('show');
  }
  function hideTip() { clearTimeout(tipT); tip().classList.remove('show'); }
  document.addEventListener('pointerover', e => { if (e.pointerType !== 'mouse') return; const el = e.target.closest('[data-tip]'); if (!el) return; clearTimeout(tipT); tipT = setTimeout(() => showTip(el), 380); });
  document.addEventListener('pointerout', e => { if (e.target.closest('[data-tip]')) hideTip(); });
  document.addEventListener('pointerdown', e => {
    hideTip();
    if (e.pointerType === 'touch') { const el = e.target.closest('button[data-tip]'); if (el && !el.closest('#libBody')) { tipT = setTimeout(() => { showTip(el); suppressClick = true; setTimeout(hideTip, 1400); }, 480); } }
  });
  document.addEventListener('pointerup', () => clearTimeout(tipT));
  document.addEventListener('pointercancel', () => clearTimeout(tipT));
  document.addEventListener('click', e => { if (suppressClick) { suppressClick = false; e.stopPropagation(); e.preventDefault(); } }, true);

  /* ================= Layout: sidebars & sheets ================= */
  const lay = Object.assign({ lib: true, insp: true }, U.store.get('em.layout', {}));
  function applyLayout() {
    const a = app();
    if (isMobile()) { a.classList.remove('lib-closed', 'insp-closed'); return; }
    if (isNarrowTablet() && lay.lib && lay.insp) lay.insp = false;
    a.classList.toggle('lib-closed', !lay.lib); a.classList.toggle('insp-closed', !lay.insp);
    $('#bToggleLib').classList.toggle('on', lay.lib); $('#bToggleInsp').classList.toggle('on', lay.insp);
    U.store.set('em.layout', lay);
  }
  function setSide(which, open) {
    if (isMobile()) { open ? openSheet(which) : closeSheets(); return; }
    lay[which] = open; if (open && isNarrowTablet()) lay[which === 'lib' ? 'insp' : 'lib'] = false;
    applyLayout();
  }
  let sheet = null, lifted = false;
  function openSheet(which, tab) {
    if (tab) inspTab = tab;
    const same = sheet === which; sheet = which; closeFloating();
    if (which === 'insp') renderInspector(true);
    if (!same) SHEET.open(which === 'lib' ? $('#library') : $('#inspector'));
    syncNav();
  }
  function closeSheets(v) {
    const was = sheet; sheet = null; SHEET.close(typeof v === 'number' ? v : 0); syncNav();
    if (was && lifted) { if (!ED.userZoomed) ED.fit(0, true); else ED.cover = 0; } lifted = false;
  }
  // phones / short frames (e.g. Sekai): the artboard glides above an open sheet instead of hiding under it
  function liftArtboard(p, visible) {
    if (!isMobile() || ED.userZoomed) return;
    const w = $('#canvasWrap').getBoundingClientRect(), cover = Math.max(0, w.bottom - (innerHeight - visible));
    if (cover > 0 && w.height - cover > 120) { ED.fit(cover, true); lifted = true; }
  }
  // the panels while a brush is in the hand: brushes on the left, a Brush tab on the right
  let tabBefore = 'props';
  function brushMode(on) {
    const a = app(); if (a.classList.contains('brushing') === on) return; a.classList.toggle('brushing', on); closeFloating(); if (sheet) closeSheets();
    if (on) { tabBefore = inspTab === 'brush' ? 'props' : inspTab; inspTab = 'brush'; } else if (inspTab === 'brush') inspTab = tabBefore;
    inspKey = ''; renderInspector(true); syncNav(); if (!ED.userZoomed) requestAnimationFrame(() => { if (!ED.busy) ED.fit(0, true); });
  }
  const showLib = () => setSide('lib', true);
  function showInspector(tab) { if (tab) inspTab = tab; if (isMobile()) openSheet('insp'); else { setSide('insp', true); renderInspector(true); } }
  function syncNav() {
    $('#nLib').classList.toggle('on', sheet === 'lib');
    const br = PAINT.isTool(ED.tool), name = (id, k) => { const l = $(id + ' .lbl'); if (l.dataset.t !== k) { l.dataset.t = k; l.textContent = T(k); } }; name('#nLib', br ? 'nav.brushes' : 'nav.lib'); name('#nInsp', br ? 'nav.studio' : 'nav.insp'); const h = $('#library h2'), hk = br ? 'br.title' : 'lib.title'; if (h.dataset.t !== hk) { h.dataset.t = hk; h.textContent = T(hk); }
    $('#nInsp').classList.toggle('on', sheet === 'insp' && (inspTab === 'props' || inspTab === 'brush'));
    $('#nLayers').classList.toggle('on', sheet === 'insp' && inspTab === 'layers');
    $('#nDraw').classList.toggle('on', br || ED.tool === 'pen' || ED.tool === 'shape');
  }
  function initLayout() {
    $('#bToggleLib').onclick = () => setSide('lib', !lay.lib);
    $('#bToggleInsp').onclick = () => setSide('insp', !lay.insp);
    $('#libCollapse').onclick = () => setSide('lib', false);
    $('#inspCollapse').onclick = () => setSide('insp', false);
    $('#openLib').onclick = () => setSide('lib', true);
    $('#openInsp').onclick = () => setSide('insp', true);
    $('#sheetBg').onclick = closeSheets;
    $$('[data-close-sheet]').forEach(b => b.onclick = closeSheets);
    $('#nLib').onclick = () => sheet === 'lib' ? closeSheets() : openSheet('lib');
    $('#nInsp').onclick = () => { const t = PAINT.isTool(ED.tool) ? 'brush' : 'props'; return sheet === 'insp' && inspTab === t ? closeSheets() : openSheet('insp', t); };
    $('#nLayers').onclick = () => (sheet === 'insp' && inspTab === 'layers') ? closeSheets() : openSheet('insp', 'layers');
    $('#nDraw').onclick = () => { closeSheets(); if (PAINT.isTool(ED.tool)) ED.setTool('select'); else if (ED.tool === 'pen' || ED.tool === 'shape') toggleDrawTool(ED.tool); else STUDIO.enter(); };
    $('#nFit').onclick = () => ED.fit(SHEET.current ? ED.cover : 0, true);
    SHEET.init({ close: closeSheets, rest: liftArtboard });
    let wasMobile = isMobile();
    addEventListener('resize', U.debounce(() => { const m = isMobile(); if (m !== wasMobile) { sheet = null; lifted = false; SHEET.reset(); syncNav(); ED.cover = 0; wasMobile = m; } applyLayout(); inspKey = ''; refreshAll(); }, 80));
    applyLayout();
  }

  /* ================= Library ================= */
  const lib = { tab: U.store.get('em.libtab', 'cats'), cat: U.store.get('em.cat', 'components'), kind: '', src: 'all', q: '', coll: null };
  const KIND = ['base', 'eyes', 'brows', 'mouth', 'cheeks', 'tears', 'wear', 'hair', 'hands', 'extra'];
  let io;
  function renderLibChrome() {
    $('#libTabs').innerHTML = [['cats', 'library', 'lib.tab.cats', 'lib.tab.catsFull'], ['fav', 'star', 'lib.tab.fav', 'lib.tab.favFull'], ['recent', 'clock', 'lib.tab.recent', 'lib.tab.recentFull'], ['coll', 'collection', 'lib.tab.coll', 'lib.tab.collFull']]
      .map(([k, i, n, full]) => `<button role="tab" aria-selected="${lib.tab === k && !lib.q}" class="${lib.tab === k && !lib.q ? 'on' : ''}" data-ltab="${k}" aria-label="${esc(T(full))}" data-tip="${esc(T(full))}">${icon(i)}<span>${esc(T(n))}</span></button>`).join('');
    $('#catNav').innerHTML = lib.tab === 'cats' && !lib.q ? `<div class="chips" role="tablist">${[...AS.cats, { id: 'mine', th: T('cat.mine'), en: T('cat.mine') }].map(c => `<button class="chip ${c.id === lib.cat ? 'on' : ''}" data-cat="${c.id}">${esc(AS.catName(c))}</button>`).join('')}</div>` : '';
  }
  function tile(m) {
    const fav = AS.isFav(m.id), label = AS.label(m);
    return `<div class="tile ${m.cats.includes('components') ? 'part' : ''}" data-id="${esc(m.id)}" role="button" tabindex="0" aria-label="${esc(label)}" data-tip="${esc(label)}">
      <button class="fav ${fav ? 'on' : ''}" data-fav="${esc(m.id)}" aria-label="${esc(T(fav ? 'lib.unfav' : 'lib.fav'))}">${icon('star')}</button></div>`;
  }
  const grid = list => `<div class="grid">${list.map(tile).join('')}</div>`;
  function renderLib() {
    renderLibChrome();
    const body = $('#libBody'); let html = '';
    const SRC = { all: T('lib.src.all'), twemoji: 'Twemoji', noto: 'Noto' };
    const info = (t, n) => `<div class="libInfo"><b>${t}</b><span>${esc(T('lib.count', { n }))}</span>${lib.tab === 'cats' || lib.q ? `<button class="srcBtn ${lib.src === 'all' ? '' : 'on'}" data-srcmenu data-menu aria-haspopup="menu" aria-label="${esc(T('lib.source') + ': ' + SRC[lib.src])}">${icon('filter')}${esc(SRC[lib.src])}</button>` : ''}</div>`;
    const empty = t => `<div class="empty">${t}</div>`;
    if (lib.q) {
      let list = AS.query({ q: lib.q, src: lib.src }); const n = list.length; list = list.slice(0, 300);
      html = info(esc(T('lib.results', { q: lib.q })), n) + (n ? grid(list) : empty(esc(T('lib.noResults'))));
    } else if (lib.tab === 'fav') {
      const list = AS.query({ cat: 'fav' }); html = info(esc(T('lib.tab.favFull')), list.length) + (list.length ? grid(list) : empty(esc(T('lib.emptyFav'))));
    } else if (lib.tab === 'recent') {
      const list = AS.recent(); html = info(esc(T('lib.tab.recentFull')), list.length) + (list.length ? grid(list) : empty(esc(T('lib.emptyRecent'))));
    } else if (lib.tab === 'coll') {
      const all = AS.collections();
      if (lib.coll) {
        const c = all.find(x => x.id === lib.coll);
        if (!c) { lib.coll = null; return renderLib(); }
        html = `<div class="row" style="margin-bottom:8px"><button class="btn sq" data-collback aria-label="${esc(T('common.back'))}" data-tip="${esc(T('common.back'))}">${icon('back2')}</button><b style="flex:1;font-size:var(--fs2)">${esc(c.name)}</b>${c.user ? `<button class="btn sq danger" data-colldel aria-label="${esc(T('lib.deleteColl'))}" data-tip="${esc(T('lib.deleteColl'))}">${icon('trash')}</button>` : ''}</div>`
          + (c.items.length ? grid(c.items) : empty(esc(T('lib.emptyColl'))));
      } else {
        html = `<div class="row" style="margin-bottom:10px"><button class="btn solid" data-collnew>${icon('plus')}<span class="lbl">${esc(T('lib.newColl'))}</span></button></div><div class="collList">` + all.map(c => `<button class="coll" data-coll="${c.id}"><span class="cv">${c.items.slice(0, 4).map(m => R.assetPreview(m.id).replace('class="pv"', '')).join('')}</span><span style="min-width:0"><b>${esc(c.name)}</b><small>${esc(T('lib.count', { n: c.items.length }))} · ${esc(c.desc)}</small></span></button>`).join('') + '</div>';
      }
    } else if (lib.cat === 'components') {
      const list = AS.query({ cat: 'components', src: lib.src });
      const have = KIND.filter(k => list.some(m => m.kind === k)); if (!have.includes(lib.kind)) lib.kind = '';
      html = info(esc(AS.catName(AS.cats.find(c => c.id === 'components'))), lib.kind ? list.filter(m => m.kind === lib.kind).length : list.length)
        + `<div class="kindRow" role="tablist">${['', ...have].map(k => `<button class="kchip ${lib.kind === k ? 'on' : ''}" role="tab" aria-selected="${lib.kind === k}" data-kind="${k}">${esc(T('lib.kind.' + (k || 'all')))}</button>`).join('')}</div>`;
      for (const k of lib.kind ? [lib.kind] : have) { const g = list.filter(m => m.kind === k); if (g.length) html += `<div class="secTitle">${esc(T('lib.kind.' + k))} · ${g.length}</div>` + grid(g); }
    } else {
      const list = AS.query({ cat: lib.cat, src: lib.src }), c = AS.cats.find(x => x.id === lib.cat);
      html = info(esc(c ? AS.catName(c) : T('cat.mine')), list.length) + (list.length ? grid(list) : empty(esc(T(lib.cat === 'mine' ? 'lib.emptyMine' : 'lib.emptyCat'))));
    }
    body.innerHTML = html; body.scrollTop = 0;
    if (!lib.q) { body.classList.remove('enter'); void body.offsetWidth; body.classList.add('enter'); }
    if (io) io.disconnect();
    io = new IntersectionObserver(ents => ents.forEach(en => { if (!en.isIntersecting) return; const t = en.target; io.unobserve(t); t.insertAdjacentHTML('beforeend', R.assetPreview(t.dataset.id)); }), { root: body, rootMargin: '240px' });
    $$('.tile', body).forEach(t => io.observe(t));
  }
  function addFromLib(id, at) {
    // face parts and things worn on a head know where they go
    const r = FACE.place(id, { at });
    if (r) {
      AS.pushRecent(id); if (lib.tab === 'recent') renderLib();
      if (r.old) U.toast(T('lib.replaced', { n: T('unit.' + FACE.kindOf(r.it)) }), 3200, { label: T('lib.keepBoth'), run: () => { DOC.undo(); FACE.place(id, { both: true }); } });
      return;
    }
    const c = at || ED.viewCenter(), j = at ? [0, 0] : [(Math.random() - .5) * 48, (Math.random() - .5) * 48];
    if (DOC.addAsset(id, c[0] + j[0], c[1] + j[1])) { AS.pushRecent(id); if (lib.tab === 'recent') renderLib(); }
  }
  function tileMenu(x, y, id) {
    const m = AS.meta(id); if (!m) return;
    menu({ x, y }, [{ icon: 'plus', label: T('lib.place'), run: () => addFromLib(id) },
    { icon: 'search', label: T('ins.open'), run: () => inspectAsset(id) },
    { icon: 'star', label: T(AS.isFav(id) ? 'lib.unfav' : 'lib.fav'), run: () => { AS.toggleFav(id); renderLib(); } },
    { icon: 'bookmarkPlus', label: T('lib.addToColl'), run: () => collectionPicker(id) },
    lib.tab === 'coll' && lib.coll && lib.coll.startsWith('u-') ? { icon: 'x', label: T('lib.removeFromColl'), run: () => { AS.removeFromColl(lib.coll, id); renderLib(); } } : null,
    m.src === 'mine' ? 'sep' : null, m.src === 'mine' ? { icon: 'trash', label: T('lib.deleteUpload'), danger: true, run: () => { AS.removeUpload(id); renderLib(); } } : null]);
  }
  function collectionPicker(id) {
    const cols = AS.userCollections();
    IO.openModal(`<h3>${esc(T('lib.addToCollTitle'))}<button class="btn sq" data-close aria-label="${esc(T('common.close'))}">${icon('x')}</button></h3>
      ${cols.length ? `<div class="collList" style="margin-bottom:14px">${cols.map(c => `<button class="coll" data-pick="${c.id}"><span style="min-width:0"><b>${esc(c.name)}</b><small>${esc(T('lib.count', { n: c.ids.length }))}</small></span></button>`).join('')}</div>` : `<p class="note">${esc(T('lib.noUserColl'))}</p>`}
      <div class="mrow"><input class="inp" id="newColl" placeholder="${esc(T('lib.newCollName'))}" style="flex:1" maxlength="40"><button class="btn primary" id="mkColl">${icon('plus')}<span class="lbl">${esc(T('lib.createAndAdd'))}</span></button></div>`, box => {
      box.onclick = e => {
        if (e.target.closest('[data-close]')) return IO.closeModal();
        const p = e.target.closest('[data-pick]'); if (p) { U.toast(T(AS.addToColl(p.dataset.pick, id) ? 'lib.added' : 'lib.already')); IO.closeModal(); if (lib.tab === 'coll') renderLib(); }
      };
      $('#mkColl').onclick = () => { const n = $('#newColl').value.trim() || T('lib.myColl'); const c = AS.createColl(n); AS.addToColl(c.id, id); IO.closeModal(); U.toast(T('lib.created', { n })); if (lib.tab === 'coll') renderLib(); };
    });
  }
  function initLib() {
    const body = $('#libBody');
    $('#libTabs').onclick = e => { const b = e.target.closest('[data-ltab]'); if (!b) return; lib.tab = b.dataset.ltab; lib.q = ''; $('#q').value = ''; lib.coll = null; U.store.set('em.libtab', lib.tab); renderLib(); };
    $('#catNav').onclick = e => {
      const c = e.target.closest('[data-cat]'), s = e.target.closest('[data-src]');
      if (c) { lib.cat = c.dataset.cat; U.store.set('em.cat', lib.cat); renderLib(); const on = $('#catNav .chip.on'); on && on.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); }
      if (s) { lib.src = s.dataset.src; renderLib(); }
    };
    $('#q').addEventListener('input', U.debounce(e => { lib.q = e.target.value.trim(); renderLib(); }, 150));
    body.addEventListener('click', e => {
      const f = e.target.closest('[data-fav]');
      if (f) { e.stopPropagation(); const on = AS.toggleFav(f.dataset.fav); f.classList.toggle('on', on); f.setAttribute('aria-label', T(on ? 'lib.unfav' : 'lib.fav')); U.toast(T(on ? 'lib.favAdded' : 'lib.favRemoved')); if (lib.tab === 'fav') renderLib(); return; }
      const kc = e.target.closest('[data-kind]'); if (kc) { const x = kc.parentNode.scrollLeft; lib.kind = kc.dataset.kind; renderLib(); const row = $('.kindRow', body); if (row) row.scrollLeft = x; return; }
      const sm = e.target.closest('[data-srcmenu]'); if (sm) { menu(sm.getBoundingClientRect(), [['all', T('lib.src.all')], ['noto', 'Noto'], ['twemoji', 'Twemoji']].map(([k, n]) => ({ icon: lib.src === k ? 'check' : '', label: n, on: lib.src === k, run: () => { lib.src = k; renderLib(); } }))); return; }
      const co = e.target.closest('[data-coll]'); if (co) { lib.coll = co.dataset.coll; renderLib(); return; }
      if (e.target.closest('[data-collback]')) { lib.coll = null; renderLib(); return; }
      if (e.target.closest('[data-collnew]')) { IO.openModal(`<h3>${esc(T('lib.newColl'))}<button class="btn sq" data-close aria-label="${esc(T('common.close'))}">${icon('x')}</button></h3><div class="mrow"><input class="inp" id="cn" placeholder="${esc(T('lib.newCollName'))}" style="flex:1" maxlength="40"><button class="btn primary" id="cnOk">${esc(T('common.create'))}</button></div>`, box => { box.onclick = ev => { if (ev.target.closest('[data-close]')) IO.closeModal(); }; $('#cnOk').onclick = () => { AS.createColl($('#cn').value.trim() || T('lib.myColl')); IO.closeModal(); renderLib(); }; }); return; }
      const del = e.target.closest('[data-colldel]');
      if (del) { if (del.dataset.armed) { AS.deleteColl(lib.coll); lib.coll = null; renderLib(); } else { del.dataset.armed = 1; del.classList.add('on'); U.toast(T('lib.tapAgainDelete')); } }
    });
    body.addEventListener('contextmenu', e => { const t = e.target.closest('.tile'); if (!t) return; e.preventDefault(); tileMenu(e.clientX, e.clientY, t.dataset.id); });
    body.addEventListener('keydown', e => { const t = e.target.closest('.tile'); if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); addFromLib(t.dataset.id); } });
    let d = null, ghost = null, timer = 0;
    const startGhost = (id, x, y) => { ghost = document.createElement('div'); ghost.className = 'dragGhost'; ghost.innerHTML = R.assetPreview(id); document.body.appendChild(ghost); moveGhost(x, y); CURSOR.lock('grabbing', 'ui'); if (isMobile()) closeSheets(); };
    const moveGhost = (x, y) => { if (ghost) ghost.style.transform = `translate(${x - 38}px,${y - 38}px)`; };
    function drop(x, y) {
      const r = ED.stageRect(); const el = document.elementFromPoint(x, y);
      const inside = x >= r.left && x <= r.right && y >= r.top && y <= r.bottom && el && el.closest('#canvasWrap') && !el.closest('#ctx,#toolDock,#mCtx');
      if (ghost) { ghost.remove(); ghost = null; }
      document.documentElement.classList.remove('cur-lock');
      if (inside) addFromLib(d.id, ED.toDoc(x, y));
    }
    body.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch' || e.button) return;
      const t = e.target.closest('.tile'); if (!t || e.target.closest('[data-fav]')) return;
      e.preventDefault(); t.focus({ preventScroll: true });
      d = { id: t.dataset.id, x: e.clientX, y: e.clientY, drag: false };
      const mv = ev => { if (!d.drag && Math.hypot(ev.clientX - d.x, ev.clientY - d.y) > 6) { d.drag = true; startGhost(d.id, ev.clientX, ev.clientY); hideTip(); } if (d.drag) moveGhost(ev.clientX, ev.clientY); };
      const up = ev => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); if (d.drag) drop(ev.clientX, ev.clientY); else addFromLib(d.id); d = null; };
      addEventListener('pointermove', mv); addEventListener('pointerup', up);
    });
    body.addEventListener('touchstart', e => {
      const t = e.target.closest('.tile'); if (!t || e.target.closest('[data-fav]') || e.touches.length > 1) return;
      const p = e.touches[0]; d = { id: t.dataset.id, x: p.clientX, y: p.clientY, drag: false, moved: false, t };
      clearTimeout(timer); timer = setTimeout(() => { if (d && !d.moved) { d.drag = true; t.style.transform = 'scale(.92)'; navigator.vibrate && navigator.vibrate(10); startGhost(d.id, d.x, d.y); } }, 340);
    }, { passive: true });
    body.addEventListener('touchmove', e => {
      if (!d) return; const p = e.touches[0];
      if (d.drag) { e.preventDefault(); moveGhost(p.clientX, p.clientY); d.lx = p.clientX; d.ly = p.clientY; }
      else if (Math.hypot(p.clientX - d.x, p.clientY - d.y) > 8) { d.moved = true; clearTimeout(timer); }
    }, { passive: false });
    body.addEventListener('touchend', e => {
      clearTimeout(timer); if (!d) return; d.t.style.transform = '';
      if (e.target.closest('[data-fav]')) { d = null; return; }
      if (d.drag) { e.preventDefault(); drop(d.lx ?? d.x, d.ly ?? d.y); }
      else if (!d.moved) { e.preventDefault(); addFromLib(d.id); if (isMobile()) closeSheets(); }
      d = null;
    });
    body.addEventListener('touchcancel', () => { clearTimeout(timer); if (ghost) { ghost.remove(); ghost = null; } document.documentElement.classList.remove('cur-lock'); d = null; });
    $('#bUpload').onclick = () => $('#fUpload').click();
    $('#fUpload').onchange = async e => { const files = [...e.target.files]; e.target.value = ''; for (const f of files) await importFile(f); };
  }
  // every upload is inspected first; the user decides after seeing the report
  async function importFile(f) {
    let text; try { text = await f.text(); } catch (e) { U.toast(T('ins.err.read')); return; }
    let cleaned;
    try { cleaned = INSPECT.clean(text); } catch (err) { IO.openModal(`<h3>${esc(f.name)}<button class="btn sq" data-close aria-label="${esc(T('common.close'))}">${icon('x')}</button></h3><div class="note warn">${esc(err.message)}</div>`, b => b.onclick = ev => { if (ev.target.closest('[data-close]')) IO.closeModal(); }); return; }
    return new Promise(res => inspectDialog({ name: f.name.replace(/\.svg$/i, ''), vb: cleaned.vb, s: cleaned.inner, notes: cleaned.notes, raw: text, upload: true, done: res }));
  }

  /* ================= Inspection dialog ================= */
  function inspectAsset(id) { const a = AS.get(id), m = AS.meta(id); if (!a) return; inspectDialog({ name: AS.label(m), vb: a.vb, s: a.s, ref: id }); }
  function inspectItem(it) {
    if (!it || it.kind === 'group' || it.kind === 'paint') return;
    const src = DOC.source(it); let s = src.s; if (it.style) s = R.applyStyle(s, it.style, it, src.vb);
    inspectDialog({ name: DOC.displayName(it), vb: src.vb, s, item: it });
  }
  function treeRows(nodes, out = []) {
    nodes.forEach(n => {
      const label = n.id ? '#' + n.id : n.cls ? '.' + n.cls.split(/\s+/)[0] : '';
      const fl = n.flags.map(f => `<span class="flag ${f}">${esc(T('ins.flag.' + f))}</span>`).join('');
      const extra = [n.transform && 'transform', n.clip && 'clip', n.mask && 'mask', n.filter && 'filter'].filter(Boolean).map(x => `<span class="flag info">${x}</span>`).join('');
      out.push(`<button class="trow ${n.def ? 'def' : ''}" data-ins="${n.i}" style="padding-left:${8 + n.depth * 14}px"><span class="ttag">${esc(n.tag)}</span><span class="tname">${esc(label)}</span>${n.fill ? `<i class="sw2" style="background:${n.fill}"></i>` : ''}${n.stroke ? `<i class="sw2 ring" style="border-color:${n.stroke}"></i>` : ''}${extra}${fl}</button>`);
      if (out.length < 400) treeRows(n.kids, out);
    });
    return out;
  }
  // extraction check: original vs rebuilt, difference heat map, and each part compared with its own source
  async function checkDialog(g) {
    IO.openModal(`<h3>${esc(T('chk.title'))}<button class="btn sq" data-close aria-label="${esc(T('common.close'))}">${icon('x')}</button></h3><p class="note">${esc(T('chk.running'))}</p>`, b => b.onclick = ev => { if (ev.target.closest('[data-close]')) IO.closeModal(); });
    let r; try { r = await EXT.validate(g); } catch (e) { r = null; }
    if (!r) { IO.closeModal(); U.toast(T('chk.fail')); return; }
    const url = svg => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    const pct = v => (v * 100).toFixed(v < .001 ? 3 : 2) + '%';
    const rows = r.parts.map(p => `<tr class="${p.diff > .05 ? 'bad' : ''}"><td>${esc(p.name)}</td><td>${pct(p.diff)}</td><td>${p.diff > .05 ? '✕' : '✓'}</td></tr>`).join('');
    IO.openModal(`<h3>${esc(T('chk.title'))}<button class="btn sq" data-close aria-label="${esc(T('common.close'))}">${icon('x')}</button></h3>
      <div class="chkImgs"><figure><img src="${url(r.original)}" alt=""><figcaption>${esc(T('chk.original'))}</figcaption></figure><figure><img src="${url(r.rebuilt)}" alt=""><figcaption>${esc(T('chk.rebuilt'))}</figcaption></figure><figure><img src="${r.heat}" alt=""><figcaption>${esc(T('chk.heat'))}</figcaption></figure></div>
      <div class="chkSum ${r.ok ? 'ok' : 'bad'}">${icon(r.ok ? 'check' : 'info')}<span>${esc(T(r.ok ? 'chk.pass' : 'chk.failRes', { w: pct(r.whole), p: pct(r.worst), n: r.parts.length }))}</span></div>
      <div class="chkTbl"><table><thead><tr><th>${esc(T('chk.part'))}</th><th>${esc(T('chk.diff'))}</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="note">${esc(T('chk.note', { s: r.size }))}</p>`, b => b.onclick = ev => { if (ev.target.closest('[data-close]')) IO.closeModal(); });
    inspKey = ''; renderInspector(true);
  }
  function inspectDialog(o) {
    const rep = INSPECT.report(o.vb, o.s, o.notes || []);
    const blobUrl = s => URL.createObjectURL(new Blob([s], { type: 'image/svg+xml' }));
    const standalone = o.raw ? (() => { try { const { svg } = INSPECT.parse(o.raw); return new XMLSerializer().serializeToString(svg); } catch (e) { return null; } })() : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${o.vb}" width="240" height="240">${o.s}</svg>`;
    const st = rep.stats;
    const statList = [['ins.s.viewBox', rep.vb.map(v => U.r2(v)).join(' ')], ['ins.s.elements', st.elements], ['ins.s.paths', st.paths], ['ins.s.shapes', st.shapes], ['ins.s.groups', st.groups], ['ins.s.depth', st.depth], ['ins.s.gradients', st.gradients], ['ins.s.clips', st.clipPaths], ['ins.s.masks', st.masks], ['ins.s.filters', st.filters], ['ins.s.transforms', st.transforms], ['ins.s.styles', st.inlineStyles], ['ins.s.defs', st.defs], ['ins.s.opacity', st.opacity], ['ins.s.hidden', st.hidden]];
    const notes = rep.notes.length ? rep.notes.map(n => `<li class="nt ${n.lvl}">${icon(n.lvl === 'error' ? 'x' : n.lvl === 'warn' ? 'info' : 'check')}<span>${esc(T(n.key, n.p))}</span></li>`).join('') : `<li class="nt ok">${icon('check')}<span>${esc(T('ins.allGood'))}</span></li>`;
    const sw = list => list.slice(0, 16).map(([c, n]) => `<span class="cchip"><i style="background:${c}"></i>${c}<small>×${n}</small></span>`).join('') || `<span class="note">—</span>`;
    const actions = o.upload ? `<button class="btn solid" data-close>${esc(T('common.cancel'))}</button><button class="btn solid" id="insAdd">${icon('library')}<span class="lbl">${esc(T('ins.addLib'))}</span></button><button class="btn primary" id="insPlace">${icon('plus')}<span class="lbl">${esc(T('ins.addPlace'))}</span></button>`
      : o.item ? `<button class="btn solid" data-close>${esc(T('common.close'))}</button><button class="btn primary" id="insExtract">${icon('split')}<span class="lbl">${esc(T('act.extract'))}</span></button>`
        : `<button class="btn solid" data-close>${esc(T('common.close'))}</button><button class="btn primary" id="insPlace">${icon('plus')}<span class="lbl">${esc(T('lib.place'))}</span></button>`;
    IO.openModal(`<h3><span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(T('ins.title'))} · ${esc(o.name)}</span><button class="btn sq" data-close aria-label="${esc(T('common.close'))}">${icon('x')}</button></h3>
      <div class="insStatus ${rep.lvl}">${icon(rep.lvl === 'ok' ? 'check' : 'info')}<span>${esc(T('ins.status.' + rep.lvl))}</span></div>
      ${o.upload ? '<div id="insDup"></div>' : ''}
      <div class="insPrev">
        <figure><div class="pbox">${standalone ? `<img alt="" src="${blobUrl(standalone)}">` : '<span class="note">—</span>'}</div><figcaption>${esc(T('ins.prevStandalone'))}</figcaption></figure>
        <figure><div class="pbox"><svg viewBox="${o.vb}" overflow="visible">${U.prefixIds(o.s, 'insv_')}</svg></div><figcaption>${esc(T('ins.prevEditor'))}</figcaption></figure>
        <figure><div class="pbox" id="insIso"><span class="note">${esc(T('ins.pickElement'))}</span></div><figcaption id="insIsoCap">${esc(T('ins.prevComponent'))}</figcaption></figure>
      </div>
      <ul class="notes">${notes}</ul>
      <div class="insGrid">${statList.map(([k, v]) => `<div><small>${esc(T(k))}</small><b>${esc(String(v))}</b></div>`).join('')}</div>
      <div class="lbl2" style="margin:12px 0 6px">${esc(T('ins.fills'))}</div><div class="cchips">${sw(rep.fills)}</div>
      ${rep.strokes.length ? `<div class="lbl2" style="margin:10px 0 6px">${esc(T('ins.strokes'))}</div><div class="cchips">${sw(rep.strokes)}</div>` : ''}
      <div class="lbl2" style="margin:12px 0 6px">${esc(T('ins.tree'))}</div><div class="tree" id="insTree">${treeRows(rep.tree).join('')}</div>
      <div class="mrow" style="justify-content:flex-end;margin:16px 0 0">${actions}</div>`, box => {
      box.classList.add('wide');
      if (o.upload) DDUI.uploadCheck(o, box.querySelector('#insDup'));
      box.onclick = e => {
        if (e.target.closest('[data-close]')) { IO.closeModal(); o.done && o.done(); return; }
        const ue = e.target.closest('[data-useexisting]'); if (ue) { IO.closeModal(); addFromLib(ue.dataset.useexisting); U.toast(T('dd.usedExisting')); o.done && o.done(); return; }
        const r = e.target.closest('[data-ins]');
        if (r) {
          $$('.trow.on', box).forEach(x => x.classList.remove('on')); r.classList.add('on');
          const iso = INSPECT.isolate(rep, +r.dataset.ins);
          $('#insIso').innerHTML = `<svg viewBox="${o.vb}" overflow="visible">${U.prefixIds(iso, 'iso_')}</svg>`;
          $('#insIsoCap').textContent = T('ins.prevComponent') + ' · <' + r.querySelector('.ttag').textContent + '>';
        }
      };
      const add = place => { const m = AS.addUpload(o.name, o.vb, o.s); lib.tab = 'cats'; lib.cat = 'mine'; lib.q = ''; $('#q').value = ''; renderLib(); IO.closeModal(); U.toast(T('lib.uploaded', { n: 1 })); if (place) addFromLib(m.id); o.done && o.done(); };
      const ia = $('#insAdd'); if (ia) ia.onclick = () => add(false);
      const ip = $('#insPlace'); if (ip) ip.onclick = () => { if (o.upload) add(true); else { addFromLib(o.ref); IO.closeModal(); } };
      const ie = $('#insExtract'); if (ie) ie.onclick = () => { IO.closeModal(); DOC.select([o.item.id]); UNITS.separateSelected(); };
    });
  }

  /* ================= Inspector ================= */
  let inspTab = 'props', inspKey = '';
  const secState = U.store.get('em.secs', { advanced: false, paths: false });
  const fmt = v => Math.round(v * 10) / 10;
  const field = (f, l, unit = '', aria) => `<label class="field"><span>${esc(l)}</span><input type="number" inputmode="decimal" step="any" data-f="${f}" aria-label="${esc(aria || l)}">${unit ? `<em>${unit}</em>` : ''}</label>`;
  const btn = (act, ic, label, extra = '') => `<button class="btn sq ${extra}" data-act="${act}" aria-label="${esc(label)}" data-tip="${esc(label)}">${icon(ic)}</button>`;
  const btnL = (act, ic, label, extra = '') => `<button class="btn ${extra}" data-act="${act}">${icon(ic)}<span class="lbl">${esc(label)}</span></button>`;
  function sec(id, title, ic, body) {
    const closed = secState[id] === false;
    return `<section class="sec ${closed ? 'closed' : ''}" data-sec="${id}"><button class="secHead" aria-expanded="${!closed}" data-sechead="${id}">${icon(ic)}<span>${esc(title)}</span>${icon('chev', 'chev')}</button><div class="secBody" ${closed ? 'inert' : ''}><div class="secInner"><div class="secPad">${body}</div></div></div></section>`;
  }
  const ALIGN = [['l', 'alignL', 'al.left'], ['cx', 'alignCH', 'al.hcenter'], ['r', 'alignR', 'al.right'], ['t', 'alignT', 'al.top'], ['cy', 'alignCV', 'al.vcenter'], ['b', 'alignB', 'al.bottom']];
  const alignBtns = () => `<div class="bRow even">${ALIGN.map(([k, i, n]) => `<button class="btn sq" data-align="${k}" aria-label="${esc(T(n))}" data-tip="${esc(T(n))}">${icon(i)}</button>`).join('')}</div>`;
  const POS = [['t', 'l', 'pos.tl'], ['t', 'c', 'pos.tc'], ['t', 'r', 'pos.tr'], ['m', 'l', 'pos.ml'], ['m', 'c', 'pos.mc'], ['m', 'r', 'pos.mr'], ['b', 'l', 'pos.bl'], ['b', 'c', 'pos.bc'], ['b', 'r', 'pos.br']];
  let alignRel = 'canvas';
  const ui = Object.assign({ margin: 0, gapX: '', gapY: '', lockRatio: true, warpPreset: 'arc', warpAmt: 50 }, U.store.get('em.uiopts', {}));
  const saveUi = () => U.store.set('em.uiopts', ui);
  function alignSection(multi) {
    return sec('align', T('sec.align'), 'align', `
      <div class="seg" id="alignRel"><button data-rel="canvas" class="${alignRel === 'canvas' || !multi ? 'on' : ''}">${esc(T('al.relCanvas'))}</button><button data-rel="selection" class="${alignRel === 'selection' && multi ? 'on' : ''}" ${multi ? '' : 'disabled'}>${esc(T('al.relSel'))}</button></div>
      ${alignBtns()}
      <div class="row" style="align-items:flex-start;gap:12px"><div class="posGrid" aria-label="${esc(T('al.presets'))}">${POS.map(([v, h, n]) => `<button data-pos="${v}${h}" aria-label="${esc(T(n))}" data-tip="${esc(T(n))}"></button>`).join('')}</div>
      <div style="flex:1;display:flex;flex-direction:column;gap:6px"><span class="lbl2">${esc(T('al.margin'))}</span>${field('margin', 'M', 'px', T('al.margin'))}<span class="note">${esc(T('al.presetsNote'))}</span></div></div>
      ${multi ? `<span class="lbl2">${esc(T('al.distribute'))}</span><div class="bRow even">${btn('distH', 'distH', T('al.distH'))}${btn('distV', 'distV', T('al.distV'))}${btn('spaceH', 'spaceH', T('al.spaceH'))}${btn('spaceV', 'spaceV', T('al.spaceV'))}</div>
      <div class="fields">${field('gapX', 'X', 'px', T('al.gapX'))}${field('gapY', 'Y', 'px', T('al.gapY'))}</div><span class="note">${esc(T('al.gapNote'))}</span>` : ''}`);
  }
  function renderInspector(force) {
    const body = $('#inspBody');
    $$('#inspTabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === inspTab));
    if (inspTab === 'brush' && !PAINT.isTool(ED.tool)) { inspTab = 'props'; $$('#inspTabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === inspTab)); }
    if (inspTab === 'layers') { renderLayers(); inspKey = 'layers'; return; }
    if (inspTab === 'brush') { if (!force) return; const y = inspKey === 'brush' ? body.scrollTop : 0; body.innerHTML = STUDIO.html(); body.scrollTop = y; inspKey = 'brush'; STUDIO.mounted(body); return; }
    const s = DOC.selected();
    const key = s.map(i => i.id + i.kind + i.lock + i.hide + (i.geo ? 'g' : '') + (i.clip ? 'c' : '') + ((DOC.parentOf(i.id) || {}).id || '')).join(',') + '|' + ED.mode + '|' + ED.pivotEdit + '|' + I18N.lang + (s.length ? '' : '|' + DOC.items.length);
    if (!force && key === inspKey) { refreshValues(); return; }
    if (!force && body.contains(document.activeElement) && document.activeElement.matches('input')) { refreshValues(); return; }
    inspKey = key;
    const scroll = body.scrollTop;
    body.innerHTML = !s.length ? noneHTML() : s.length === 1 ? singleHTML(s[0]) : multiHTML(s);
    refreshValues(); body.scrollTop = scroll;
  }
  function noneHTML() {
    const o = ED.opts;
    const tg = (k, l) => `<label class="toggle">${esc(T(l))}<input type="checkbox" data-opt="${k}" ${o[k] ? 'checked' : ''}></label>`;
    return `<div class="selHead"><div class="th">${icon('image')}</div><div><div style="font-weight:600">${esc(T('canvas.title', { w: DOC.W, h: DOC.H }))}</div><div class="sub">${esc(T('canvas.sub', { n: DOC.items.length }))}</div></div></div>`
      + sec('canvas', T('sec.canvas'), 'grid', `
        <span class="lbl2">${esc(T('set.bg'))}</span><div class="seg" id="bgSeg">${[['checker', 'set.bg.checker'], ['white', 'set.bg.white'], ['dark', 'set.bg.dark']].map(([k, n]) => `<button data-bg="${k}" class="${o.bg === k ? 'on' : ''}">${esc(T(n))}</button>`).join('')}</div>
        <div>${tg('grid', 'set.grid')}${tg('snap', 'set.snap')}${tg('guides', 'set.guides')}${tg('snapCenter', 'set.snapCenter')}</div>
        <span class="lbl2">${esc(T('set.gridSize'))}</span><div class="seg" id="gridSeg">${[8, 16, 32].map(g => `<button data-grid="${g}" class="${o.gridSize === g ? 'on' : ''}">${g}px</button>`).join('')}</div>
        <div class="bRow">${btnL('selall', 'cursor', T('act.selectAll'), DOC.items.length ? '' : 'disabled')}${btnL('multi', 'group', T(ED.multi ? 'act.multiOff' : 'act.multiOn'), ED.multi ? 'on' : '')}</div>`)
      + `<div class="helpCard"><button class="btn" data-help="keys">${icon('keyboard')}<span class="lbl">${esc(T('keys.short'))}</span></button><button class="btn" data-help="tips">${icon('info')}<span class="lbl">${esc(T('sec.tips'))}</span></button></div>`;
  }
  function modeSeg(it) {
    const m = ED.mode, isG = it.kind === 'group';
    const modes = [['free', 'transform', 'mode.free'], ['skew', 'skew', 'mode.skew'], ['warp', 'warp', 'mode.warp'], ['persp', 'perspective', 'mode.persp'], ['nodes', 'nodes', 'mode.nodes']].filter(([k]) => !isG || k === 'free' || k === 'skew');
    return `<div class="seg" id="modeSeg">${modes.map(([k, i, n]) => `<button data-mode="${k}" class="${m === k ? 'on' : ''}" aria-label="${esc(T(n))}">${icon(i)}<span>${esc(T(k === 'persp' ? 'mode.perspS' : n))}</span></button>`).join('')}</div>`;
  }
  function crumbs(it) {
    const anc = DOC.ancestors(it.id);
    if (!anc.length) return '';
    return `<nav class="crumbs" aria-label="${esc(T('comp.path'))}">${anc.map(a => `<button data-crumb="${a.id}">${esc(DOC.displayName(a))}</button>`).join('<span>›</span>')}<span>›</span><b>${esc(DOC.displayName(it))}</b></nav>`;
  }
  // colour swatch button → opens Color Studio (no native colour input anywhere)
  function inkHTML(it) {
    const k = it.ink, cur = INK.presetOf(k.set); if (k.b && k.b.fl) return `<div class="mrow"><label>${esc(T('ink.color'))}</label>${cbtn('ink', k.c, T('ink.color'))}</div>${STUDIO.inkPanel(it)}<span class="note">${esc(T('fm.inkNote'))}</span>`;
    return `<div class="mrow"><label>${esc(T('ink.color'))}</label>${cbtn('ink', k.c, T('ink.color'))}</div>
      ${SL.html({ variant: 'size', label: T('ink.width'), attrs: 'data-f="inkW"', value: k.w, min: 0.5, max: 60, step: 0.5, def: 8, compact: true })}
      <span class="lbl2">${esc(T('pen.smoothing'))}</span>
      <div class="seg full">${['off', 'low', 'medium', 'high'].map(p => `<button class="${cur === p ? 'on' : ''}" data-inkp="${p}">${esc(T('pen.p.' + p))}</button>`).join('')}</div>
      <span class="note">${esc(T(k.pr ? 'ink.pressure' : 'ink.const'))} · ${esc(T('ink.note'))}</span>`;
  }
  const cbtn = (key, color, label, extra = '') => `<button class="cbtn ${color ? '' : 'none'} ${extra}" style="--c:${esc(color || 'transparent')}" data-cpick="${esc(key)}" data-val="${esc(color || '')}" aria-label="${esc(label)}" data-tip="${esc(label)}${color ? ' · ' + esc(color) : ''}"></button>`;
  const opSlider = (f, v) => SL.html({ variant: 'opacity', label: T('ap.opacity'), attrs: `data-f="${f}"`, value: Math.round(v * 100), def: 100 });
  function filtersHTML(fl, multi) {
    fl = fl || {};
    return `<div class="sldStack">${SL.html({ variant: 'blur', label: T('flt.blur'), attrs: `data-f="fltBlur"`, value: fl.blur || 0, def: 0 })}
      ${SL.html({ variant: 'brightness', label: T('flt.bright'), attrs: `data-f="fltBright"`, value: fl.bright ?? 100, def: 100 })}
      ${SL.html({ variant: 'saturation', label: T('flt.sat'), attrs: `data-f="fltSat"`, value: fl.sat ?? 100, def: 100 })}
      ${SL.html({ variant: 'hue', label: T('flt.hue'), attrs: `data-f="fltHue"`, value: fl.hue || 0, def: 0 })}</div>
      <div class="bRow">${btnL(multi ? 'fltResetAll' : 'fltReset', 'reset', T('flt.reset'), 'solid')}</div><span class="note">${esc(T('flt.note'))}</span>`;
  }
  function appearanceHTML(it) {
    const isG = it.kind === 'group';
    if (it.kind === 'paint') return `${opSlider('op', it.op)}<label class="toggle">${esc(T('ap.visible'))}<input type="checkbox" data-vis ${it.hide ? '' : 'checked'}></label>`;
    const stl = it.style || {}, colors = isG ? [] : DOC.colorsFor(it).slice(0, 18);
    const g = stl.grad || { type: 'linear', a: colors[0] || '#ffc53d', b: colors[1] || '#ff5fa2', angle: 90 };
    let h = `${opSlider('op', it.op)}
      <label class="toggle">${esc(T('ap.visible'))}<input type="checkbox" data-vis ${it.hide ? '' : 'checked'}></label>`;
    if (isG) {
      // a group: colour every part inside it at once (only this group's parts)
      return h + `<span class="lbl2">${esc(T('ap.groupColors'))}</span><div class="cRow">${cbtn('groupFill', null, T('ap.groupFill'))}<span class="note">${esc(T('ap.groupFill'))}</span></div>
        <div class="cRow">${cbtn('groupStroke', null, T('ap.groupStroke'))}<span class="note">${esc(T('ap.groupStroke'))}</span></div>
        <span class="note">${esc(T('ap.groupNote', { n: groupLeaves(it).length }))}</span>`;
    }
    h += `<span class="lbl2">${esc(T('ap.fill'))}</span>
      <div class="seg" id="fillMode">${[['keep', 'ap.fill.keep'], ['solid', 'ap.fill.solid'], ['linear', 'ap.fill.linear'], ['radial', 'ap.fill.radial']].map(([k, n]) => `<button data-fillmode="${k}" class="${(k === 'keep' && !stl.fill && !stl.grad) || (k === 'solid' && stl.fill) || (stl.grad && stl.grad.type === k) ? 'on' : ''}">${esc(T(n))}</button>`).join('')}</div>`;
    if (stl.fill) h += `<div class="cRow">${cbtn('fill', stl.fill, T('ap.fill'))}<span class="note">${esc(stl.fill)}</span></div>`;
    if (stl.grad) h += `<div class="cRow">${cbtn('gradA', g.a, T('ap.gradA'))}${cbtn('gradB', g.b, T('ap.gradB'))}<span class="note">${esc(g.a)} → ${esc(g.b)}</span></div>
      <div class="sldStack">${SL.html({ variant: 'gradpos', label: T('ap.posA'), attrs: 'data-f="gradPA"', value: Math.round((g.pa ?? 0) * 100), def: 0 })}${SL.html({ variant: 'gradpos', label: T('ap.posB'), attrs: 'data-f="gradPB"', value: Math.round((g.pb ?? 1) * 100), def: 100 })}
      ${g.type === 'linear' ? SL.html({ variant: 'angle', label: T('ap.angle'), attrs: 'data-f="gradAngle"', value: g.angle || 0, def: 90 }) : ''}</div>`;
    h += `<span class="lbl2">${esc(T('ap.stroke'))}</span><div class="cRow">${cbtn('stroke', stl.stroke || null, T('ap.stroke'))}${stl.stroke || stl.sw != null ? btn('clearStroke', 'x', T('ap.noStroke')) : ''}</div>
      ${SL.html({ variant: 'stroke', label: T('ap.width'), attrs: 'data-f="sw"', value: stl.sw != null ? stl.sw : 0, def: 0 })}`;
    if (FACE.canSkin(it)) { const cur = FACE.skinOf(it); h += `<span class="lbl2">${esc(T('ap.skin'))}</span><div class="colors skins">${FACE.SKINS.map((c, i) => `<button class="cbtn ${cur === c ? 'on' : ''}" style="--c:${c || '#fdd22c'}" data-skin="${i}" aria-label="${esc(T('ap.skin') + ' ' + (i + 1))}" aria-pressed="${cur === c}"></button>`).join('')}</div>`; }
    if (colors.length) h += `<span class="lbl2">${esc(T('ap.palette'))}</span><div class="colors">${colors.map(c => { const cur = it.colors[c] || c; return cbtn('color:' + c, cur, T('ap.recolor', { c }), it.colors[c] ? 'changed' : ''); }).join('')}</div>`;
    // every element of this item with its own colour (changing one never touches the others)
    let parts = []; try { parts = R.partsOf(U.recolor(DOC.source(it).s, it.colors)); } catch (e) { }
    if (parts.length > 1) {
      const po = stl.paths || {};
      h += `<span class="lbl2">${esc(T('ap.parts', { n: parts.length }))}</span><div class="partList">${parts.slice(0, 80).map(p => {
        const o = po[p.idx] || {}, fill = o.fill || (stl.fill || (/^url/.test(p.fill) ? null : p.fill)), isGrad = /^url/.test(p.fill) && !o.fill && !stl.fill;
        return `<div class="partRow ${o.fill || o.stroke ? 'ovr' : ''}" data-part="${p.idx}">${cbtn('part:' + p.idx, isGrad ? null : (fill === 'none' ? null : fill), T('ap.partN', { n: p.idx + 1 }), 'sm')}<span class="pn"><b>${esc(T('ap.partN', { n: p.idx + 1 }))}</b> · ${esc(p.tag)}${isGrad ? ' · ' + esc(T('ap.gradient')) : ''}</span>${o.fill || o.stroke ? `<button class="btn tiny sq ghost" data-partreset="${p.idx}" aria-label="${esc(T('ap.partReset'))}" data-tip="${esc(T('ap.partReset'))}">${icon('reset')}</button>` : ''}</div>`;
      }).join('')}</div><span class="note">${esc(T('ap.partsNote'))}</span>`;
    }
    if (Object.keys(it.colors || {}).length || Object.keys(stl).filter(k => k !== 'flt').length) h += `<div class="bRow">${btnL('resetColors', 'reset', T('ap.reset'), 'solid')}</div>`;
    return h;
  }
  const multiLeaves = list => { const out = new Set(); list.forEach(i => (i.kind === 'group' ? groupLeaves(i) : i.kind === 'paint' ? [] : [i]).forEach(l => out.add(l))); return [...out].filter(l => !DOC.isLocked(l)); };
  const groupLeaves = g => { const out = []; const w = n => n.kind === 'group' ? n.children.forEach(w) : n.kind === 'paint' ? 0 : out.push(n); w(g); return out; };
  function singleHTML(it) {
    const m = it.kind === 'asset' ? AS.meta(it.ref) : null, isG = it.kind === 'group', isP = it.kind === 'paint';
    const sub = isP ? T('pt.sub', { w: it.pw, h: it.ph }) : isG ? T('type.group', { n: it.children.length }) + (it.clip ? ' · ' + T(it.clip.type === 'mask' ? 'type.mask' : 'type.clip') : '') : it.kind === 'shape' ? T(it.geo ? 'type.path' : it.unit ? 'type.unit' : 'type.shape') : m ? (m.src === 'noto' ? 'Noto Emoji' : m.src === 'mine' ? T('type.upload') : 'Twemoji') : '';
    const canDef = ED.canDeform(it), locked = DOC.isLocked(it);
    const pv = [-.5, 0, .5];
    let warn = '';
    if (canDef) { try { const src = DOC.source(it); const p = TF.prepare(src.vb, src.s); if (p.warnings.length) warn = T('adv.warnParts'); } catch (e) { } }
    const nodeOps = ED.mode === 'nodes' ? `<div class="bRow">${btnL('nodeAdd', 'plus', T('node.add'))}${btnL('nodeDel', 'trash', T('node.delete'))}${btnL('nodeCorner', 'skew', T('node.corner'))}${btnL('nodeSmooth', 'warp', T('node.smooth'))}</div><div class="bRow">${btnL('nodeAll', 'target', T('node.all'))}${btnL('nodeFlipH', 'flipH', T('node.flipH'))}${btnL('nodeFlipV', 'flipV', T('node.flipV'))}${btnL('nodeRot', 'rotate', T('node.rot90'))}</div><span class="note">${esc(T('node.help'))}</span>` : '';
    return `<div class="selHead"><div class="th">${R.thumbOf(it)}</div><div style="min-width:0;flex:1"><input class="nm" data-name value="${esc(DOC.displayName(it))}" aria-label="${esc(T('comp.name'))}"><div class="sub">${esc(sub)}${locked ? ' · ' + esc(T('type.locked')) : ''}</div></div></div>`
      + crumbs(it)
      + (isG || DOC.parentOf(it.id) ? sec('component', T('sec.component'), 'layers', `<div class="bRow">
          ${DOC.parentOf(it.id) ? btnL('selParent', 'up', T('comp.selParent')) : ''}
          ${isG ? btnL('enter', 'down', T('comp.enter')) : ''}
          ${isG && it.clip ? btnL('release', 'x', T('comp.release')) : ''}
          ${isG && it.src ? btnL('restore', 'reset', T('comp.restore')) : ''}
          ${isG && it.src ? btnL('verify', 'check', T('chk.btn')) : ''}</div>
          ${isG && it.check ? `<span class="note ${it.check.ok ? 'okN' : 'badN'}">${esc(T(it.check.ok ? 'chk.passShort' : 'chk.failShort', { w: (it.check.whole * 100).toFixed(2), p: (it.check.worst * 100).toFixed(1) }))}</span>` : ''}
          ${isG && it.src ? `<span class="note">${esc(T('comp.restoreNote'))}</span>` : ''}`) : '')
      + sec('transform', T('sec.transform'), 'transform', `${modeSeg(it)}
        <div class="bRow even">${btn('flipH', 'flipH', T('act.flipH'))}${btn('flipV', 'flipV', T('act.flipV'))}${btn('rotL', 'rotateL', T('act.rotL'))}${btn('rotR', 'rotate', T('act.rotR'))}${btn('resetT', 'reset', T('act.resetT'))}</div>
        <span class="lbl2">${esc(T('tr.skew'))}</span><div class="fields">${field('skx', 'X', '°', T('tr.skewX'))}${field('sky', 'Y', '°', T('tr.skewY'))}</div>
        <div class="row" style="justify-content:space-between"><span class="lbl2">${esc(T('tr.pivot'))}</span>${btnL('pivotEdit', 'pivot', T(ED.pivotEdit ? 'tr.pivotMoving' : 'tr.pivotMove'), ED.pivotEdit ? 'on tiny' : 'tiny')}</div>
        <div class="row" style="gap:12px;align-items:center"><div class="pivotPick">${pv.map(y => pv.map(x => `<button data-pivot="${x},${y}" aria-label="${esc(T('tr.pivotAt', { x, y }))}"></button>`).join('')).join('')}</div>
        <div class="fields" style="flex:1;grid-template-columns:1fr">${field('px', 'X', '%', T('tr.pivotX'))}${field('py', 'Y', '%', T('tr.pivotY'))}</div></div>`)
      + sec('position', T('sec.position'), 'move', `<div class="fields">${field('x', 'X')}${field('y', 'Y')}</div><span class="note">${esc(T(DOC.parentOf(it.id) ? 'pos.noteNested' : 'pos.note', { w: DOC.W, h: DOC.H }))}</span>`)
      + sec('size', T('sec.size'), 'fit', `<div class="row"><div class="fields" style="flex:1">${field('w', 'W', '', T('size.w'))}${field('h', 'H', '', T('size.h'))}</div>${btn('ratio', ui.lockRatio ? 'lock' : 'unlock', T(ui.lockRatio ? 'size.ratioOn' : 'size.ratioOff'), ui.lockRatio ? 'on' : '')}</div><div class="fields">${field('scale', T('size.scale'), '%')}</div>`)
      + sec('rotation', T('sec.rotation'), 'rotate', `${SL.html({ variant: 'rotation', label: T('sec.rotation'), attrs: 'data-f="rotR"', value: Math.round(it.rot), def: 0 })}<div class="row"><div class="fields" style="flex:1;grid-template-columns:1fr">${field('rot', '↻', '°', T('sec.rotation'))}</div>${btn('rotM15', 'rotateL', '−15°')}${btn('rotP15', 'rotate', '+15°')}</div>`)
      + alignSection(false)
      + sec('appearance', T('sec.appearance'), 'eye', appearanceHTML(it))
      + (isP ? sec('paint', T('sec.paint'), 'brush', `<div class="bRow">${btnL('paintOn', 'brush', T('pt.paint'), 'primary')}${btnL('paintClear', 'trash', T('pt.clear'), PAINT.isEmpty(it.v) ? 'solid" disabled="' : 'solid')}</div><span class="note">${esc(T('pt.note'))}</span>`) : '') + (it.er ? sec('erased', T('sec.erased'), 'eraser', `<div class="bRow">${btnL('unerase', 'reset', T('pt.unerase'), 'solid')}</div><span class="note">${esc(T('pt.uneraseD'))}</span>`) : '')
      + (isG || isP ? '' : sec('filters', T('sec.filters'), 'filter', filtersHTML((it.style || {}).flt, false)))
      + sec('layer', T('sec.layer'), 'layers', `<div class="bRow even">${btn('top', 'front', T('ar.top'))}${btn('fwd', 'up', T('ar.fwd'))}${btn('back', 'down', T('ar.back'))}${btn('bottom', 'back', T('ar.bottom'))}</div>
        <div class="bRow">${btnL('lock', locked ? 'lock' : 'unlock', T(it.lock ? 'act.unlock' : 'act.lock'), it.lock ? 'on' : '')}${btnL('dup', 'copy', T('act.dup'))}
        ${isG ? btnL('ungroup', 'ungroup', T('act.ungroup')) : isP ? '' : btnL('extract', 'split', T('act.extract')) + btnL('extractAll', 'splitAll', T('act.extractAll'))}${!isG && !isP ? btnL('inspect', 'search', T('ins.open')) : ''}${it.kind === 'asset' ? btnL('toColl', 'bookmarkPlus', T('lib.addToColl')) : ''}${btnL('del', 'trash', T('act.delete'), 'danger')}</div>`)
      + (it.ink && !it.geo ? sec('ink', T('sec.ink'), 'pen', inkHTML(it)) : '')
      + (isG || isP ? '' : sec('paths', T('sec.paths'), 'pen', `<span class="lbl2">${esc(T('paths.smooth'))}</span><div class="seg full">${['low', 'medium', 'high'].map(k => `<button data-sp="${k}">${esc(T('pen.p.' + k))}</button>`).join('')}</div><span class="note">${esc(T('paths.smoothD'))}</span><div class="bRow">${btnL('modeNodes', 'pen', T(ED.mode === 'nodes' ? 'node.editing' : 'node.edit'), ED.mode === 'nodes' ? 'on' : '')}</div>${nodeOps}${ED.mode !== 'nodes' ? `<span class="note">${esc(T('node.note'))}</span>` : ''}`))
      + (isG || isP ? '' : sec('advanced', T('sec.advanced'), 'wand', !canDef ? `<div class="note warn">${esc(T('adv.locked'))}</div>` : `
        <span class="lbl2">${esc(T('adv.warp'))}</span>
        <div class="bRow">${btnL('modeWarp', 'warp', T(ED.mode === 'warp' ? 'adv.warpEditing' : 'adv.warpEdit'), ED.mode === 'warp' ? 'on' : '')}${btnL('resetWarp', 'reset', T('adv.warpReset'))}</div>
        <div class="presetRow">${Object.keys(TF.WARP_PRESETS).map(k => `<button data-wp="${k}" class="${ui.warpPreset === k ? 'on' : ''}">${esc(T('warp.' + k))}</button>`).join('')}</div>
        ${SL.html({ variant: 'amount', label: T('adv.amount'), attrs: 'data-f="warpAmt"', value: ui.warpAmt, def: 50 })}
        <span class="lbl2" style="margin-top:6px">${esc(T('adv.persp'))}</span>
        <div class="bRow">${btnL('modePersp', 'perspective', T(ED.mode === 'persp' ? 'adv.perspEditing' : 'adv.perspEdit'), ED.mode === 'persp' ? 'on' : '')}${btnL('resetPersp', 'reset', T('adv.perspReset'))}</div>
        <div class="sldStack">${SL.html({ variant: 'amount', label: T('adv.h'), attrs: 'data-f="ph"', value: Math.round(((it.perspHV || [0, 0])[0]) * 100), def: 0 })}${SL.html({ variant: 'amount', label: T('adv.v'), attrs: 'data-f="pv"', value: Math.round(((it.perspHV || [0, 0])[1]) * 100), def: 0 })}</div>
        <div class="presetRow">${Object.keys(TF.PERSP_PRESETS).map(k => `<button data-pp="${k}">${esc(T('persp.' + k))}</button>`).join('')}</div>
        <span class="lbl2">${esc(T('adv.corners'))}</span>
        <div class="fields">${['↖', '↗', '↘', '↙'].map((n, i) => `${field('c' + i + 'x', n + 'X')}${field('c' + i + 'y', n + 'Y')}`).join('')}</div>
        <div class="note">${esc(T('adv.note'))}</div>${warn ? `<div class="note warn">${esc(warn)}</div>` : ''}`));
  }
  function multiHTML(s) {
    const b = DOC.aabb(s), sameParent = s.every(i => DOC.parentOf(i.id) === DOC.parentOf(s[0].id));
    return `<div class="selHead"><div class="th" style="font-weight:700;font-size:18px;color:var(--accent)">${s.length}</div><div><div style="font-weight:600">${esc(T('multi.title', { n: s.length }))}</div><div class="sub">${Math.round(b.w)} × ${Math.round(b.h)} px</div></div></div>`
      + alignSection(true)
      + sec('transform', T('sec.transform'), 'transform', `<div class="bRow even">${btn('flipH', 'flipH', T('act.flipH'))}${btn('flipV', 'flipV', T('act.flipV'))}${btn('rotL', 'rotateL', T('act.rotL'))}${btn('rotR', 'rotate', T('act.rotR'))}</div>
        <span class="lbl2">${esc(T('multi.offset'))}</span><div class="row"><div class="fields" style="flex:1">${field('offX', 'ΔX')}${field('offY', 'ΔY')}</div>${btn('applyOff', 'check', T('multi.applyOff'))}</div>`)
      + sec('appearance', T('sec.appearance'), 'eye', `${opSlider('opAll', s[0].op)}
        <span class="lbl2">${esc(T('ap.multiColors'))}</span><div class="cRow">${cbtn('multiFill', null, T('ap.multiFill'))}<span class="note">${esc(T('ap.multiFill'))}</span></div><div class="cRow">${cbtn('multiStroke', null, T('ap.multiStroke'))}<span class="note">${esc(T('ap.multiStroke'))}</span></div>
        <span class="note">${esc(T('ap.multiNote', { n: multiLeaves(s).length }))}</span>`)
      + sec('filters', T('sec.filters'), 'filter', filtersHTML(null, true))
      + sec('combine', T('sec.combine'), 'group', `${sameParent ? '' : `<div class="note warn">${esc(T('toast.sameParent'))}</div>`}
        <div class="bRow">${btnL('group', 'group', T('act.group'))}${btnL('folder', 'folder', T('act.folder'))}${btnL('merge', 'layers', T('act.merge'))}</div>
        <span class="lbl2">${esc(T('ops.title'))}</span><div class="bRow even">${btn('opUnion', 'opUnion', T('ops.union'))}${btn('opSubtract', 'opSubtract', T('ops.subtract'))}${btn('opIntersect', 'opIntersect', T('ops.intersect'))}${btn('opExclude', 'opExclude', T('ops.exclude'))}</div>
        <span class="lbl2">${esc(T('clip.title'))}</span><div class="bRow">${btnL('clip', 'clip', T('clip.clip'))}${btnL('mask', 'mask', T('clip.mask'))}</div><span class="note">${esc(T('clip.note'))}</span>`)
      + sec('layer', T('sec.layer'), 'layers', `<div class="bRow even">${btn('top', 'front', T('ar.top'))}${btn('fwd', 'up', T('ar.fwd'))}${btn('back', 'down', T('ar.back'))}${btn('bottom', 'back', T('ar.bottom'))}</div>
        <div class="bRow">${btnL('dup', 'copy', T('act.dup'))}${btnL('lockAll', 'lock', T('act.lock'))}${btnL('hideAll', 'eyeOff', T('act.hide'))}${btnL('del', 'trash', T('act.delete'), 'danger')}</div>`);
  }
  function refreshValues() { refreshValues0(); SL.refresh($('#inspBody')); }
  function refreshValues0() {
    const s = DOC.selected(), body = $('#inspBody');
    const set = (f, v) => { const inp = body.querySelector(`[data-f="${f}"]`); if (inp && document.activeElement !== inp) inp.value = v; };
    set('margin', ui.margin); set('gapX', ui.gapX); set('gapY', ui.gapY);
    if (s.length !== 1) return;
    const it = s[0];
    set('x', fmt(it.x)); set('y', fmt(it.y)); set('w', fmt(it.w)); set('h', fmt(it.h)); set('rot', fmt(it.rot)); set('rotR', Math.round(it.rot)); set('scale', 100);
    set('skx', fmt(it.skx || 0)); set('sky', fmt(it.sky || 0)); set('px', fmt((it.px || 0) * 100)); set('py', fmt((it.py || 0) * 100));
    set('sw', it.style && it.style.sw != null ? fmt(it.style.sw) : 0);
    const ro = body.querySelector('#rotOut'); if (ro) ro.textContent = Math.round(it.rot) + '°';
    const p = it.persp || [0, 0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 4; i++) { set('c' + i + 'x', fmt(p[i * 2] * it.w)); set('c' + i + 'y', fmt(p[i * 2 + 1] * it.h)); }
    const hv = it.perspHV || [0, 0]; set('ph', Math.round(hv[0] * 100)); set('pv', Math.round(hv[1] * 100));
    const po = body.querySelector('#phOut'), pvo = body.querySelector('#pvOut'); if (po) po.textContent = Math.round(hv[0] * 100); if (pvo) pvo.textContent = Math.round(hv[1] * 100);
    $$('[data-pivot]', body).forEach(b => { const [x, y] = b.dataset.pivot.split(',').map(Number); b.classList.toggle('on', Math.abs((it.px || 0) - x) < 1e-6 && Math.abs((it.py || 0) - y) < 1e-6); });
  }
  const commitItem = it => { DOC.fitAncestors(it.id); DOC.commit(); DOC.emit('items'); };
  function setStyle(it, patch, commit) {
    const st = Object.assign({}, it.style || {}, patch);
    Object.keys(st).forEach(k => { if (st[k] == null) delete st[k]; });
    it.style = Object.keys(st).length ? st : null; if (!it.style) delete it.style;
    R.syncItem(it); if (commit) { DOC.commit(); DOC.emit('items'); }
  }
  // filters on one item, or on every leaf of a multi-selection
  const FLT = { fltBlur: ['blur', 0, 0, 40], fltBright: ['bright', 100, 0, 200], fltSat: ['sat', 100, 0, 200], fltHue: ['hue', 0, -180, 180] };
  function applyFilter(f, v, sel, commit) {
    const [k, def, lo, hi] = FLT[f]; if (!isFinite(v)) return;
    v = U.clamp(v, lo, hi);
    const targets = sel.length > 1 ? multiLeaves(sel) : sel.filter(i => i.kind !== 'group' && i.kind !== 'paint');
    targets.forEach(it => {
      const fl = Object.assign({}, (it.style || {}).flt || {}, { [k]: v });
      Object.keys(fl).forEach(x => { const d = FLT[Object.keys(FLT).find(y => FLT[y][0] === x)][1]; if (fl[x] === d) delete fl[x]; });
      setStyle(it, { flt: Object.keys(fl).length ? fl : null });
    });
    if (commit) { DOC.commit(); DOC.emit('items'); }
  }
  /* colour editing through Color Studio: live preview, Apply commits one undo step, Cancel restores exactly */
  function colorTargets(key, s) {
    const it = s[0];
    if (key === 'groupFill' || key === 'groupStroke') return groupLeaves(it).filter(l => !DOC.isLocked(l));
    if (key === 'multiFill' || key === 'multiStroke') return multiLeaves(s);
    return it ? [it] : [];
  }
  function setColorOn(it, key, c) {
    const st = Object.assign({}, it.style || {});
    if (key === 'fill' || key === 'groupFill' || key === 'multiFill') { st.fill = c; delete st.grad; if (st.paths) { Object.values(st.paths).forEach(o => delete o.fill); } }
    else if (key === 'stroke' || key === 'groupStroke' || key === 'multiStroke') { st.stroke = c; if (st.sw == null) st.sw = 2; }
    else if (key === 'gradA' || key === 'gradB') st.grad = Object.assign({}, st.grad, key === 'gradA' ? { a: c } : { b: c });
    else if (key === 'ink') { ED.inkApply(it, { c }, false); return; }
    else if (key.startsWith('color:')) {
      const orig = key.slice(6), cols = Object.assign({}, it.colors);
      if (CLR.norm(c) === CLR.norm(orig)) delete cols[orig]; else cols[orig] = c;
      it.colors = cols; R.syncItem(it); return;
    } else if (key.startsWith('part:')) {
      const idx = key.slice(5); st.paths = Object.assign({}, st.paths); st.paths[idx] = Object.assign({}, st.paths[idx], { fill: c });
    }
    Object.keys(st).forEach(k => { if (st[k] == null) delete st[k]; });
    it.style = Object.keys(st).length ? st : undefined; if (!it.style) delete it.style;
    R.syncItem(it);
  }
  function currentColor(key, it) {
    const st = (it && it.style) || {};
    if (key === 'ink') return it && it.ink && it.ink.c;
    if (key === 'fill') return st.fill; if (key === 'stroke') return st.stroke;
    if (key === 'gradA') return st.grad && st.grad.a; if (key === 'gradB') return st.grad && st.grad.b;
    if (key.startsWith('color:')) return (it.colors || {})[key.slice(6)] || key.slice(6);
    if (key.startsWith('part:')) { const o = (st.paths || {})[key.slice(5)]; if (o && o.fill) return o.fill; const p = R.partsOf(U.recolor(DOC.source(it).s, it.colors))[+key.slice(5)]; return st.fill || (p && !/^url/.test(p.fill) && p.fill !== 'none' ? p.fill : '#000000'); }
    return null;
  }
  const COLOR_TITLE = { ink: 'ink.color', fill: 'ap.fill', stroke: 'ap.stroke', gradA: 'ap.gradA', gradB: 'ap.gradB', groupFill: 'ap.groupFill', groupStroke: 'ap.groupStroke', multiFill: 'ap.multiFill', multiStroke: 'ap.multiStroke' };
  function openColorFor(btn) {
    const key = btn.dataset.cpick, s = DOC.selected(), targets = colorTargets(key, s);
    if (!targets.length) { U.toast(T('ap.noTargets')); return; }
    const snap = targets.map(t => ({ t, style: t.style ? JSON.parse(JSON.stringify(t.style)) : undefined, colors: JSON.parse(JSON.stringify(t.colors || {})), inkC: t.ink && t.ink.c }));
    const start = btn.dataset.val || currentColor(key, s[0]) || (key.includes('troke') ? '#1e1a2c' : '#ffc53d');
    const original = key.startsWith('color:') ? key.slice(6) : key.startsWith('part:') ? (() => { const p = R.partsOf(DOC.source(s[0]).s)[+key.slice(5)]; return p && !/^url/.test(p.fill) ? p.fill : null; })() : null;
    const restore = () => snap.forEach(x => { if (x.style) x.t.style = JSON.parse(JSON.stringify(x.style)); else delete x.t.style; x.t.colors = JSON.parse(JSON.stringify(x.colors)); if (x.inkC && key === 'ink') ED.inkApply(x.t, { c: x.inkC }, false); R.syncItem(x.t); });
    let first = true;
    CS.open({
      color: start, original, anchor: btn,
      title: key.startsWith('color:') ? T('ap.recolor', { c: key.slice(6) }) : key.startsWith('part:') ? T('ap.partN', { n: +key.slice(5) + 1 }) : T(COLOR_TITLE[key] || 'cs.title'),
      onInput: c => { if (first) { first = false; if (CLR.norm(c) === CLR.norm(start)) return; } restore(); targets.forEach(t => setColorOn(t, key, c)); btn.style.setProperty('--c', c); btn.classList.remove('none'); },
      onApply: c => { restore(); targets.forEach(t => setColorOn(t, key, c)); targets.forEach(t => DOC.fitAncestors(t.id)); DOC.commit(); DOC.emit('items'); inspKey = ''; renderInspector(true); },
      onCancel: () => { restore(); inspKey = ''; renderInspector(true); }
    });
  }
  function initInspector() {
    $('#inspBody').addEventListener('click', e => { const h = e.target.closest('[data-help]'); if (h) KEYS.open(h.dataset.help); });
    const body = $('#inspBody');
    $('#inspTabs').onclick = e => { const b = e.target.closest('[data-tab]'); if (!b) return; inspTab = b.dataset.tab; renderInspector(true); syncNav(); };
    body.addEventListener('click', e => {
      if (inspTab !== 'props') return;
      const cp = e.target.closest('[data-cpick]'); if (cp) { openColorFor(cp); return; }
      const pr = e.target.closest('[data-partreset]');
      if (pr) { const it = DOC.selected()[0]; if (it && it.style && it.style.paths) { const p = Object.assign({}, it.style.paths); delete p[pr.dataset.partreset]; setStyle(it, { paths: Object.keys(p).length ? p : null }, true); inspKey = ''; renderInspector(true); } return; }
      const sh = e.target.closest('[data-sechead]');
      if (sh) { const s = sh.closest('.sec'); const closed = s.classList.toggle('closed'); sh.setAttribute('aria-expanded', !closed); s.querySelector('.secBody').inert = closed; secState[sh.dataset.sechead] = !closed; U.store.set('em.secs', secState); return; }
      const t = e.target, it = DOC.selected()[0];
      const a = t.closest('[data-act]'); if (a) return act(a.dataset.act);
      const cr = t.closest('[data-crumb]'); if (cr) return DOC.select([cr.dataset.crumb]);
      const al = t.closest('[data-align]'); if (al) return AL.align(al.dataset.align, DOC.sel.length > 1 ? alignRel : 'canvas');
      const ps = t.closest('[data-pos]'); if (ps) return AL.place(ps.dataset.pos, +ui.margin || 0);
      const rl = t.closest('[data-rel]'); if (rl) { alignRel = rl.dataset.rel; $$('#alignRel button').forEach(b => b.classList.toggle('on', b === rl)); return; }
      const md = t.closest('[data-mode]'); if (md) { ED.setMode(md.dataset.mode); if (isMobile() && ['warp', 'persp', 'nodes'].includes(ED.mode)) closeSheets(); return; }
      const pv = t.closest('[data-pivot]'); if (pv && it) { const [x, y] = pv.dataset.pivot.split(',').map(Number); DOC.update(it.id, { px: x, py: y }); return; }
      const ip = t.closest('[data-inkp]'); if (ip) { const it0 = DOC.selected()[0]; if (it0 && it0.ink) { ED.inkApply(it0, { set: Object.assign({}, INK.PRESETS[ip.dataset.inkp]) }); renderInspector(true); } return; }
      const sp = t.closest('[data-sp]'); if (sp) { const it0 = DOC.selected()[0]; if (it0) { const set = Object.assign({}, INK.PRESETS[sp.dataset.sp]); if (it0.ink && !it0.geo) { const s0 = it0.ink.set, mix = {}; INK.KEYS.forEach(k => mix[k] = k === 'corner' || k === 'precision' ? Math.min(s0[k], set[k]) : Math.min(100, Math.max(s0[k], set[k]) + (s0[k] >= set[k] ? 12 : 0))); ED.smoothItem(it0, mix); } else ED.smoothItem(it0, set); renderInspector(true); } return; }
      const wp = t.closest('[data-wp]'); if (wp) { ui.warpPreset = wp.dataset.wp; saveUi(); applyWarpPreset(true); renderInspector(true); return; }
      const pp = t.closest('[data-pp]'); if (pp && it) { ED.setDeform(it, { persp: TF.PERSP_PRESETS[pp.dataset.pp].p(1), perspHV: [0, 0] }, true); return; }
      const bg = t.closest('[data-bg]'); if (bg) { ED.setOpt('bg', bg.dataset.bg); renderInspector(true); return; }
      const gr = t.closest('[data-grid]'); if (gr) { ED.setOpt('gridSize', +gr.dataset.grid); renderInspector(true); return; }
      const sk = t.closest('[data-skin]'); if (sk && it) { DOC.update(it.id, { colors: FACE.setSkin(it, FACE.SKINS[+sk.dataset.skin]) }); inspKey = ''; renderInspector(true); return; }
      const fm = t.closest('[data-fillmode]');
      if (fm && it) {
        const k = fm.dataset.fillmode, cols = DOC.colorsFor(it);
        if (k === 'keep') setStyle(it, { fill: null, grad: null }, true);
        else if (k === 'solid') setStyle(it, { fill: (it.style && it.style.fill) || cols[0] || '#ffc53d', grad: null }, true);
        else setStyle(it, { fill: null, grad: Object.assign({ type: k, a: cols[0] || '#ffc53d', b: cols[1] || '#ff5fa2', angle: 90 }, (it.style && it.style.grad) || {}, { type: k }) }, true);
        renderInspector(true); return;
      }
    });
    body.addEventListener('change', e => {
      if (inspTab !== 'props') return;
      const t = e.target, s = DOC.selected(), it = s[0];
      if (t.dataset.opt) { ED.setOpt(t.dataset.opt, t.checked); return; }
      if (t.dataset.vis !== undefined && it) { DOC.update(it.id, { hide: !t.checked }); return; }
      if (t.dataset.name !== undefined && it) { const v = t.value.trim(); DOC.update(it.id, { name: v || undefined }); return; }
      if (t.dataset.color && it) { const c = Object.assign({}, it.colors); if (U.norm(t.value) === t.dataset.color) delete c[t.dataset.color]; else c[t.dataset.color] = t.value; DOC.update(it.id, { colors: c }); renderInspector(true); return; }
      if (t.dataset.st && it) { DOC.commit(); DOC.emit('items'); renderInspector(true); return; }
      const f = t.dataset.f; if (!f) return;
      if (f === 'inkW' && it && it.ink) { DOC.commit(); DOC.emit('items'); return; }
      const v = parseFloat(t.value);
      if (f === 'margin' || f === 'gapX' || f === 'gapY') { ui[f] = t.value === '' ? '' : v; saveUi(); return; }
      if (['op', 'opAll', 'rotR'].includes(f)) { s.forEach(i => DOC.fitAncestors(i.id)); DOC.commit(); DOC.emit('items'); return; }
      if (f === 'warpAmt') { ui.warpAmt = +t.value; saveUi(); applyWarpPreset(true); return; }
      if ((f === 'gradAngle' || f === 'gradPA' || f === 'gradPB') && it) { DOC.commit(); return; }
      if (/^flt/.test(f)) { applyFilter(f, +t.value, s, true); return; }
      if ((f === 'ph' || f === 'pv') && it) { ED.setDeform(it, {}, true); return; }
      if (f === 'offX' || f === 'offY') return;
      if (f === 'sw' && it) { setStyle(it, { sw: isFinite(v) && v > 0 ? v : null }, true); return; }
      if (!isFinite(v) || !it) return;
      if (f === 'w' || f === 'h') { const k = f === 'w' ? Math.max(1, v) / it.w : Math.max(1, v) / it.h; if (ui.lockRatio) { it.w *= k; it.h *= k; } else it[f] = Math.max(1, v); commitItem(it); return; }
      if (f === 'scale') { TF.scaleAroundPivot(it, Math.max(0.01, v / 100)); t.value = 100; commitItem(it); return; }
      if (f === 'rot') { TF.rotateAroundPivot(it, ((v + 180) % 360 + 360) % 360 - 180); commitItem(it); return; }
      if (f === 'skx' || f === 'sky') { TF.skewAroundPivot(it, f === 'skx' ? U.clamp(v, -75, 75) : it.skx || 0, f === 'sky' ? U.clamp(v, -75, 75) : it.sky || 0); commitItem(it); return; }
      if (f === 'px' || f === 'py') { DOC.update(it.id, { [f]: U.clamp(v / 100, -3, 3) }); return; }
      if (/^c\d[xy]$/.test(f)) {
        const i = +f[1], axis = f[2], pp = (it.persp || [0, 0, 0, 0, 0, 0, 0, 0]).slice();
        pp[i * 2 + (axis === 'y' ? 1 : 0)] = v / (axis === 'y' ? it.h : it.w);
        if (!TF.quadValid([[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b], k) => [a + pp[k * 2], b + pp[k * 2 + 1]]))) { U.toast(T('toast.badQuad')); refreshValues(); return; }
        ED.setDeform(it, { persp: pp }, true); return;
      }
      it[f] = v; commitItem(it);
    });
    body.addEventListener('input', e => {
      if (inspTab !== 'props') return;
      const t = e.target, f = t.dataset.f, s = DOC.selected(), it = s[0];
      if (t.dataset.color && it) { it.colors = Object.assign({}, it.colors, { [t.dataset.color]: t.value }); t.parentElement.style.background = t.value; R.syncItem(it); return; }
      if (t.dataset.st && it) {
        const k = t.dataset.st; t.parentElement.style.background = t.value; t.parentElement.classList.remove('none');
        if (k === 'fill') setStyle(it, { fill: t.value }); else if (k === 'stroke') setStyle(it, { stroke: t.value, sw: it.style && it.style.sw != null ? it.style.sw : 2 });
        else setStyle(it, { grad: Object.assign({}, it.style.grad, k === 'gradA' ? { a: t.value } : { b: t.value }) });
        return;
      }
      if (f === 'inkW' && it && it.ink) { const v = parseFloat(t.value); if (isFinite(v) && v > 0) ED.inkApply(it, { w: U.clamp(v, 0.5, 60) }, false); return; }
      if (f === 'gradAngle' && it && it.style && it.style.grad) { setStyle(it, { grad: Object.assign({}, it.style.grad, { angle: U.clamp(+t.value || 0, 0, 360) }) }); return; }
      if ((f === 'gradPA' || f === 'gradPB') && it && it.style && it.style.grad) { const g = Object.assign({}, it.style.grad); const v = U.clamp((+t.value || 0) / 100, 0, 1); if (f === 'gradPA') g.pa = Math.min(v, g.pb ?? 1); else g.pb = Math.max(v, g.pa ?? 0); setStyle(it, { grad: g }); return; }
      if (f === 'sw' && it && t.value !== '') { const v = parseFloat(t.value); if (isFinite(v)) setStyle(it, { sw: v > 0 ? v : null }); return; }
      if (/^flt/.test(f)) { applyFilter(f, +t.value, s, false); return; }
      if (f === 'op' || f === 'opAll') { const v = U.clamp((+t.value || 0) / 100, 0, 1); (f === 'op' ? s.slice(0, 1) : s).forEach(i => { i.op = v; R.syncItem(i); }); }
      if (f === 'rotR' && it && isFinite(parseFloat(t.value))) { TF.rotateAroundPivot(it, U.clamp(+t.value, -180, 180)); R.syncItem(it); ED.drawOverlay(); const ro = $('#rotOut'); if (ro) ro.textContent = t.value + '°'; refreshValues(); }
      if (f === 'warpAmt') { ui.warpAmt = U.clamp(+t.value || 0, -100, 100); applyWarpPreset(false); }
      if ((f === 'ph' || f === 'pv') && it) { const hv = (it.perspHV || [0, 0]).slice(); hv[f === 'ph' ? 0 : 1] = U.clamp(+t.value || 0, -100, 100) / 100; ED.setDeform(it, { perspHV: hv, persp: TF.perspFromHV(hv[0], hv[1]) }, false); }
    });
    body.addEventListener('keydown', e => {
      if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.target.blur();
      if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && e.target.type === 'number') { e.preventDefault(); const sp = e.shiftKey ? 10 : 1; e.target.value = fmt((parseFloat(e.target.value) || 0) + (e.key === 'ArrowUp' ? sp : -sp)); e.target.dispatchEvent(new Event('change', { bubbles: true })); }
    });
  }
  function applyWarpPreset(commit) { const it = DOC.selected()[0]; if (!it || !ED.canDeform(it)) return; ED.setDeform(it, { warp: TF.warpFromPreset(ui.warpPreset, ui.warpAmt / 100, 4, 4) }, commit); }
  function act(a) {
    const s = DOC.selected(), it = s[0];
    switch (a) {
      case 'flipH': DOC.flip('h'); break; case 'flipV': DOC.flip('v'); break;
      case 'rotL': AL.rotateBy(-90); break; case 'rotR': AL.rotateBy(90); break;
      case 'rotM15': AL.rotateBy(-15); break; case 'rotP15': AL.rotateBy(15); break;
      case 'resetT': if (it) { ED.cancelMode(); const [wx, wy] = TF.pivotWorld(it); Object.assign(it, { rot: 0, skx: 0, sky: 0, fx: 1, fy: 1, warp: null, persp: null, perspHV: null }); const [lx, ly] = TF.pivotLocal(it); TF.placeLocalAt(it, lx, ly, wx, wy); Object.assign(it, { px: 0, py: 0 }); commitItem(it); inspKey = ''; renderInspector(true); } break;
      case 'top': DOC.reorder('top'); break; case 'bottom': DOC.reorder('bottom'); break;
      case 'fwd': DOC.reorder(1); break; case 'back': DOC.reorder(-1); break;
      case 'dup': DOC.duplicate(); break; case 'del': DOC.remove(); break;
      case 'group': DOC.group(); break; case 'folder': DOC.newFolder(); break; case 'ungroup': DOC.ungroup(); break;
      case 'merge': EXT.merge(); break;
      case 'addPaint': PAINT.addLayer(); break; case 'paintOn': STUDIO.enter(); if (isMobile()) closeSheets(); break; case 'paintClear': if (it) PAINT.clearLayer(it); break; case 'unerase': if (it) PAINT.unerase(it); break;
      case 'opUnion': EXT.pathOp('union'); break; case 'opSubtract': EXT.pathOp('subtract'); break; case 'opIntersect': EXT.pathOp('intersect'); break; case 'opExclude': EXT.pathOp('exclude'); break;
      case 'clip': EXT.clipWith('clip'); break; case 'mask': EXT.clipWith('mask'); break;
      case 'release': EXT.release(it); break; case 'restore': EXT.restore(it); break;
      case 'extract': UNITS.separateSelected(); break; case 'extractAll': EXT.extractSelected(); break; case 'inspect': inspectItem(it); break;
      case 'verify': if (it) checkDialog(it); break;
      case 'selParent': { const p = it && DOC.parentOf(it.id); if (p) DOC.select([p.id]); break; }
      case 'enter': if (it && it.kind === 'group' && it.children.length) { it.open = true; DOC.select([it.children[it.children.length - 1].id]); } break;
      case 'lock': if (it) { if (ED.mode !== 'free') ED.applyMode(); DOC.update(it.id, { lock: !it.lock }); inspKey = ''; renderInspector(true); } break;
      case 'hide': if (it) DOC.update(it.id, { hide: !it.hide }); break;
      case 'lockAll': s.forEach(i => i.lock = true); DOC.commit(); DOC.emit('all'); break;
      case 'hideAll': s.forEach(i => i.hide = true); DOC.commit(); DOC.select([]); break;
      case 'resetColors': if (it) { const fl = it.style && it.style.flt; if (fl) it.style = { flt: fl }; else delete it.style; DOC.update(it.id, { colors: {} }); inspKey = ''; renderInspector(true); } break;
      case 'fltReset': if (it) { setStyle(it, { flt: null }, true); inspKey = ''; renderInspector(true); } break;
      case 'fltResetAll': multiLeaves(s).forEach(l => setStyle(l, { flt: null })); DOC.commit(); DOC.emit('items'); inspKey = ''; renderInspector(true); break;
      case 'clearStroke': if (it) { setStyle(it, { stroke: null, sw: null }, true); renderInspector(true); } break;
      case 'ratio': ui.lockRatio = !ui.lockRatio; saveUi(); renderInspector(true); break;
      case 'distH': AL.distribute('h'); break; case 'distV': AL.distribute('v'); break;
      case 'spaceH': AL.space('h', ui.gapX === '' ? null : +ui.gapX); break;
      case 'spaceV': AL.space('v', ui.gapY === '' ? null : +ui.gapY); break;
      case 'applyOff': { const x = parseFloat($('[data-f="offX"]').value) || 0, y = parseFloat($('[data-f="offY"]').value) || 0; AL.offset(x, y); break; }
      case 'modeWarp': ED.setMode(ED.mode === 'warp' ? 'free' : 'warp'); if (isMobile() && ED.mode === 'warp') closeSheets(); break;
      case 'modePersp': ED.setMode(ED.mode === 'persp' ? 'free' : 'persp'); if (isMobile() && ED.mode === 'persp') closeSheets(); break;
      case 'modeNodes': ED.mode === 'nodes' ? ED.applyMode() : ED.setMode('nodes'); if (isMobile() && ED.mode === 'nodes') closeSheets(); break;
      case 'nodeAdd': ED.nodeOp('add'); break; case 'nodeDel': ED.nodeOp('delete'); break; case 'nodeCorner': ED.nodeOp('corner'); break; case 'nodeSmooth': ED.nodeOp('smooth'); break;
      case 'nodeAll': ED.nodeOp('all'); break; case 'nodeFlipH': ED.nodeOp('flipH'); break; case 'nodeFlipV': ED.nodeOp('flipV'); break; case 'nodeRot': ED.nodeOp('rot90'); break;
      case 'resetWarp': if (it) ED.setDeform(it, { warp: ED.mode === 'warp' ? TF.newWarp(it.warp ? it.warp.c : 3, it.warp ? it.warp.r : 3) : null }, true); break;
      case 'resetPersp': if (it) { ED.setDeform(it, { persp: null, perspHV: null }, true); refreshValues(); } break;
      case 'toColl': if (it && it.ref) collectionPicker(it.ref); break;
      case 'selall': DOC.selectAll(); break;
      case 'multi': ED.multi = !ED.multi; U.toast(T(ED.multi ? 'toast.multiOn' : 'toast.multiOff')); inspKey = ''; refreshAll(); break;
      case 'pivotEdit': ED.pivotEdit = !ED.pivotEdit; if (ED.pivotEdit) U.toast(T('toast.pivot')); if (isMobile() && ED.pivotEdit) closeSheets(); break;
      case 'props': showInspector('props'); break;
      case 'copy': DOC.copy(); break; case 'paste': DOC.paste(); break;
    }
  }

  /* ================= Layer tree ================= */
  let renaming = null;
  function layerRows(list, depth, out) {
    [...list].reverse().forEach(it => {
      const isG = it.kind === 'group', open = it.open !== false;
      const p = DOC.parentOf(it.id), clipOf = p && p.clip && p.clip.id === it.id ? p.clip.type : null;
      out.push(`<div class="layer ${DOC.sel.includes(it.id) ? 'sel' : ''} ${DOC.isHidden(it) ? 'hid' : ''} ${isG ? 'grp' : ''}" data-lid="${it.id}" role="treeitem" aria-level="${depth + 1}" ${isG ? `aria-expanded="${open}"` : ''} style="--d:${depth}">
        <button class="grip" data-grip aria-label="${esc(T('layer.drag'))}">${icon('grip')}</button>
        ${isG ? `<button class="tw ${open ? 'open' : ''}" data-twist aria-label="${esc(T(open ? 'layer.collapse' : 'layer.expand'))}">${icon('chev')}</button>` : '<span class="tw"></span>'}
        <div class="lt">${isG ? icon(it.clip ? 'clip' : 'folder') : R.thumbOf(it)}</div>
        <div class="ln">${renaming === it.id ? `<input class="rn" data-rn value="${esc(DOC.displayName(it))}" aria-label="${esc(T('comp.name'))}">` : `<span data-rename>${esc(DOC.displayName(it))}</span>`}<small>${esc(isG ? T('type.group', { n: it.children.length }) : it.kind === 'paint' ? T('pt.type') : it.kind === 'shape' ? T(it.geo ? 'type.path' : it.unit ? 'type.unit' : 'type.shape') : T('type.emoji'))}${clipOf ? ' · ' + esc(T(clipOf === 'mask' ? 'type.maskSrc' : 'type.clipSrc')) : ''}${TF.isDeformed(it) ? ' · ' + esc(T('type.deformed')) : ''}</small></div>
        <button class="lb ${it.hide ? 'act' : ''}" data-lact="hide" aria-label="${esc(T(it.hide ? 'act.show' : 'act.hide'))}" data-tip="${esc(T(it.hide ? 'act.show' : 'act.hide'))}">${icon(it.hide ? 'eyeOff' : 'eye')}</button>
        <button class="lb ${it.lock ? 'act' : ''}" data-lact="lock" aria-label="${esc(T(it.lock ? 'act.unlock' : 'act.lock'))}" data-tip="${esc(T(it.lock ? 'act.unlock' : 'act.lock'))}">${icon(it.lock ? 'lock' : 'unlock')}</button>
      </div>`);
      if (isG && open) layerRows(it.children, depth + 1, out);
    });
    return out;
  }
  function renderLayers() {
    const body = $('#inspBody');
    const s = DOC.selected();
    const bar = `<div class="ltool" role="toolbar">${btn('dup', 'copy', T('act.dup'), s.length ? '' : 'disabled')}${btn('addPaint', 'brushPlus', T('pt.newLayer'))}${btn('folder', 'folder', T('act.folder'))}${btn('group', 'group', T('act.group'), s.length ? '' : 'disabled')}${btn('ungroup', 'ungroup', T('act.ungroup'), s.some(i => i.kind === 'group') ? '' : 'disabled')}${btn('merge', 'layers', T('act.merge'), s.length > 1 ? '' : 'disabled')}${btn('extract', 'split', T('act.extract'), s.length === 1 && s[0].kind !== 'group' && s[0].kind !== 'paint' ? '' : 'disabled')}${btn('del', 'trash', T('act.delete'), s.length ? 'danger' : 'disabled')}</div>`;
    if (!DOC.items.length) { body.innerHTML = bar + `<div class="empty">${esc(T('layer.empty'))}</div>`; return; }
    const scroll = body.scrollTop;
    MOTION.flip(body, '.layer', 'data-lid', () => { body.innerHTML = bar + `<div class="layers" role="tree">${layerRows(DOC.items, 0, []).join('')}</div><p class="note" style="margin-top:10px">${esc(T('layer.help'))}</p>`; body.scrollTop = scroll; });
    const rn = body.querySelector('[data-rn]'); if (rn) { rn.focus(); rn.select(); }
  }
  function initLayers() {
    const body = $('#inspBody');
    body.addEventListener('click', e => {
      if (inspTab !== 'layers') return;
      const a = e.target.closest('.ltool [data-act]'); if (a) { act(a.dataset.act); return; }
      const row = e.target.closest('[data-lid]'); if (!row || e.target.closest('[data-grip]') || e.target.closest('[data-rn]')) return;
      const id = row.dataset.lid, it = DOC.find(id);
      if (e.target.closest('[data-twist]')) { it.open = it.open === false; renderLayers(); return; }
      const b = e.target.closest('[data-lact]');
      if (b) { DOC.update(id, b.dataset.lact === 'hide' ? { hide: !it.hide } : { lock: !it.lock }); return; }
      if (e.shiftKey || e.metaKey || e.ctrlKey || ED.multi) DOC.toggleSel(id); else DOC.select([id]);
    });
    body.addEventListener('dblclick', e => { if (inspTab !== 'layers') return; const n = e.target.closest('[data-rename]'); if (!n) return; renaming = n.closest('[data-lid]').dataset.lid; renderLayers(); });
    const finishRename = (inp, save) => { const id = renaming; renaming = null; if (save && id) { const v = inp.value.trim(); DOC.update(id, { name: v || undefined }); } else renderLayers(); };
    body.addEventListener('keydown', e => { const inp = e.target.closest('[data-rn]'); if (!inp) return; if (e.key === 'Enter') finishRename(inp, true); if (e.key === 'Escape') finishRename(inp, false); });
    body.addEventListener('focusout', e => { const inp = e.target.closest && e.target.closest('[data-rn]'); if (inp && renaming) finishRename(inp, true); });
    body.addEventListener('contextmenu', e => { const row = e.target.closest('[data-lid]'); if (!row || inspTab !== 'layers') return; e.preventDefault(); if (!DOC.sel.includes(row.dataset.lid)) DOC.select([row.dataset.lid]); contextMenu(e.clientX, e.clientY, row.dataset.lid); });
    // drag rows to reorder, or drop onto the middle of a folder to move inside it
    body.addEventListener('pointerdown', e => {
      const g = e.target.closest('[data-grip]'); if (!g || inspTab !== 'layers') return;
      e.preventDefault();
      const row = g.closest('[data-lid]'), id = row.dataset.lid;
      if (!DOC.sel.includes(id)) DOC.select([id]);
      const ids = DOC.sel.slice();
      row.classList.add('dragging'); g.setPointerCapture(e.pointerId);
      CURSOR.lock('grabbing', 'ui');
      let target = null, zone = null;
      const mv = ev => {
        $$('.layer', body).forEach(r => r.classList.remove('dropAbove', 'dropBelow', 'dropInto'));
        const el = document.elementFromPoint(ev.clientX, ev.clientY), r = el && el.closest('.layer');
        target = null;
        if (r && !ids.includes(r.dataset.lid) && !ids.some(x => DOC.ancestors(r.dataset.lid).some(a => a.id === x))) {
          const bb = r.getBoundingClientRect(), y = (ev.clientY - bb.top) / bb.height, grp = r.classList.contains('grp');
          zone = grp && y > .3 && y < .7 ? 'into' : y < .5 ? 'above' : 'below';
          r.classList.add(zone === 'into' ? 'dropInto' : zone === 'above' ? 'dropAbove' : 'dropBelow'); target = r.dataset.lid;
        }
        const br = body.getBoundingClientRect(); if (ev.clientY < br.top + 30) body.scrollTop -= 8; if (ev.clientY > br.bottom - 30) body.scrollTop += 8;
      };
      const up = () => {
        g.removeEventListener('pointermove', mv); g.removeEventListener('pointerup', up); g.removeEventListener('pointercancel', up);
        row.classList.remove('dragging'); document.documentElement.classList.remove('cur-lock');
        if (!target) { renderLayers(); return; }
        const tgt = DOC.find(target);
        if (zone === 'into') { [...ids].forEach(x => DOC.reparent(x, tgt.id)); tgt.open = true; }
        else {
          const p = DOC.parentOf(target), l = DOC.listOf(p);
          // the list is shown top-first, so "above" in the panel means later in paint order
          [...ids].reverse().forEach(x => { const idx = l.indexOf(tgt); DOC.reparent(x, p ? p.id : null, zone === 'above' ? idx + 1 : idx); });
        }
        DOC.select(ids); DOC.commit(); DOC.emit('all');
      };
      g.addEventListener('pointermove', mv); g.addEventListener('pointerup', up); g.addEventListener('pointercancel', up);
    });
  }

  /* ================= Contextual toolbars & menus ================= */
  const MODES = [['free', 'transform', 'mode.free', 'T'], ['skew', 'skew', 'mode.skew', 'K'], ['warp', 'warp', 'mode.warp', 'W'], ['persp', 'perspective', 'mode.persp', 'E'], ['nodes', 'nodes', 'mode.nodes', 'A']];
  const deformable = () => DOC.sel.length === 1 && ED.canDeform(DOC.selected()[0]);
  const modeItems = () => [...MODES.map(([k, i, n, sc]) => ({ icon: i, label: T(n), k: sc, on: ED.mode === k, disabled: ['warp', 'persp', 'nodes'].includes(k) && !deformable(), run: () => ED.setMode(k) })), 'sep', { icon: 'pivot', label: T(ED.pivotEdit ? 'tr.pivotStop' : 'tr.pivotMove'), k: 'O', on: ED.pivotEdit, disabled: DOC.sel.length !== 1, run: () => act('pivotEdit') }];
  const alignItems = () => { const multi = DOC.sel.length > 1; return [{ head: T(multi ? 'al.headSel' : 'al.headCanvas') }, { grid: ALIGN.map(([k, i, n]) => ({ icon: i, label: T(n), run: () => AL.align(k, multi ? 'selection' : 'canvas') })) }, 'sep', { icon: 'target', label: T('al.center'), run: () => AL.place('mc', 0) }, ...(multi ? [{ icon: 'distH', label: T('al.distH'), run: () => AL.distribute('h') }, { icon: 'distV', label: T('al.distV'), run: () => AL.distribute('v') }, { icon: 'spaceH', label: T('al.spaceH'), run: () => AL.space('h', ui.gapX === '' ? null : +ui.gapX) }, { icon: 'spaceV', label: T('al.spaceV'), run: () => AL.space('v', ui.gapY === '' ? null : +ui.gapY) }] : []), { icon: 'sliders', label: T('al.more'), run: () => showInspector('props') }]; };
  const arrangeItems = () => [{ icon: 'front', label: T('ar.top'), k: 'Shift ]', run: () => DOC.reorder('top') }, { icon: 'up', label: T('ar.fwd'), k: ']', run: () => DOC.reorder(1) }, { icon: 'down', label: T('ar.back'), k: '[', run: () => DOC.reorder(-1) }, { icon: 'back', label: T('ar.bottom'), k: 'Shift [', run: () => DOC.reorder('bottom') }];
  const flipItems = () => [{ icon: 'flipH', label: T('act.flipH'), k: 'Shift H', run: () => DOC.flip('h') }, { icon: 'flipV', label: T('act.flipV'), k: 'Shift V', run: () => DOC.flip('v') }];
  function moreItems() {
    const s = DOC.selected(), it = s[0], one = s.length === 1, isG = one && it.kind === 'group';
    return [{ icon: 'copy', label: T('act.copy'), k: 'Ctrl C', run: () => DOC.copy() }, { icon: 'paste', label: T('act.paste'), k: 'Ctrl V', disabled: !DOC.hasClip(), run: () => DOC.paste() }, 'sep',
      one && !isG ? { icon: 'split', label: T('act.extract'), run: () => UNITS.separateSelected() } : null, one && !isG ? { icon: 'splitAll', label: T('act.extractAll'), run: () => EXT.extractSelected() } : null,
      one && !isG ? { icon: 'search', label: T('ins.open'), run: () => inspectItem(it) } : null,
      isG ? { icon: 'ungroup', label: T('act.ungroup'), k: 'Ctrl Shift G', run: () => DOC.ungroup() } : null,
      isG && it.src ? { icon: 'reset', label: T('comp.restore'), run: () => EXT.restore(it) } : null,
      one && DOC.parentOf(it.id) ? { icon: 'up', label: T('comp.selParent'), k: 'Esc', run: () => act('selParent') } : null,
      !one ? { icon: 'group', label: T('act.group'), k: 'Ctrl G', run: () => DOC.group() } : null,
      !one ? { icon: 'layers', label: T('act.merge'), k: 'Ctrl E', run: () => EXT.merge() } : null,
      one ? { icon: it.lock ? 'unlock' : 'lock', label: T(it.lock ? 'act.unlock' : 'act.lock'), run: () => act('lock') } : { icon: 'lock', label: T('act.lock'), run: () => act('lockAll') },
      { icon: 'reset', label: T('act.resetT'), disabled: !one, run: () => act('resetT') },
      'sep', { icon: 'sliders', label: T('act.openInspector'), run: () => showInspector('props') }, { icon: 'trash', label: T('act.delete'), k: 'Del', danger: true, run: () => DOC.remove() }];
  }
  function contextMenu(x, y, id) {
    if (id && !DOC.sel.includes(id)) { const it = DOC.find(id); if (it && !DOC.isLocked(it)) DOC.select([id]); }
    if (!DOC.sel.length) {
      menu({ x, y }, [{ icon: 'paste', label: T('act.paste'), k: 'Ctrl V', disabled: !DOC.hasClip(), run: () => DOC.paste() }, { icon: 'cursor', label: T('act.selectAll'), k: 'Ctrl A', disabled: !DOC.items.length, run: () => DOC.selectAll() }, 'sep',
      { icon: 'folder', label: T('act.folder'), run: () => DOC.newFolder() }, { icon: 'grid', label: T(ED.opts.grid ? 'act.gridHide' : 'act.gridShow'), k: 'G', run: () => ED.setOpt('grid', !ED.opts.grid) }, { icon: 'fit', label: T('act.fit'), k: '0', run: () => ED.fit() }, { icon: 'library', label: T('act.openLib'), run: () => isMobile() ? openSheet('lib') : setSide('lib', true) }]);
      return;
    }
    const s = DOC.selected(), one = s.length === 1, it = s[0];
    menu({ x, y }, [{ icon: 'copy', label: T('act.dup'), k: 'Ctrl D', run: () => DOC.duplicate() }, { icon: 'copy', label: T('act.copy'), k: 'Ctrl C', run: () => DOC.copy() }, { icon: 'paste', label: T('act.paste'), k: 'Ctrl V', disabled: !DOC.hasClip(), run: () => DOC.paste() }, 'sep',
      ...arrangeItems(), 'sep', ...flipItems(), { icon: 'rotate', label: T('act.rot90'), run: () => AL.rotateBy(90) }, 'sep',
      ...modeItems().slice(1, 5), 'sep',
      one && it.kind === 'paint' ? { icon: 'brush', label: T('pt.paint'), run: () => STUDIO.enter() } : null, one && it.kind !== 'group' && it.kind !== 'paint' ? { icon: 'split', label: T('act.extract'), run: () => UNITS.separateSelected() } : null, one && it.kind !== 'group' && it.kind !== 'paint' ? { icon: 'splitAll', label: T('act.extractAll'), run: () => EXT.extractSelected() } : null,
      one && it.kind === 'group' ? { icon: 'ungroup', label: T('act.ungroup'), run: () => DOC.ungroup() } : { icon: 'group', label: T('act.group'), run: () => DOC.group() },
      !one ? { icon: 'layers', label: T('act.merge'), run: () => EXT.merge() } : null,
      ED.multi ? { icon: 'select', label: T('act.multiOff'), on: true, run: () => act('multi') } : { icon: 'select', label: T('act.multiOn'), run: () => act('multi') },
      { icon: 'trash', label: T('act.delete'), k: 'Del', danger: true, run: () => DOC.remove() }]);
  }
  const CTX_DEFS = [
    ['mode', () => ({ i: MODES.find(x => x[0] === ED.mode)[1], l: T('ctx.mode'), menu: modeItems })],
    ['rot', () => ({ i: 'rotate', l: T('act.rot90'), run: () => AL.rotateBy(90) })],
    ['flip', () => ({ i: 'flipH', l: T('ctx.flip'), menu: flipItems })],
    ['dup', () => ({ i: 'copy', l: T('act.dup'), run: () => DOC.duplicate() })],
    ['align', () => ({ i: 'align', l: T('ctx.align'), menu: alignItems })],
    ['arrange', () => ({ i: 'arrange', l: T('ctx.arrange'), menu: arrangeItems })],
    ['more', () => ({ i: 'more', l: T('ctx.more'), menu: moreItems })],
  ];
  function renderCtx() {
    const ctx = $('#ctx'), mctx = $('#mCtx');
    const s = DOC.selected().filter(i => !DOC.isHidden(i));
    const show = s.length && ED.tool === 'select' && !['warp', 'persp', 'nodes'].includes(ED.mode);
    if (!show) { ctx.classList.remove('show'); mctx.classList.remove('show'); ctx.innerHTML = ''; mctx.innerHTML = ''; return; }
    const locked = s.length === 1 && DOC.isLocked(s[0]);
    const defs = locked ? [['unlock', () => ({ i: 'unlock', l: T('act.unlock'), run: () => act('lock') })], CTX_DEFS[6]] : CTX_DEFS;
    ctx.innerHTML = defs.map(([k, f]) => { const d = f(); return `<button class="btn ${d.menu ? '' : 'sq'}" data-ctx="${k}" ${d.menu ? 'data-menu aria-haspopup="menu"' : ''} aria-label="${esc(d.l)}" data-tip="${esc(d.l)}">${icon(d.i)}${d.menu ? icon('caret', 'caret') : ''}</button>`; }).join('');
    const mdefs = locked ? defs : [...defs.filter(([k]) => k !== 'arrange' && k !== 'more'), ['more', () => ({ i: 'more', l: T('ctx.more'), menu: () => [...arrangeItems(), 'sep', { icon: 'select', label: T(ED.multi ? 'act.multiOff' : 'act.multiOn'), on: ED.multi, run: () => act('multi') }, ...moreItems()] })]];
    mctx.innerHTML = mdefs.map(([k, f]) => { const d = f(); if (k === 'mode') d.l = T('ctx.modeShort'); return `<button class="btn" data-ctx="${k}" ${d.menu ? 'data-menu' : ''} aria-label="${esc(d.l)}">${icon(d.i)}<span class="lbl">${esc(d.l)}</span></button>`; }).join('');
    ctx._defs = Object.fromEntries(defs); mctx._defs = Object.fromEntries(mdefs);
    ctx.classList.add('show'); mctx.classList.add('show');
    positionCtx();
  }
  function onCtxClick(e) {
    const b = e.target.closest('[data-ctx]'); if (!b) return;
    const d = e.currentTarget._defs[b.dataset.ctx]();
    if (d.menu) { if (popOpen && popAnchor && popAnchor._btn === b) { closeFloating(); return; } const r = b.getBoundingClientRect(); const a = { left: r.left, right: r.right, top: r.top, bottom: r.bottom, _btn: b }; menu(a, d.menu()); popAnchor = a; }
    else d.run();
  }
  function positionCtx() {
    const ctx = $('#ctx'); if (!ctx.classList.contains('show') || isMobile()) return;
    ctx.classList.toggle('busy', ED.busy);
  }
  function renderModeBar() {
    const bar = $('#modeBar'), m = ED.mode, it = DOC.selected()[0];
    const B = (k, i, l, cls = 'sq') => `<button class="btn ${cls}" data-mb="${k}" aria-label="${esc(l)}" data-tip="${esc(l)}">${icon(i)}${cls === 'sq' ? '' : `<span class="lbl">${esc(l)}</span>`}</button>`;
    const fin = `<button class="btn" data-mb="cancel"><span class="lbl">${esc(T('common.cancel'))}</span></button><button class="btn primary" data-mb="apply">${icon('check')}<span class="lbl">${esc(T('common.apply'))}</span></button>`;
    let h = '';
    if (ED.tool === 'pen' || ED.tool === 'shape') h = `<span class="ttl keep">${esc(T(ED.tool === 'pen' ? 'mb.pen' : 'mb.shape'))}</span><button class="btn primary" data-mb="done">${icon('check')}<span class="lbl">${esc(T('common.done'))}</span></button>`;
    else if (m === 'warp' && it && it.warp) h = `<span class="ttl">${esc(T('mb.warp'))}</span><span class="vsep"></span>${B('minus', 'minus', T('mb.meshLess'))}<span class="cnt">${it.warp.c}×${it.warp.r}</span>${B('plus', 'plus', T('mb.meshMore'))}<span class="vsep"></span>${B('reset', 'reset', T('adv.warpReset'))}${fin}`;
    else if (m === 'persp' && it) h = `<span class="ttl">${esc(T('mb.persp'))}</span><span class="vsep"></span><button class="btn" data-mb="presets" data-menu>${icon('perspective')}<span class="lbl">${esc(T('mb.presets'))}</span>${icon('caret', 'caret')}</button>${B('preset0', 'reset', T('adv.perspReset'))}${fin}`;
    else if (m === 'nodes' && it) h = `<span class="ttl">${esc(T('mb.nodes', { n: ED.nodeSelCount }))}</span><span class="vsep"></span>${B('nAdd', 'plus', T('node.add'))}${B('nDel', 'trash', T('node.delete'))}${B('nCorner', 'skew', T('node.corner'))}${B('nSmooth', 'warp', T('node.smooth'))}<span class="vsep"></span>${B('nAll', 'target', T('node.all'))}${B('nFlipH', 'flipH', T('node.flipH'))}${B('nFlipV', 'flipV', T('node.flipV'))}${B('nRot', 'rotate', T('node.rot90'))}<span class="vsep"></span>${fin}`;
    else if (m === 'skew' && it) h = `<span class="ttl">${esc(T('mb.skew'))}</span><button class="btn primary" data-mb="free">${icon('check')}<span class="lbl">${esc(T('common.done'))}</span></button>`;
    bar.innerHTML = h; bar.classList.toggle('show', !!h);
  }
  function initCtx() {
    $('#ctx').addEventListener('click', onCtxClick);
    $('#mCtx').addEventListener('click', onCtxClick);
    $('#modeBar').addEventListener('click', e => {
      const b = e.target.closest('[data-mb]'); if (!b) return; const it = DOC.selected()[0];
      switch (b.dataset.mb) {
        case 'done': ED.setTool('select'); closeFloating(); break;
        case 'minus': ED.warpRes(-1, -1); break; case 'plus': ED.warpRes(1, 1); break;
        case 'reset': if (it) ED.setDeform(it, { warp: TF.newWarp(it.warp.c, it.warp.r) }); break;
        case 'cancel': ED.cancelMode(); break; case 'apply': ED.applyMode(); break; case 'free': ED.setMode('free'); break;
        case 'preset0': if (it) ED.setDeform(it, { persp: null, perspHV: null }); break;
        case 'presets': { const r = b.getBoundingClientRect(); menu(r, Object.keys(TF.PERSP_PRESETS).map(k => ({ icon: 'perspective', label: T('persp.' + k), run: () => ED.setDeform(it, { persp: TF.PERSP_PRESETS[k].p(1), perspHV: null }) }))); break; }
        case 'nAdd': ED.nodeOp('add'); break; case 'nDel': ED.nodeOp('delete'); break; case 'nCorner': ED.nodeOp('corner'); break; case 'nSmooth': ED.nodeOp('smooth'); break;
        case 'nAll': ED.nodeOp('all'); break; case 'nFlipH': ED.nodeOp('flipH'); break; case 'nFlipV': ED.nodeOp('flipV'); break; case 'nRot': ED.nodeOp('rot90'); break;
      }
    });
  }

  /* ================= Tools & pen popover ================= */
  function renderPenPop() {
    const pp = $('#penPop');
    const PEN_COLORS = ['#1e1a2c', '#ffffff', '#e8436a', '#ff9f43', '#ffc53d', '#22b07d', '#4dabf7', '#6b4bff', '#ff5fa2', '#8b5a2b', '#9aa0a6', '#664500'];
    const cur = ED.tool === 'pen' ? ED.pen.color : ED.shapeOpt.color;
    const custom = !PEN_COLORS.includes(cur);
    const sw = PEN_COLORS.map(c => `<button class="sw ${c === cur ? 'on' : ''}" style="background:${c}" data-col="${c}" aria-label="${c}"></button>`).join('') + `<button class="sw ${custom ? 'on' : ''}" style="background:${custom ? cur : 'conic-gradient(red,yellow,lime,cyan,blue,magenta,red)'}" data-colstudio data-tip="${esc(T('pen.custom'))}" aria-label="${esc(T('pen.custom'))}"></button>`;
    pp.innerHTML = ED.tool === 'pen'
      ? penPanelHTML(sw)
      : `<b>${esc(T('tool.shape'))}</b><div class="shapeGrid">${Object.keys(ED.SHAPES).map(k => `<button class="${k === ED.shapeOpt.kind ? 'on' : ''}" data-shape="${k}" aria-label="${esc(T('shape.' + k))}" data-tip="${esc(T('shape.' + k))}"><svg viewBox="-4 -4 108 108">${ED.SHAPES[k]('currentColor')}</svg></button>`).join('')}</div><div class="swatches">${sw}</div><div class="note">${esc(T('shape.help'))}</div>`;
    SL.refresh(pp);
  }
  /* ---- pen settings: basic (colour, size, smoothing preset, preview) + advanced sliders ---- */
  const PEN_PRESETS = ['off', 'low', 'medium', 'high', 'custom'];
  const PEN_ADV = [['smooth', 'pen.smooth', 'pen.smoothD'], ['stab', 'pen.stab', 'pen.stabD'], ['simplify', 'pen.simplify', 'pen.simplifyD'], ['corner', 'pen.corner', 'pen.cornerD'], ['precision', 'pen.precision', 'pen.precisionD']];
  let penAdvOpen = false;
  function penPanelHTML(sw) {
    const P = ED.pen, cur = INK.presetOf(P.set);
    const tog = (k, l, d) => `<label class="toggle sm"><span>${esc(T(l))}<br><span class="note">${esc(T(d))}</span></span><input type="checkbox" data-penopt="${k}" ${P[k] ? 'checked' : ''}></label>`;
    return `<div class="ppHead"><b>${esc(T('tool.pen'))}</b></div>
      <div class="ppBody">
      <div class="swatches">${sw}</div>
      ${SL.html({ variant: 'size', label: T('pen.size'), attrs: 'data-pw', value: P.width, def: 6, hideMinMax: true, compact: true })}
      <span class="lbl2">${esc(T('pen.smoothing'))}</span>
      <div class="seg full" role="radiogroup" aria-label="${esc(T('pen.smoothing'))}">${PEN_PRESETS.map(k => `<button role="radio" aria-checked="${cur === k}" class="${cur === k ? 'on' : ''}" data-penpre="${k}">${esc(T('pen.p.' + k))}</button>`).join('')}</div>
      <div class="penPrev" aria-label="${esc(T('pen.preview'))}"><svg viewBox="0 0 240 78" preserveAspectRatio="xMidYMid meet"></svg><span class="note"></span></div>
      <details class="ppAdv" ${penAdvOpen ? 'open' : ''}><summary>${icon('sliders')}<span>${esc(T('pen.adv'))}</span>${icon('chev', 'chev')}</summary>
        ${tog('auto', 'pen.auto', 'pen.autoD')}
        ${tog('pressure', 'pen.pressure', 'pen.pressureD')}
        ${PEN_ADV.map(([k, l, d]) => SL.html({ label: T(l), attrs: `data-inkset="${k}"`, value: P.set[k], min: 0, max: 100, def: INK.PRESETS.medium[k], compact: true, unit: '' }) + `<span class="note sm">${esc(T(d))}</span>`).join('')}
      </details></div>`;
  }
  // deterministic wobbly sample (curve → sharp corner → curve) used for the live preview
  const PEN_SAMPLE = (() => {
    let sd = 11; const r = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647 - 0.5; };
    const pts = [];
    for (let i = 0; i <= 110; i++) { const t = i / 110; pts.push([10 + 130 * t + r() * 1.6, 46 + 20 * Math.sin(t * Math.PI * 2.2) + r() * 1.6, 0.5]); }
    const c = pts[pts.length - 1];
    for (let i = 1; i <= 24; i++) pts.push([c[0] + i * 1.7 + r() * 1.4, c[1] - i * 1.55 + r() * 1.4, 0.5]);
    const k = pts[pts.length - 1];
    for (let i = 1; i <= 30; i++) pts.push([k[0] + i * 1.35 + r() * 1.4, k[1] + i * 1.65 + r() * 1.4, 0.5]);
    return pts;
  })();
  function updatePenPreview() {
    const box = document.querySelector('#penPop .penPrev'); if (!box) return;
    const P = ED.pen, set = P.auto ? P.set : INK.PRESETS.off;
    const b = INK.build(PEN_SAMPLE, { set, u: 1, width: 3.2, color: 'currentColor', pressure: false });
    const rawD = 'M' + PEN_SAMPLE.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L');
    box.querySelector('svg').innerHTML = `<path d="${rawD}" class="raw"/><g class="res">${b.markup()}</g>`;
    box.querySelector('.note').textContent = T('pen.anchors', { n: b.info.anchors });
  }
  function toggleDrawTool(t) {
    if (ED.tool === t && $('#penPop').classList.contains('show')) { closeFloating(); return; }
    ED.setTool(t); renderPenPop(); updatePenPreview(); requestAnimationFrame(() => $('#penPop').classList.add('show')); closeSheets(); syncNav();
  }
  function initTools() {
    $('#tSelect').onclick = () => { ED.setTool('select'); closeFloating(); };
    $('#tPen').onclick = () => toggleDrawTool('pen');
    $('#tShape').onclick = () => toggleDrawTool('shape');
    $('#tHand').onclick = () => { ED.setTool(ED.tool === 'hand' ? 'select' : 'hand'); closeFloating(); };
    const pp = $('#penPop');
    pp.addEventListener('click', e => {
      const c = e.target.closest('[data-col]'), sh = e.target.closest('[data-shape]');
      if (c) { if (ED.tool === 'pen') ED.pen.color = c.dataset.col; else ED.shapeOpt.color = c.dataset.col; ED.savePrefs(); renderPenPop(); updatePenPreview(); }
      const pre = e.target.closest('[data-penpre]');
      if (pre) {
        const k = pre.dataset.penpre;
        if (k === 'custom') penAdvOpen = true; else { ED.pen.set = Object.assign({}, INK.PRESETS[k]); if (k !== 'off') ED.pen.auto = true; }
        ED.pen.preset = k; ED.savePrefs(); renderPenPop(); updatePenPreview(); return;
      }
      if (sh) { ED.shapeOpt.kind = sh.dataset.shape; ED.savePrefs(); renderPenPop(); }
      const cs = e.target.closest('[data-colstudio]');
      if (cs) {
        const isPen = ED.tool === 'pen', start = isPen ? ED.pen.color : ED.shapeOpt.color;
        const set = c => { if (isPen) ED.pen.color = c; else ED.shapeOpt.color = c; };
        CS.open({ color: start, anchor: cs, title: T('pen.custom'), onInput: set, onApply: c => { set(c); ED.savePrefs(); renderPenPop(); }, onCancel: () => { set(start); } });
      }
    });
    pp.addEventListener('input', e => {
      if (e.target.dataset.pw !== undefined) { const v = parseFloat(e.target.value); if (isFinite(v)) { ED.pen.width = U.clamp(v, 1, 40); ED.savePrefs(); } }
      const k = e.target.dataset.inkset;
      if (k) {
        const v = parseFloat(e.target.value); if (!isFinite(v)) return;
        ED.pen.set = Object.assign({}, ED.pen.set, { [k]: U.clamp(v, 0, 100) }); ED.pen.preset = INK.presetOf(ED.pen.set); ED.savePrefs();
        const cur = ED.pen.preset; pp.querySelectorAll('[data-penpre]').forEach(b => { const on = b.dataset.penpre === cur; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
        updatePenPreview();
      }
    });
    pp.addEventListener('change', e => {
      const k = e.target.dataset.penopt; if (!k) return;
      ED.pen[k] = e.target.checked; ED.savePrefs(); updatePenPreview();
    });
    pp.addEventListener('toggle', e => { if (e.target.classList && e.target.classList.contains('ppAdv')) penAdvOpen = e.target.open; }, true);
  }

  /* ================= Top bar ================= */
  function initTop() {
    $('#bUndo').onclick = () => { ED.cancelMode(); DOC.undo(); };
    $('#bRedo').onclick = () => { ED.cancelMode(); DOC.redo(); };
    $('#bZoomIn').onclick = () => ED.zoomTo(ED.vp.z * 1.25); $('#bZoomOut').onclick = () => ED.zoomTo(ED.vp.z / 1.25);
    $('#bZoomLbl').onclick = () => ED.fit(0, true);
    $('#bExport').onclick = () => IO.exportDialog();
    $('#bSettings').onclick = () => IO.settings();
    $('#bMore').onclick = e => {
      const r = e.currentTarget.getBoundingClientRect();
      const m = isMobile();
      menu(r, [{ icon: 'file', label: T('menu.new'), run: () => STARTER.newDialog() }, { icon: 'folder', label: T('menu.projects'), k: 'Ctrl S', run: () => IO.projects() }, { icon: 'history', label: T('safe.history'), run: () => SAFE.open() }, { icon: 'upload', label: T('menu.upload'), run: () => $('#fUpload').click() }, 'sep',
      m ? { icon: 'fit', label: T('act.fit'), run: () => ED.fit(0, true) } : null, { icon: 'command', label: T('cmd.title'), k: 'Ctrl K', run: () => CMD.open() }, { icon: 'duplicates', label: T('menu.dedup'), run: () => DDUI.open() }, 'sep',
      { icon: 'palette', label: T('th.title'), run: () => THEME.open() }, { icon: 'settings', label: T('menu.settings'), run: () => IO.settings() }, 'sep',
      { icon: 'keyboard', label: T('help.title'), run: () => KEYS.open(m ? 'tips' : 'keys') }, { icon: 'info', label: T('menu.credits'), run: () => IO.credits() }]);
    };
    const pn = $('#projName');
    pn.value = IO.projectName();
    pn.addEventListener('change', () => IO.setProjectName(pn.value.trim()));
    pn.addEventListener('keydown', e => { if (e.key === 'Enter') pn.blur(); });
  }
  function syncTop() {
    $('#bUndo').disabled = !DOC.canUndo(); $('#bRedo').disabled = !DOC.canRedo();
    $('#bZoomLbl').textContent = Math.round(ED.vp.z * 100) + '%';
    [['tSelect', 'select'], ['tPen', 'pen'], ['tBrush', 'brush'], ['tErase', 'erase'], ['tSmudge', 'smudge'], ['tShape', 'shape'], ['tHand', 'hand']].forEach(([id, k]) => $('#' + id).classList.toggle('on', ED.tool === k));
  }
  let rq = 0;
  function refreshAll() {
    if (rq) return;
    rq = requestAnimationFrame(() => { rq = 0; R.sync(); renderInspector(); renderCtx(); renderModeBar(); syncTop(); syncNav(); STARTER.sync(); });
  }
  function relocalize() { renderLib(); inspKey = ''; renderInspector(true); renderCtx(); renderModeBar(); if ($('#penPop').classList.contains('show')) renderPenPop(); R.sync(); }
  function init() {
    document.documentElement.classList.toggle('touch', mq('(pointer:coarse)'));
    I18N.apply(); hydrateIcons();
    initLayout(); renderLib(); initLib(); initInspector(); initLayers(); initCtx(); initTools(); initTop(); MOTION.watch();
    document.addEventListener('keydown', e => {
      const t = e.target.closest && e.target.closest('[role=tablist] button'), d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!t || !d) return;
      const box = t.closest('[role=tablist]'), all = $$('button', box), i = (all.indexOf(t) + d + all.length) % all.length, id = box.id, cls = box.className;
      e.preventDefault(); all[i].click(); const now = id ? $('#' + id) : $(`#catNav .${cls.split(' ')[0]}`), n = now && $$('button', now)[i]; if (n) n.focus({ preventScroll: true });
    });
    I18N.on(relocalize);
    DOC.on(w => { refreshAll(); if ((w === 'commit' || w === 'sel' || w === 'all') && inspTab === 'layers') renderLayers(); });
    ED.on(w => {
      if (w === 'zoomstart') $('#ctx').classList.add('busy');
      else if (w === 'zooming') { const t = Math.round(ED.vp.z * 100) + '%', l = $('#bZoomLbl'); if (l.textContent !== t) l.textContent = t; }
      else if (w === 'zoom') { $('#ctx').classList.toggle('busy', ED.busy); $('#bZoomLbl').textContent = Math.round(ED.vp.z * 100) + '%'; $('#nFit').classList.toggle('show', !!ED.userZoomed); positionCtx(); }
      else if (w === 'overlay' || w === 'resize') positionCtx();
      else if (w === 'busy') $('#ctx').classList.add('busy');
      else if (w === 'idle') { $('#ctx').classList.remove('busy'); positionCtx(); refreshAll(); }
      else if (w === 'live') { if (inspTab === 'props') refreshValues(); }
      else if (w === 'mode' || w === 'tool' || w === 'opts') { inspKey = ''; refreshAll(); }
    });
  }
  return { brushMode, renderInspector, get tab() { return inspTab; }, checkDialog, init, refreshAll, closeFloating, floatingOpen: () => popOpen || $('#penPop').classList.contains('show'), contextMenu, menu, showInspector, showLib, isMobile, renderLib, inspectAsset, inspectItem, importFile };
})();
