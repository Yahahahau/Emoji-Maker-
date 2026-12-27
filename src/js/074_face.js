/* ===== FACE: where things sit on a face =====
   Every face part keeps the place it had in its own emoji. All of them are measured in one 128×128 face space
   (Noto draws in it directly; Twemoji's 36×36 is mapped onto it), so any eyes fit any head. */
const FACE = (() => {
  const TW = 58 / 18, toFace = { noto: [1, 0, 0, 1, 0, 0], twemoji: [TW, 0, 0, TW, 64 - 18 * TW, 64 - 18 * TW] };
  const HOME = 390 / 117;                                   // artboard px per face unit when nothing is there yet
  const home = () => [HOME, 0, 0, HOME, DOC.W / 2 - 64 * HOME, DOC.H / 2 + 14 - 64 * HOME];
  const vbox = s => s.split(/[\s,]+/).map(Number);
  const RANK = { base: 0, cheeks: 1, mouth: 2, eyes: 3, brows: 4, tears: 5, hair: 6, extra: 6, wear: 7, hands: 8 };
  const SLOT = new Set(['base', 'eyes', 'brows', 'mouth']); // one of each on a face: a new one takes the old one's place
  const BEHIND = new Set(['np-hair-1f608', 'np-hair-1f981', 'np-hair-1f42e']);
  // whole emoji worn on or next to a head: centre x, y, width and turn in face space
  const WORN = {
    '👑': [64, 6, 56], '🎩': [64, 7, 58], '🎓': [64, 10, 78], '🧢': [66, 12, 88], '🎀': [101, 19, 46, 20], '🌸': [101, 21, 40, 12], '🌺': [101, 21, 42, 12], '🌹': [103, 22, 44, 20], '🌼': [101, 21, 40, 12], '🌻': [101, 21, 44, 12],
    '👓': [64, 53, 112], '🕶️': [64, 53, 112], '🥽': [64, 53, 112], '💢': [104, 21, 38], '✨': [110, 19, 38], '💦': [113, 44, 32], '💤': [108, 14, 40], '❤️': [108, 25, 32, 12], '⭐': [18, 22, 32, -14], '🌟': [18, 22, 34, -14], '💯': [106, 106, 42], '🔥': [64, 5, 44], '💫': [108, 20, 40], '🦋': [104, 22, 38, 12], '🍀': [102, 22, 36, 14]
  };
  const spaceOf = it => { const m = it.kind === 'asset' ? AS.meta(it.ref) : null; return toFace[m ? m.src : it.from] || null; };
  const kindOf = it => it.kind === 'asset' ? ((AS.meta(it.ref) || {}).kind || '') : it.unit || '';
  // what a part can sit on: a head, or a whole face emoji
  function isHead(it) {
    if (it.kind === 'group' || !spaceOf(it) || TF.isDeformed(it)) return false;
    if (kindOf(it)) return kindOf(it) === 'base'; const m = it.kind === 'asset' && AS.meta(it.ref); return !!m && (m.prim === 'faces' || m.prim === 'catsdogs') && m.src !== 'mine';
  }
  // the head the user is working on: the one around the selection, else the topmost
  function head() {
    const all = []; DOC.walk(it => { if (!DOC.isHidden(it) && isHead(it)) all.push(it); }); if (all.length < 2) return all[0] || null;
    const s = DOC.selected()[0]; if (s) {
      if (all.includes(s)) return s;
      const l = DOC.listOf(DOC.parentOf(s.id)), near = l.slice(0, l.indexOf(s) + 1).reverse().find(i => all.includes(i)); if (near) return near;
      const inside = all.find(h => DOC.ancestors(h.id).some(a => a.id === s.id)); if (inside) return inside;
    }
    return all.filter(h => kindOf(h) === 'base').pop() || all[all.length - 1];
  }
  // box of an asset in face space
  function boxOf(id) { const a = AS.get(id), m = AS.meta(id), F = toFace[m && m.src]; if (!a || !F) return null; const v = vbox(a.vb), [x, y] = TF.ap(F, v[0] + v[2] / 2, v[1] + v[3] / 2); return { cx: x, cy: y, w: v[2] * F[0], h: v[3] * F[3] }; }
  const unit = b => TF.mul(TF.T(b.cx, b.cy), TF.S(b.w, b.h));
  // face space → the space the item lives in
  function frame(it) {
    const v = vbox(DOC.source(it).vb), F = spaceOf(it), [cx, cy] = TF.ap(F, v[0] + v[2] / 2, v[1] + v[3] / 2);
    return TF.mul(TF.unitMatrix(it), TF.inv(unit({ cx, cy, w: v[2] * F[0], h: v[3] * F[3] })));
  }
  const wornBox = (id, w) => { const a = AS.get(id), v = vbox(a.vb); return { cx: w[0], cy: w[1], w: w[2], h: w[2] * v[3] / v[2], rot: w[3] || 0 }; };
  function itemAt(id, b, F, colors) {
    const it = DOC.make({ ref: id, colors: Object.assign({}, colors) });
    let M = TF.mul(F, TF.T(b.cx, b.cy)); if (b.rot) { const r = b.rot * Math.PI / 180, c = Math.cos(r), s = Math.sin(r); M = TF.mul(M, [c, s, -s, c, 0, 0]); }
    TF.setFromUnit(it, TF.mul(M, TF.S(b.w, b.h))); return it;
  }
  // a part of `kind` that still sits where it belongs on this head (moved or resized ones are the user's own work)
  function inPlace(it, kind, F) {
    if (kindOf(it) !== kind || it.kind === 'group' || !spaceOf(it) || it.lock || it.hide || TF.isDeformed(it)) return false;
    const G = TF.mul(TF.inv(F), frame(it)), [dx, dy] = TF.ap(G, 64, 64); return Math.abs(G[0] - 1) < .02 && Math.abs(G[3] - 1) < .02 && Math.abs(G[1]) < .02 && Math.abs(G[2]) < .02 && Math.abs(dx - 64) < 2 && Math.abs(dy - 64) < (kind === 'eyes' || kind === 'mouth' ? 26 : 2);
  }
  // big eyes and a big mouth from two different faces would touch: the new one moves up or down just enough
  function makeRoom(b, kind, l, h, F) {
    const o = l.find(q => q !== h && inPlace(q, kind === 'eyes' ? 'mouth' : 'eyes', F)); if (!o) return;
    const G = TF.mul(TF.inv(F), TF.unitMatrix(o)), y0 = TF.ap(G, 0, -.5)[1], y1 = TF.ap(G, 0, .5)[1];
    if (kind === 'eyes') { const over = b.cy + b.h / 2 + 2 - y0; if (over > 0) b.cy -= Math.min(over, Math.max(0, b.cy - b.h / 2 - 18), 24); }
    else { const over = y1 + 2 - (b.cy - b.h / 2); if (over > 0) b.cy += Math.min(over, Math.max(0, 116 - b.cy - b.h / 2), 24); }
  }
  /* put an asset on the face. Returns null when it is neither a face part nor something worn (or there is no head to wear it) */
  function place(id, { at = null, both = false } = {}) {
    const m = AS.meta(id), a = AS.get(id); if (!m || !a) return null;
    const kind = m.kind, h = head(), worn = !kind && h && WORN[m.e] && m.src !== 'mine' ? WORN[m.e] : null; if (!kind && !worn) return null;
    const F = h ? frame(h) : home(), b = kind ? boxOf(id) : wornBox(id, worn); if (!b) return null;
    const parent = h ? DOC.parentOf(h.id) : null, l = DOC.listOf(parent);
    if (h && !at && (kind === 'eyes' || kind === 'mouth')) makeRoom(b, kind, l, h, F);
    const it = itemAt(id, b, F);
    if (at) { const [x, y] = TF.ap(TF.inv(DOC.parentMatrix(h || it)), at[0], at[1]); it.x = x; it.y = y; l.push(it); done(); return { it }; }
    let old = null;
    if (SLOT.has(kind) && !both) old = kind === 'base' ? (h && kindOf(h) === 'base' && !h.lock ? h : null) : h ? l.find(o => o !== h && inPlace(o, kind, F)) : null;
    if (old) { l.splice(l.indexOf(old), 1, it); done(); return { it, old }; }
    const i = h ? l.indexOf(h) : -1;
    if (kind === 'base') l.splice(h ? i + 1 : 0, 0, it);
    else if (h && BEHIND.has(id)) l.splice(i, 0, it);
    else { const r = RANK[kind] ?? 9, up = l.findIndex((o, n) => n > i && kindOf(o) in RANK && RANK[kindOf(o)] > r); up > 0 ? l.splice(up, 0, it) : l.push(it); }
    done(); return { it };
    function done() { if (parent) { DOC.fitGroup(parent); DOC.fitAncestors(it.id); } DOC.select([it.id]); DOC.commit(); DOC.emit('all'); }
  }

  /* ---- skin: one colour in, the four tones of the drawn face out (centre, middle, edge, shading) ---- */
  const TONES = ['#fde030', '#f7c02b', '#f4a223', '#eb8f00'];
  const hsl = c => { const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255), M = Math.max(r, g, b), m = Math.min(r, g, b), d = M - m, l = (M + m) / 2; return [d ? (M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 : 0, d ? d / (1 - Math.abs(2 * l - 1)) : 0, l]; };
  const hex = (h, s, l) => { h = (h + 360) % 360; s = U.clamp(s, 0, 1); l = U.clamp(l, 0, 1); const a = s * Math.min(l, 1 - l), f = n => { const k = (n + h / 30) % 12; return Math.round((l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255).toString(16).padStart(2, '0'); }; return '#' + f(0) + f(8) + f(4); };
  function skin(c) {
    if (!c) return {}; const [h, s, l] = hsl(c), turn = h > 40 && h < 75 ? -7 : h > 200 && h < 300 ? 5 : -5;
    return { [TONES[0]]: hex(h - turn * .5, s, l + .07), [TONES[1]]: c, [TONES[2]]: hex(h + turn, s, l - .07), [TONES[3]]: hex(h + turn, s, l - .16) };
  }
  const SKINS = [null, '#ff9ec7', '#ff8f8a', '#ffb066', '#ffe9a3', '#a9e06a', '#76dcc0', '#86cbff', '#a7a4ff', '#d3a2f5', '#d9dde8', '#a97b5c'];
  const canSkin = it => it.kind !== 'group' && it.kind !== 'paint' && DOC.colorsFor(it).filter(c => TONES.includes(c)).length >= 3;
  const skinOf = it => { const c = it.colors || {}; return c[TONES[1]] && c[TONES[0]] ? c[TONES[1]] : null; };
  function setSkin(it, c) { const m = Object.assign({}, it.colors); TONES.forEach(t => delete m[t]); return Object.assign(m, skin(c)); }
  return { place, home, boxOf, wornBox, itemAt, WORN, BEHIND, RANK, head, frame, skin, SKINS, canSkin, skinOf, setSkin, kindOf };
})();
