/* ===== Alignment engine (no UI). Works in document space, so nested components align correctly ===== */
const AL = (() => {
  const canvasBox = () => ({ x0: 0, y0: 0, x1: DOC.W, y1: DOC.H, cx: DOC.W / 2, cy: DOC.H / 2, w: DOC.W, h: DOC.H });
  const movable = () => DOC.selected().filter(i => !DOC.isLocked(i));
  const done = s => { s.forEach(i => DOC.fitAncestors(i.id)); DOC.commit(); DOC.emit('items'); };
  function align(how, rel) {
    const s = movable(); if (!s.length) return;
    const B = rel === 'selection' && s.length > 1 ? DOC.aabb(s) : canvasBox();
    s.forEach(it => {
      const b = DOC.aabb([it]); let dx = 0, dy = 0;
      if (how === 'l') dx = B.x0 - b.x0; else if (how === 'r') dx = B.x1 - b.x1; else if (how === 'cx') dx = B.cx - b.cx;
      else if (how === 't') dy = B.y0 - b.y0; else if (how === 'b') dy = B.y1 - b.y1; else if (how === 'cy') dy = B.cy - b.cy;
      DOC.moveWorld(it, dx, dy);
    });
    done(s);
  }
  function place(pos, margin = 0) {
    const s = movable(); if (!s.length) return;
    const b = DOC.aabb(s), C = canvasBox(), [v, h] = pos;
    const tx = h === 'l' ? C.x0 + margin : h === 'r' ? C.x1 - margin - b.w : C.cx - b.w / 2;
    const ty = v === 't' ? C.y0 + margin : v === 'b' ? C.y1 - margin - b.h : C.cy - b.h / 2;
    s.forEach(it => DOC.moveWorld(it, tx - b.x0, ty - b.y0));
    done(s);
  }
  function distribute(axis) {
    const s = movable(); if (s.length < 3) { U.toast(T('toast.need3')); return; }
    const k = axis === 'h' ? 'cx' : 'cy';
    const list = s.map(it => ({ it, b: DOC.aabb([it]) })).sort((a, b) => a.b[k] - b.b[k]);
    const a = list[0].b[k], z = list[list.length - 1].b[k];
    list.forEach((o, i) => { const t = a + (z - a) * i / (list.length - 1); DOC.moveWorld(o.it, axis === 'h' ? t - o.b.cx : 0, axis === 'h' ? 0 : t - o.b.cy); });
    done(s);
  }
  function space(axis, gap) {
    const s = movable(); if (s.length < 2) { U.toast(T('toast.need2')); return; }
    const [lo, hi, size] = axis === 'h' ? ['x0', 'x1', 'w'] : ['y0', 'y1', 'h'];
    const list = s.map(it => ({ it, b: DOC.aabb([it]) })).sort((a, b) => a.b[lo] - b.b[lo]);
    if (gap == null || !isFinite(gap)) { const span = list[list.length - 1].b[hi] - list[0].b[lo], sum = list.reduce((t, o) => t + o.b[size], 0); gap = (span - sum) / (list.length - 1); }
    let cur = list[0].b[lo];
    list.forEach(o => { const d = cur - o.b[lo]; DOC.moveWorld(o.it, axis === 'h' ? d : 0, axis === 'h' ? 0 : d); cur += o.b[size] + gap; });
    done(s);
  }
  function offset(dx, dy) { const s = movable(); if (!s.length) return; s.forEach(it => DOC.moveWorld(it, dx, dy)); done(s); }
  function rotateBy(deg) {
    const s = movable(); if (!s.length) return;
    if (s.length === 1) TF.rotateAroundPivot(s[0], norm(s[0].rot + deg));
    else { const b = DOC.aabb(s), r = deg * Math.PI / 180, c = Math.cos(r), sn = Math.sin(r); const G = [c, sn, -sn, c, b.cx - c * b.cx + sn * b.cy, b.cy - sn * b.cx - c * b.cy]; s.forEach(it => DOC.applyWorld(it, G)); }
    done(s);
  }
  const norm = a => { a = ((a + 180) % 360 + 360) % 360 - 180; return Math.abs(a) < 1e-9 ? 0 : a; };
  return { align, place, distribute, space, offset, rotateBy };
})();
