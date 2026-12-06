/* ===== Duplicate check UI: library report + manual review, and the upload warning ===== */
const DDUI = (() => {
  const { esc } = U;
  const nameOf = id => { const m = AS.meta(id); return m ? AS.label(m) : id; };
  const srcOf = id => { const m = AS.meta(id); if (!m) return ''; const s = m.src === 'mine' ? T('type.upload') : m.src === 'noto' ? 'Noto Emoji' : 'Twemoji'; return m.cats.includes('legacy') ? s + ' · ' + T('dd.legacy') : m.kind ? s + ' · ' + T('dd.part') : s; };
  const pv = id => { try { return R.assetPreview(id); } catch (e) { return ''; } };
  const kindLabel = r => r.kind === 'exact' ? T('dd.kind.exact') : r.kind === 'visual' ? T('dd.kind.visual') : T('dd.kind.similar', { p: r.score });
  function pairHTML(r) {
    const canMerge = AS.isUpload(r.a) || AS.isUpload(r.b) || true;
    return `<div class="ddPair" data-pair="${esc(r.key)}" data-a="${esc(r.a)}" data-b="${esc(r.b)}">
      ${pv(r.a)}<div class="nm">${esc(nameOf(r.a))}<small>${esc(srcOf(r.a))}</small></div>
      ${pv(r.b)}<div class="nm">${esc(nameOf(r.b))}<small>${esc(srcOf(r.b))}</small></div>
      <div class="acts"><span class="kind">${esc(kindLabel(r))}</span>
        <button class="btn solid tiny" data-dd="keep">${esc(T('dd.keepBoth'))}</button>
        ${canMerge ? `<button class="btn solid tiny" data-dd="keepA">${esc(T('dd.keepLeft'))}</button><button class="btn solid tiny" data-dd="keepB">${esc(T('dd.keepRight'))}</button>` : ''}</div></div>`;
  }
  let last = null;
  async function open() {
    IO.openModal(`<h3>${esc(T('dd.title'))}<button class="btn sq" data-close aria-label="${esc(T('common.close'))}">${icon('x')}</button></h3>
      <p class="note">${esc(T('dd.scanning', { n: AS.allMetas().length }))}</p><div class="ddProg"><i id="ddProg"></i></div>`, b => b.onclick = ev => { if (ev.target.closest('[data-close]')) IO.closeModal(); });
    const t0 = performance.now();
    let res;
    try { res = await DEDUP.scan(p => { const el = document.getElementById('ddProg'); if (el) el.style.width = Math.round(p * 100) + '%'; }); }
    catch (e) { IO.closeModal(); U.toast(T('dd.fail')); console.error(e); return; }
    last = res; render(res, Math.round(performance.now() - t0));
  }
  function render(res, ms) {
    const r = res.report, b = res.build || {};
    const stat = (n, k) => `<div class="ddStat"><b>${n}</b><span>${esc(T(k))}</span></div>`;
    const merges = DEDUP.userMerges();
    IO.openModal(`<h3>${esc(T('dd.title'))}<button class="btn sq" data-close aria-label="${esc(T('common.close'))}">${icon('x')}</button></h3>
      <div class="ddStats">${stat(r.scanned, 'dd.scanned')}${stat((b.exact || 0) + r.exact, 'dd.exact')}${stat((b.visual || 0) + r.visual, 'dd.visual')}${stat(r.removed, 'dd.removed')}${stat(r.review, 'dd.review')}</div>
      <p class="note">${esc(T('dd.summary', { v: (b.variations || 0) + r.variations, d: b.when || '—', ms }))}</p>
      <p class="note">${esc(T('dd.note'))}</p>
      <div class="lbl2" style="margin:12px 0 6px">${esc(T('dd.reviewTitle', { n: res.review.length }))}</div>
      <div class="ddList" id="ddList">${res.review.length ? res.review.slice(0, 120).map(pairHTML).join('') : `<p class="note">${esc(T('dd.reviewEmpty'))}</p>`}</div>
      ${res.review.length > 120 ? `<p class="note">${esc(T('dd.more', { n: res.review.length - 120 }))}</p>` : ''}
      ${Object.keys(merges).length ? `<div class="lbl2" style="margin:12px 0 6px">${esc(T('dd.userMerges'))}</div><div class="ddList">${Object.entries(merges).map(([d, k]) => `<div class="ddPair">${pv(k)}<div class="nm">${esc(nameOf(k))}<small>${esc(T('dd.mergedFrom', { n: d }))}</small></div><div class="acts"><button class="btn solid tiny" data-unmerge="${esc(d)}">${esc(T('dd.unmerge'))}</button></div></div>`).join('')}</div>` : ''}
      <div class="mrow" style="justify-content:flex-end;margin:16px 0 0"><button class="btn solid" id="ddRescan">${icon('reset')}<span class="lbl">${esc(T('dd.rescan'))}</span></button><button class="btn primary" data-close>${esc(T('common.close'))}</button></div>`, box => {
      box.classList.add('wide');
      box.onclick = ev => {
        if (ev.target.closest('[data-close]')) { IO.closeModal(); return; }
        if (ev.target.closest('#ddRescan')) { open(); return; }
        const um = ev.target.closest('[data-unmerge]'); if (um) { DEDUP.unmerge(um.dataset.unmerge); UI.renderLib(); U.toast(T('dd.unmerged')); open(); return; }
        const a = ev.target.closest('[data-dd]'); if (!a) return;
        const row = a.closest('[data-pair]'), A = row.dataset.a, B = row.dataset.b;
        if (a.dataset.dd === 'keep') { DEDUP.decide(A, B, 'keep'); U.toast(T('dd.kept')); }
        else { const [keep, drop] = a.dataset.dd === 'keepA' ? [A, B] : [B, A]; DEDUP.merge(keep, drop); UI.renderLib(); U.toast(T('dd.merged', { n: nameOf(keep) })); }
        row.remove();
        if (last) { last.review = last.review.filter(x => x.key !== row.dataset.pair); }
      };
    });
  }
  // shown inside the upload inspection dialog
  async function uploadCheck(o, host) {
    if (!host) return;
    host.innerHTML = `<div class="note">${esc(T('dd.upChecking'))}</div>`;
    let r; try { r = await DEDUP.check(o.vb, o.s); } catch (e) { host.innerHTML = ''; return; }
    o.sig = r.sig;
    if (!r.matches.length) { host.innerHTML = `<div class="note okN">${icon('check')} ${esc(T('dd.upUnique'))}</div>`; hydrateIcons(host); return; }
    const exact = r.matches.some(m => m.kind === 'exact');
    host.innerHTML = `<div class="dupWarn"><b>${esc(T(exact ? 'dd.upExact' : 'dd.upSimilar'))}</b>${r.matches.slice(0, 3).map(m => `<div class="ddPair">${pv(m.id)}<div class="nm">${esc(nameOf(m.id))}<small>${esc(srcOf(m.id))} · ${esc(kindLabel(m))}</small></div><div class="acts"><button class="btn solid tiny" data-useexisting="${esc(m.id)}">${esc(T('dd.useExisting'))}</button></div></div>`).join('')}<span>${esc(T('dd.upNote'))}</span></div>`;
  }
  return { open, uploadCheck };
})();
