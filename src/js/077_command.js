/* ===== Command search: every action in one list, typed or tapped (Ctrl/⌘ K) ===== */
const CMD = (() => {
  const { $, esc } = U;
  const click = id => () => $(id).click();
  const all = () => {
    const has = DOC.items.length > 0, sel = DOC.sel.length > 0;
    return [
      ['dice', T('dice.go'), 'R', () => STARTER.roll(), true], ['file', T('menu.new'), '', () => STARTER.newDialog(), true],
      ['folder', T('menu.projects'), 'Ctrl S', () => IO.projects(), true], ['history', T('safe.history'), '', () => SAFE.open(), true],
      ['export', T('top.export'), '', () => IO.exportDialog(), has], ['palette', T('th.title'), '', () => THEME.open(), true],
      ['upload', T('menu.upload'), '', click('#fUpload'), true], ['library', T('act.openLib'), '', () => UI.showLib(), true],
      ['layers', T('insp.layers'), '', () => UI.showInspector('layers'), true], ['sliders', T('act.openInspector'), '', () => UI.showInspector('props'), true],
      ['brush', T('tool.brush'), 'B', () => ED.setTool('brush'), true], ['eraser', T('tool.erase'), 'X', () => ED.setTool('erase'), true], ['smudge', T('tool.smudge'), 'U', () => ED.setTool('smudge'), true], ['studio', T('br.studio'), '', () => { if (!PAINT.isTool(ED.tool)) STUDIO.enter(); UI.showInspector('brush'); }, true], ['brushPlus', T('pt.newLayer'), '', () => PAINT.addLayer(), true], ['folder', T('br.import'), '', () => STUDIO.importDialog(), true],
      ['pen', T('tool.pen'), 'P', click('#tPen'), true], ['shapes', T('tool.shape'), 'S', click('#tShape'), true],
      ['fit', T('act.fit'), '0', () => ED.fit(0, true), true], ['grid', T(ED.opts.grid ? 'act.gridHide' : 'act.gridShow'), 'G', () => ED.setOpt('grid', !ED.opts.grid), true],
      ['undo', T('top.undo'), 'Ctrl Z', () => DOC.undo(), DOC.canUndo()], ['redo', T('top.redo'), 'Ctrl Shift Z', () => DOC.redo(), DOC.canRedo()],
      ['cursor', T('act.selectAll'), 'Ctrl A', () => DOC.selectAll(), has], ['copy', T('act.dup'), 'Ctrl D', () => DOC.duplicate(), sel],
      ['flipH', T('act.flipH'), 'Shift H', () => DOC.flip('h'), sel], ['flipV', T('act.flipV'), 'Shift V', () => DOC.flip('v'), sel],
      ['rotate', T('act.rot90'), '', () => AL.rotateBy(90), sel], ['target', T('al.center'), '', () => AL.place('mc', 0), sel],
      ['front', T('ar.top'), 'Shift ]', () => DOC.reorder('top'), sel], ['back', T('ar.bottom'), 'Shift [', () => DOC.reorder('bottom'), sel],
      ['group', T('act.group'), 'Ctrl G', () => DOC.group(), sel], ['trash', T('act.delete'), 'Del', () => DOC.remove(), sel],
      ['keyboard', T('help.title'), '', () => KEYS.open(), true], ['settings', T('menu.settings'), '', () => IO.settings(), true], ['info', T('menu.credits'), '', () => IO.credits(), true]
    ].map(([i, l, k, run, on]) => ({ i, l, k, run, on }));
  };
  function open() {
    let cmds = all(), q = '', at = 0;
    const view = () => { const w = q.toLowerCase().split(/\s+/).filter(Boolean); return cmds.filter(c => w.every(s => c.l.toLowerCase().includes(s))).sort((a, b) => b.on - a.on); };
    const draw = () => { const l = view(); at = U.clamp(at, 0, Math.max(0, l.length - 1)); $('#cmdList').innerHTML = l.map((c, n) => `<button class="mi ${n === at ? 'cur' : ''}" data-c="${cmds.indexOf(c)}" ${c.on ? '' : 'disabled'}>${icon(c.i)}<span>${esc(c.l)}</span>${c.k ? `<span class="k">${esc(KEYS.text(c.k))}</span>` : ''}</button>`).join('') || `<div class="empty">${esc(T('cmd.none'))}</div>`; };
    const run = c => { if (!c || !c.on) return; IO.closeModal(); setTimeout(c.run, 30); };
    IO.openModal(`<h3>${esc(T('cmd.title'))}<button class="btn sq" data-close aria-label="${esc(T('common.close'))}">${icon('x')}</button></h3><label class="search" style="margin:0 0 10px">${icon('search')}<input id="cmdQ" type="search" autocomplete="off" placeholder="${esc(T('cmd.ph'))}" aria-label="${esc(T('cmd.ph'))}"></label><div id="cmdList" class="cmdList"></div>`, b => {
      const inp = $('#cmdQ'); draw();
      if (!matchMedia('(pointer:coarse)').matches) inp.focus({ preventScroll: true });
      inp.oninput = () => { q = inp.value; at = 0; draw(); };
      inp.onkeydown = e => { const l = view(); if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); at = U.clamp(at + (e.key === 'ArrowDown' ? 1 : -1), 0, l.length - 1); draw(); const c = $('#cmdList .cur'); c && c.scrollIntoView({ block: 'nearest' }); } if (e.key === 'Enter') { e.preventDefault(); run(l[at]); } if (e.key === 'Escape') IO.closeModal(); };
      b.onclick = e => { if (e.target.closest('[data-close]')) return IO.closeModal(); const c = e.target.closest('[data-c]'); if (c) run(cmds[+c.dataset.c]); };
    });
  }
  addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && KEYS.of(e) === 'k') { e.preventDefault(); $('#cmdQ') ? IO.closeModal() : open(); return; }
    if (KEYS.of(e) === 'r' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat && !/^(input|textarea|select)$/i.test(e.target.tagName || '') && !$('#modal').classList.contains('show')) STARTER.roll(); });
  return { open, all };
})();
