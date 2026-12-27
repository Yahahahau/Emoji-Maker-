/* ===== Themes: which token block is active, how bouncy it moves, and the picker ===== */
const THEME = (() => {
  const { esc } = U;
  // id, bounce (0 = no overshoot)
  const list = [['sunny', .3], ['candy', .45], ['comic', .4], ['matcha', .16], ['studio', .06], ['midnight', .24], ['arcade', .34]];
  const dark = matchMedia('(prefers-color-scheme: dark)');
  let pref = U.store.get('em.theme', 'sunny');
  if (pref !== 'auto' && !list.some(t => t[0] === pref)) pref = 'sunny';
  const active = () => pref === 'auto' ? (dark.matches ? 'midnight' : 'sunny') : pref;
  function apply() {
    const id = active(); document.documentElement.dataset.theme = id; MOTION.tune(list.find(t => t[0] === id)[1]);
    requestAnimationFrame(() => { MOTION.scan(); if (typeof LOD !== 'undefined') LOD.stale(); });
  }
  // a disc in the new theme's colours grows from the tapped spot, the theme changes underneath, the disc fades.
  // (Plain elements on purpose: the View Transition API crashed Chrome when themes were switched quickly.)
  let wipe = null;
  function set(id, x = innerWidth / 2, y = innerHeight / 2) {
    if (id === pref) return;
    pref = id; U.store.set('em.theme', id);
    if (wipe || MOTION.reduced() || document.hidden) { if (wipe) { wipe.remove(); wipe = null; } apply(); return; }
    const el = wipe = document.createElement('div'); el.className = 'themeWipe'; el.dataset.theme = active(); el.setAttribute('aria-hidden', 'true');
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    el.innerHTML = `<i style="left:${x - r}px;top:${y - r}px;width:${2 * r}px;height:${2 * r}px"></i>`; document.body.appendChild(el);
    const end = () => { el.remove(); if (wipe === el) wipe = null; };
    el.firstChild.animate([{ transform: 'scale(0)' }, { transform: 'scale(1)' }], { duration: 300, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'forwards' }).finished
      .then(() => { if (wipe !== el) return; apply(); return el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240, fill: 'forwards' }).finished; }).then(end, end);
  }
  const face = '<svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="17" fill="#ffcc4d"/><ellipse cx="12" cy="14" rx="2.4" ry="3.6" fill="#664500"/><ellipse cx="24" cy="14" rx="2.4" ry="3.6" fill="#664500"/><path d="M9 21c2 8 16 8 18 0z" fill="#664500"/></svg>';
  const card = id => `<button class="thCard ${pref === id ? 'on' : ''}" data-themepick="${id}" aria-pressed="${pref === id}">
    <span class="thPrev" data-theme="${id === 'auto' ? 'sunny' : id}"><span class="thBar"><i></i><b></b></span><span class="thFace">${face}</span><span class="thDock"><i></i><i></i><i></i></span></span>
    ${id === 'auto' ? `<span class="thPrev thHalf" data-theme="midnight"><span class="thBar"><i></i><b></b></span><span class="thFace">${face}</span><span class="thDock"><i></i><i></i><i></i></span></span>` : ''}
    <span class="thName">${esc(T('th.' + id))}</span></button>`;
  const pickerHTML = () => `<div class="thGrid" role="group" aria-label="${esc(T('th.title'))}">${[...list.map(t => t[0]), 'auto'].map(card).join('')}</div>`;
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-themepick]'); if (!b) return;
    const r = b.getBoundingClientRect(); set(b.dataset.themepick, r.left + r.width / 2, r.top + r.height / 2);
    b.parentNode.querySelectorAll('.thCard').forEach(c => { const on = c === b; c.classList.toggle('on', on); c.setAttribute('aria-pressed', on); });
  });
  dark.addEventListener && dark.addEventListener('change', () => { if (pref === 'auto') apply(); });
  function next() { const ids = list.map(t => t[0]); set(ids[(ids.indexOf(active()) + 1) % ids.length]); U.toast(T('th.now', { n: T('th.' + pref) })); }
  function open() { IO.openModal(`<h3>${esc(T('th.title'))}<button class="btn sq" data-close aria-label="${esc(T('common.close'))}">${icon('x')}</button></h3>${pickerHTML()}`, b => { b.onclick = e => { if (e.target.closest('[data-close]')) IO.closeModal(); }; }); }
  apply();
  return { list: list.map(t => t[0]), set, next, open, pickerHTML, apply, get pref() { return pref; }, get active() { return active(); } };
})();
