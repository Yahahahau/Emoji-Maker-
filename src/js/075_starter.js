/* ===== Starter: templates, the face dice, and the tray shown on an empty artboard =====
   Face parts keep their original position inside a 36×36 emoji, so any eyes fit any mouth. */
const STARTER = (() => {
  const { $, esc } = U;
  const S = 390 / 36, OX = 256 - 195, OY = 256 - 195 + 14;
  // [ref, colours?] for a face part · [ref, x, y, width, rotation?, colours?] for anything placed freely
  const Y = '#ffcc4d', skin = c => ({ [Y]: c });
  const B = 'part-base-5c7494af7e', CAT = 'part-base-94bba7af52';
  const e = id => ['part-eyes-' + id], m = id => ['part-mouth-' + id], x = id => ['part-extra-' + id];
  const TPL = [
    ['cool', [[B], m('ca778a57ee'), x('e5caa6faa7')]],
    ['cat', [[CAT], e('80e4cf9d0a'), m('4bf3c1df25'), ['tw-1f451', 256, 72, 150]]],
    ['love', [[B, skin('#ff9ec7')], e('b813a78b0f'), m('e12f01d0f9'), ['tw-1f380', 408, 104, 130, 18]]],
    ['star', [[B], e('3e9147db18'), m('cbd407fc13'), ['tw-2728', 420, 100, 120]]],
    ['sad', [[B, skin('#8fd0ff')], e('4074f690dc'), m('38c6fd9bee')]],
    ['angry', [[B, skin('#ff6a57')], e('1bee7834c5'), x('e9de33669e'), ['tw-1f4a2', 414, 104, 118]]],
    ['cowboy', [[B], e('560bcb0b7d'), m('86784cd531'), ['part-extra-b5985ed7b0', 256, 96, 400]]],
    ['dizzy', [[B, skin('#a5e26d')], e('fefe5bc637'), m('a918f2be37')]],
    ['party', [[B, skin('#c5a3ff')], e('da360a79ed'), m('68066e754b'), ['tw-1f3a9', 330, 74, 170, 16]]],
    ['nerd', [[B], x('fc4c5650e4'), m('c09391d933'), ['tw-1f393', 256, 78, 220]]],
    ['sleepy', [[B, skin('#b9b4ff')], e('2b4394d0f2'), m('206bbe344f'), ['part-top-650847986c', 398, 96, 170]]],
    ['flower', [[B, skin('#ffd9a0')], e('edd6dc97e2'), m('a89b4a11e1'), ['tw-1f338', 392, 112, 130]]]
  ];
  const has = ref => !!AS.get(ref);
  function build(parts) {
    const out = [];
    parts.forEach(p => {
      const a = AS.get(p[0]); if (!a) return;
      const vb = a.vb.split(/[\s,]+/).map(Number);
      if (typeof p[1] === 'number') { const w = p[3], h = w * vb[3] / vb[2]; out.push(DOC.make({ ref: p[0], x: p[1], y: p[2], w, h, rot: p[4] || 0, colors: Object.assign({}, p[5]) })); }
      else out.push(DOC.make({ ref: p[0], x: OX + (vb[0] + vb[2] / 2) * S, y: OY + (vb[1] + vb[3] / 2) * S, w: vb[2] * S, h: vb[3] * S, colors: Object.assign({}, p[1]) }));
    });
    return out;
  }
  const preview = parts => `<svg viewBox="0 0 ${DOC.W} ${DOC.H}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${build(parts).map(i => R.full(i, 'st')).join('')}</svg>`;

  /* ---- dice ---- */
  const EYES = 'b68fff686f 95a9d8c472 454484d0bc da360a79ed 58cdb33fc7 560bcb0b7d edd6dc97e2 b813a78b0f 3e9147db18 58bfcfaa91 7a715481cb 3ef2d0fd69 63be75fba8 a88c5b9a00 a84977e0ba db99634bd0 5a7445f373 fefe5bc637 4e58560873 f6aa529f45 036b5931ec 4074f690dc af20691f3b 1bee7834c5 19434e1410 2b4394d0f2 678b599f06'.split(' ');
  const MOUTH = 'ca778a57ee 467aec9528 a89b4a11e1 86784cd531 e12f01d0f9 6bc2644e35 22196fcbb8 68066e754b d83abbb053 948282f32c 3e5b7297f9 a918f2be37 206bbe344f c09391d933 c3763dc5d8 c0e693ed90 4045927489 38c6fd9bee 258b40342c 3023defe4f'.split(' ');
  const SKIN = [Y, Y, Y, '#ff9ec7', '#8fd0ff', '#a5e26d', '#c5a3ff', '#ff9a5c', '#ff7d7d', '#7fe0cf', '#ffe48a', '#d9dce6'];
  const TOPS = [['tw-1f451', 256, 72, 160], ['tw-1f3a9', 256, 62, 180], ['tw-1f393', 256, 74, 220], ['part-extra-b5985ed7b0', 256, 96, 400], ['tw-1f380', 396, 104, 130, 18], ['tw-1f338', 392, 110, 124]];
  const FX = [['tw-2728', 424, 98, 112], ['tw-1f4a2', 414, 104, 112], ['tw-2764', 420, 108, 96, 12], ['part-top-650847986c', 400, 96, 160], ['tw-1f4a6', 428, 150, 104], ['tw-2b50', 92, 108, 88, -14], ['tw-1f4af', 420, 420, 118], ['tw-1f525', 256, 60, 150]];
  const pick = l => l[Math.floor(Math.random() * l.length)];
  let lastRoll = [];
  function rollParts() {
    let eyes, mouth; const ok = (pre, id) => has(pre + id);
    do { eyes = pick(EYES); } while (lastRoll.includes(eyes) || !ok('part-eyes-', eyes));
    do { mouth = pick(MOUTH); } while (lastRoll.includes(mouth) || !ok('part-mouth-', mouth));
    lastRoll = [eyes, mouth];
    const parts = [[B, skin(pick(SKIN))], e(eyes), m(mouth)], r = Math.random();
    if (r < .4) parts.push(pick(TOPS)); else if (r < .75) parts.push(pick(FX)); else if (r < .84) parts[1] = x('e5caa6faa7');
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
  return { init, sync, height, roll, useTpl, newDialog, build, TPL, EYES, MOUTH, TOPS, FX };
})();
