/* ===== Starter: templates, the face dice, and the tray shown on an empty artboard =====
   Face parts sit where FACE says they belong; worn things (crown, bow, sparkles) use its anchor points. */
const STARTER = (() => {
  const { $, esc } = U;
  // one entry per piece: [ref, colours?] · worn things may bring their own spot: [ref, colours, [x, y, width, turn]] in face space
  const base = (hex, c) => ['np-base-' + (hex || '1f600'), c ? FACE.skin(c) : {}];
  const e = h => ['np-eyes-' + h], w = h => ['np-brows-' + h], m = h => ['np-mouth-' + h], ck = (h = '1f60a') => ['np-cheeks-' + h], x = id => ['np-' + id], on = (h, spot) => ['na-' + h, {}, spot];
  const TPL = [
    ['cool', [base(), m('1f60f'), x('wear-1f60e')]],
    ['cat', [base('1f63a'), m('1f63a'), e('1f63a'), on('1f451', [64, 11, 50])]],
    ['love', [base('', '#ff9ec7'), ck(), m('1f60d'), e('1f60d'), on('1f380')]],
    ['star', [base(), m('1f600'), e('1f929'), on('2728', [113, 13, 34])]],
    ['sad', [base('', '#86cbff'), m('1f97a'), e('1f979'), w('1f629')]],
    ['angry', [base('1f621'), m('1f625'), e('1f621'), on('1f4a2')]],
    ['cowboy', [base(), m('1f601'), e('1f609'), x('wear-1f920')]],
    ['dizzy', [base('1f922'), m('1f974'), e('1f635-200d-1f4ab')]],
    ['party', [base('', '#d3a2f5'), ck('1f63d'), m('1f61b'), e('1f606'), x('extra-1f973-1'), x('wear-1f973')]],
    ['nerd', [base(), m('1f642'), e('1f600'), x('wear-1f913'), on('1f393')]],
    ['sleepy', [base('', '#a7a4ff'), m('1f634'), e('1f62a'), x('extra-1f634')]],
    ['flower', [base('', '#ffe9a3'), ck(), m('263a'), e('1f604'), on('1f338')]]
  ];
  const has = ref => !!AS.get(ref);
  function build(parts) {
    const F = FACE.home(), out = [];
    parts.forEach(([ref, colors, spot]) => {
      const mt = AS.meta(ref); if (!mt || !AS.get(ref)) return;
      const s = spot || (!mt.kind && FACE.WORN[mt.e]), b = mt.kind ? FACE.boxOf(ref) : s && FACE.wornBox(ref, s); if (!b) return;
      const it = FACE.itemAt(ref, b, F, colors); FACE.BEHIND.has(ref) ? out.unshift(it) : out.push(it);
    });
    // a tall hat must not leave the artboard: the whole set shrinks and moves together
    const q = out.flatMap(i => TF.visualPoints(i)), lim = f => (g => Math[g](...q.map(p => p[f])));
    const x0 = lim(0)('min'), x1 = lim(0)('max'), y0 = lim(1)('min'), y1 = lim(1)('max'), P = 14, k = Math.min(1, (DOC.W - 2 * P) / (x1 - x0), (DOC.H - 2 * P) / (y1 - y0));
    const keep = (a, b, size) => a < P ? P - a : b > size - P ? size - P - b : 0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const dx = keep(cx + (x0 - cx) * k, cx + (x1 - cx) * k, DOC.W), dy = keep(cy + (y0 - cy) * k, cy + (y1 - cy) * k, DOC.H);
    if (k < 1 || dx || dy) out.forEach(i => { i.x = cx + (i.x - cx) * k + dx; i.y = cy + (i.y - cy) * k + dy; i.w *= k; i.h *= k; });
    return out;
  }
  const preview = parts => `<svg viewBox="0 0 ${DOC.W} ${DOC.H}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${build(parts).map(i => R.full(i, 'st')).join('')}</svg>`;

  /* ---- dice ---- */
  const EYES = '1f600 1f603 1f604 1f606 1f602 1f609 1f60d 1f929 1f61c 1f92a 1f911 1f910 1f928 1f611 1f60f 1f644 1f635 1f635-200d-1f4ab 1f92f 1f633 1faea 1f97a 1f979 1f62d 1f623 1f61e 1f629 1f62b 1f971 1f621 1f620 1f624 1fae9 1f62a 1f62e-200d-1f4a8 1f924'.split(' ');
  const MOUTH = '1f600 1f601 1f642 1f609 1f60d 1f618 263a 1f60b 1f61b 1f92a 1f911 1f60e 1f910 1f610 1f60f 1f612 1f62c 1fae8 1f60c 1f634 1fae9 1f927 1f974 1f635-200d-1f4ab 1f615 1fae4 2639 1f62e 1f632 1f97a 1f626 1f625 1f616 1f629 1f92c 1f92e'.split(' ');
  const BROWS = '1f602 1f61a 1f60f 1f612 1f62f 1f614 1f924 1f922 1f975 1f974 1f9d0 1f629 1f624 1f62b'.split(' ');
  const HEADS = ['1f63a', '1f436', '1f43b', '1f43c', '1f438', '1f430', '1f98a', '1f437', '1f42d', '1f439', '1f428', '1f42f', '1f431']; // animals keep their own eyes and mouth
  const TOPS = ['1f451', '1f3a9', '1f393', '1f380', '1f338', '1f33a'], FX = ['2728', '1f4a2', '2764', '2b50', '1f4af', '1f4ab'];
  const WEAR = ['wear-1f920', 'wear-1f973', 'wear-1f607', 'extra-1f634', 'extra-1f973-1', 'extra-1f970', 'tears-1f605'];
  const pick = l => l[Math.floor(Math.random() * l.length)];
  let lastRoll = [];
  // parts keep their own places, so two that would touch are never drawn together
  const gap = (hi, lo, d) => { const a = FACE.boxOf(hi), b = FACE.boxOf(lo); return !!a && !!b && a.cy + a.h / 2 + d <= b.cy - b.h / 2; };
  function rollParts() {
    if (Math.random() < .16) {
      const h = pick(HEADS.filter(k => has('np-eyes-' + k) || k === '1f42d' || k === '1f436')), own = k => has('np-eyes-' + k) ? k : '1f43b';
      const parts = [base(h), m(h), e(own(h))]; if (Math.random() < .5) parts.push(on(pick(['1f380', '1f338', '2728', '1f4a2', '2764']))); return parts;
    }
    let eyes, mouth, n = 0;
    do { eyes = pick(EYES); mouth = pick(MOUTH); } while (n++ < 60 && (lastRoll.includes(eyes) || lastRoll.includes(mouth) || !gap('np-eyes-' + eyes, 'np-mouth-' + mouth, 2)));
    lastRoll = [eyes, mouth];
    const c = pick(FACE.SKINS.slice(0, 9).concat(null, null)), kind = Math.random(), b0 = kind < .08 ? base('1f621') : kind < .14 ? base('1f922') : kind < .2 ? base('1f628') : base('', c), parts = [b0];
    if (Math.random() < .3) parts.push(ck());
    parts.push(m(mouth), e(eyes));
    if (Math.random() < .35) { const b = pick(BROWS); if (gap('np-brows-' + b, 'np-eyes-' + eyes, -1)) parts.push(w(b)); }
    const r = Math.random();
    if (r < .3) parts.push(on(pick(TOPS))); else if (r < .5) parts.push(on(pick(FX))); else if (r < .72) parts.push(x(pick(WEAR))); else if (r < .8) parts[parts.findIndex(p => p[0].includes('-eyes-'))] = x(pick(['wear-1f60e', 'wear-1f978']));
    return parts;
  }

  /* ---- put a set on the artboard; hand-made work is only replaced with an Undo offer ---- */
  let mark = '';
  const snap = () => JSON.stringify(DOC.items);
  function put(parts, name) {
    ED.cancelMode(); if (ED.tool !== 'select') ED.setTool('select');
    const edited = DOC.items.length && snap() !== mark, list = build(parts); if (!list.length) return;
    if (edited) SAFE.backup('replace');
    DOC.setItems(list, true); mark = snap();
    if (edited) U.toast(T('st.replaced'), 6000, { label: T('top.undo'), run: () => DOC.undo() });
    if (name != null) IO.setProjectName(name);
  }
  let turn = 0;
  function roll() {
    turn++; document.querySelectorAll('.dice .icon').forEach(i => { i.style.transition = 'rotate .6s var(--ease)'; i.style.rotate = turn * 180 + 'deg'; });
    put(rollParts());
  }
  const useTpl = id => { const t = TPL.find(k => k[0] === id); if (t) put(t[1], T('tpl.' + id)); };
  let tiles = '';
  const tilesHTML = () => tiles || (tiles = TPL.map(([id, p]) => `<button class="tpl" data-tpl="${id}">${preview(p)}<span>${esc(T('tpl.' + id))}</span></button>`).join(''));

  /* ---- tray on the empty artboard ---- */
  function render() {
    $('#starter').innerHTML = `<div class="stHead"><b>${esc(T('st.title'))}</b><button class="btn primary dice" data-roll>${icon('dice')}<span class="lbl">${esc(T('dice.go'))}</span></button></div><div class="stRow">${tilesHTML()}</div>`;
  }
  let shown = null;
  function sync() {
    const want = !DOC.items.length && ED.tool === 'select'; if (want === shown) return;
    const el = $('#starter'), first = shown === null; shown = want;
    if (want) { if (!el.firstChild) render(); el.hidden = false; requestAnimationFrame(() => { if (shown) el.classList.add('show'); }); }
    else { el.classList.remove('show'); setTimeout(() => { if (!shown) el.hidden = true; }, 260); }
    if (!first && !ED.userZoomed) ED.fit(ED.cover || 0, true);
  }
  const height = () => shown ? $('#starter').offsetHeight + 8 : 0;
  function newDialog() {
    IO.openModal(`<h3>${esc(T('io.newTitle'))}<button class="btn sq" data-close aria-label="${esc(T('common.close'))}">${icon('x')}</button></h3>
      <div class="spBtns" style="margin-bottom:14px"><button class="btn solid" data-blank>${icon('file')}<span class="lbl">${esc(T('st.blank'))}</span></button><button class="btn primary dice" data-roll>${icon('dice')}<span class="lbl">${esc(T('dice.go'))}</span></button></div>
      <div class="tplGrid">${tilesHTML()}</div><p class="note">${esc(T('st.newNote'))}</p>`, b => {
      b.onclick = ev => {
        if (ev.target.closest('[data-close]')) return IO.closeModal();
        const t = ev.target.closest('[data-tpl]'), r = ev.target.closest('[data-roll]'), k = ev.target.closest('[data-blank]'); if (!t && !r && !k) return;
        IO.closeModal(); if (DOC.items.length) SAFE.backup('replace'); IO.detach(); mark = snap();
        if (k) { ED.cancelMode(); DOC.setItems([], true); IO.setProjectName('', true); } else if (t) useTpl(t.dataset.tpl); else roll();
        ED.fit(0, true);
      };
    });
  }
  function init() {
    $('#starter').addEventListener('click', ev => { const t = ev.target.closest('[data-tpl]'); if (t) useTpl(t.dataset.tpl); else if (ev.target.closest('[data-roll]')) roll(); });
    $('#tDice').onclick = roll; $('#nDice').onclick = roll;
    I18N.on(() => { tiles = ''; if (shown) render(); });
  }
  return { init, sync, height, roll, rollParts, useTpl, newDialog, build, TPL, EYES, MOUTH, BROWS, HEADS };
})();
