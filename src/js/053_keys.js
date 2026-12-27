/* ===== Keyboard: one place for how shortcuts are read, written and listed =====
   Written the way the device writes them (⇧⌘Z on Mac and iPad, Ctrl+Shift+Z elsewhere) and shown in menus only when a
   keyboard is really there: a mouse device, or after the first shortcut-like key press on a tablet. */
const KEYS = (() => {
  const { esc } = U, root = document.documentElement;
  const mac = /Mac|iPhone|iPad|iPod/.test(navigator.platform || '') || /Mac OS|iPhone|iPad/.test(navigator.userAgent);
  const SYM = mac ? { Ctrl: '⌘', Shift: '⇧', Alt: '⌥', Del: '⌫', Enter: '↩', Esc: 'esc', Space: 'space' } : {};
  const ARW = { Left: '←', Right: '→', Up: '↑', Down: '↓' };
  const one = k => SYM[k] || ARW[k] || k;
  const split = c => { const p = c.split(' '); if (!mac) return p; const o = { Alt: 0, Shift: 1, Ctrl: 2 }; return p.map((k, i) => [k in o ? o[k] : 9 + i, k]).sort((a, b) => a[0] - b[0]).map(x => x[1]); };
  const text = c => split(c).map(one).join(mac ? '' : '+');
  const word = k => ({ drag: T('key.w.drag'), click: T('key.w.click'), dbl: T('key.w.dbl') }[k]);
  const caps = c => `<span class="keys" data-combo="${esc(c)}">${split(c).map(k => word(k) ? `<span>${esc(word(k))}</span>` : `<kbd>${esc(one(k))}</kbd>`).join('')}</span>`;

  // the Latin key for an event, also when a Thai (or other non-Latin) layout is active, and without Shift's own symbol
  const CODE = { Digit0: '0', Equal: '=', Minus: '-', BracketLeft: '[', BracketRight: ']' };
  function of(e) {
    const c = e.code || '';
    if (CODE[c] && (e.key === '{' || e.key === '}' || e.key.charCodeAt(0) > 126)) return CODE[c];
    if (/^Key[A-Z]$/.test(c) && !/^[a-z]$/i.test(e.key)) return c.slice(3).toLowerCase();
    return e.key.toLowerCase();
  }
  const fine = matchMedia('(hover:hover) and (pointer:fine)');
  const seen = () => root.classList.add('kb');
  if (fine.matches) seen();
  addEventListener('keydown', e => { const t = (e.target.tagName || '').toLowerCase(); if (e.metaKey || e.ctrlKey || e.altKey || (t !== 'input' && t !== 'textarea' && e.key !== 'Unidentified')) seen(); }, true);

  const GROUPS = () => [
    ['keys.g.tools', [['tool.select', 'V'], ['tool.brush', 'B'], ['tool.erase', 'X'], ['tool.smudge', 'U'], ['keys.brushSize', '[|]'], ['tool.pen', 'P'], ['tool.shape', 'S'], ['tool.hand', 'H'], ['dice.go', 'R']]],
    ['keys.g.edit', [['top.undo', 'Ctrl Z'], ['top.redo', 'Ctrl Shift Z'], ['act.copy', 'Ctrl C'], ['keys.cut', 'Ctrl X'], ['act.paste', 'Ctrl V'], ['act.dup', 'Ctrl D'], ['act.delete', 'Del'], ['act.selectAll', 'Ctrl A']]],
    ['keys.g.arrange', [['act.group', 'Ctrl G'], ['act.ungroup', 'Ctrl Shift G'], ['act.merge', 'Ctrl E'], ['ar.fwd', ']'], ['ar.back', '['], ['ar.top', 'Shift ]'], ['ar.bottom', 'Shift ['], ['act.flipH', 'Shift H'], ['act.flipV', 'Shift V']]],
    ['keys.g.move', [['keys.nudge', 'Left|Right|Up|Down'], ['keys.nudge10', 'Shift Left|Right|Up|Down'], ['keys.noSnap', 'Alt drag'], ['keys.deep', 'Ctrl click'], ['keys.enter', 'dbl']]],
    ['keys.g.modes', [['mode.free', 'T'], ['mode.skew', 'K'], ['mode.warp', 'W'], ['mode.persp', 'E'], ['mode.nodes', 'A'], ['keys.pivot', 'O'], ['common.apply', 'Enter'], ['keys.back', 'Esc']]],
    ['keys.g.view', [['act.fit', '0'], ['menu.zoomIn', '+'], ['menu.zoomOut', '−'], ['set.grid', 'G'], ['keys.pan', 'Space drag'], ['cmd.title', 'Ctrl K'], ['menu.projects', 'Ctrl S']]]
  ];
  const row = ([l, c]) => { const [first, ...rest] = c.split('|'); return `<li><span>${esc(T(l).replace(/…$/, ''))}</span>${rest.length ? `<span class="keys" data-combo="${esc(first)}">${split(first).map(k => `<kbd>${esc(one(k))}</kbd>`).join('')}${rest.map(k => `<kbd>${one(k)}</kbd>`).join('')}</span>` : caps(c)}</li>`; };
  const TIPS = [['library', 1], ['transform', 2], ['pivot', 3], ['split', 4], ['group', 5], ['hand', 6], ['warp', 7]];
  function open(tab = 'keys') {
    const pane = t => t === 'keys'
      ? `${root.classList.contains('kb') ? '' : `<p class="note keysNote">${icon('keyboard')}<span>${esc(T('keys.touch'))}</span></p>`}<div class="keysGrid">${GROUPS().map(([g, l]) => `<section><h4>${esc(T(g))}</h4><ul>${l.map(row).join('')}</ul></section>`).join('')}</div>`
      : `<ul class="tipList">${TIPS.map(([i, n]) => `<li>${icon(i)}<span>${esc(T('tip.' + n))}</span></li>`).join('')}</ul>`;
    IO.openModal(`<h3>${esc(T('help.title'))}<button class="btn sq" data-close aria-label="${esc(T('common.close'))}">${icon('x')}</button></h3>
      <div class="seg helpTabs" id="helpTabs" role="tablist">${[['keys', 'menu.shortcuts'], ['tips', 'sec.tips']].map(([k, l]) => `<button role="tab" aria-selected="${tab === k}" class="${tab === k ? 'on' : ''}" data-help="${k}">${esc(T(l))}</button>`).join('')}</div><div id="helpPane" role="tabpanel">${pane(tab)}</div>`, b => {
      b.classList.add('wide', 'xwide');
      b.onclick = e => {
        if (e.target.closest('[data-close]')) return IO.closeModal();
        const h = e.target.closest('[data-help]'); if (!h) return; tab = h.dataset.help;
        b.querySelectorAll('[data-help]').forEach(x => { x.classList.toggle('on', x === h); x.setAttribute('aria-selected', x === h); }); b.querySelector('#helpPane').innerHTML = pane(tab);
      };
      // press a shortcut while the list is open and its row lights up
      const hit = e => {
        if (!b.querySelector('.keysGrid')) { if (!document.getElementById('helpPane')) removeEventListener('keydown', hit); return; }
        const n = { arrowleft: 'Left', arrowright: 'Right', arrowup: 'Up', arrowdown: 'Down', delete: 'Del', backspace: 'Del', enter: 'Enter', '=': '+', '-': '−' }, k = of(e); if (['shift', 'control', 'meta', 'alt', 'escape', 'tab'].includes(k)) return;
        const key = n[k] || k.toUpperCase(), c = [(e.ctrlKey || e.metaKey) && 'Ctrl', e.shiftKey && key !== '+' && 'Shift', key.length > 1 && /Left|Right|Up|Down/.test(key) ? 'Left' : key].filter(Boolean).join(' ');
        const m = [...b.querySelectorAll('[data-combo]')].find(x => x.dataset.combo === c); if (!m) return; if (k !== 'enter') e.preventDefault();
        const li = m.closest('li'); li.classList.remove('hit'); void li.offsetWidth; li.classList.add('hit'); li.scrollIntoView({ block: 'nearest' });
      };
      addEventListener('keydown', hit);
    });
  }
  return { mac, text, caps, of, open };
})();
