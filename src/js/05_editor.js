/* ===== Editor: viewport, selection (nested), transform handles, node editing, gestures, cursors ===== */
const ED = (() => {
  const NS = 'http://www.w3.org/2000/svg';
  let stage, vpG, overlay, drawLayer, wrap, ovl;
  const vp = { z: 1, tx: 0, ty: 0 };
  const opts = Object.assign({ grid: true, snap: false, gridSize: 16, guides: true, snapCenter: true, nudge: 1, bg: 'checker', reduce: false }, U.store.get('em.opts', {}));
  let tool = 'select', mode = 'free', modeSnap = null;
  const pen = Object.assign({ color: '#1e1a2c', width: 8, preset: 'medium', pressure: true, auto: true }, U.store.get('em.pen', {}));
  pen.set = Object.assign({}, INK.PRESETS.medium, pen.set || {});
  const shapeOpt = Object.assign({ kind: 'circle', color: '#ffc53d' }, U.store.get('em.shape', {}));
  let multiMode = false, spaceDown = false, pivotEdit = false;
  let nodeSel = new Set();
  const pointers = new Map();
  let st = null, raf = 0, lpTimer = 0, hoverH = null;
  const listeners = new Set();
  const emit = w => listeners.forEach(f => f(w));
  const api = { userZoomed: false };
  const coarse = () => matchMedia('(pointer:coarse)').matches;

  /* ================= Cursors (see CURSOR in 055_cursor.js) ================= */
  // screen-space angle of a direction given in the item's unit space (follows rotation, flips, skew, parents)
  function screenAngle(it, ux, uy) {
    const L = TF.linear(it), [ax, ay] = TF.ap(L, ux * it.w / 2, uy * it.h / 2);
    const p0 = scrOf(it, it.x, it.y), p1 = scrOf(it, it.x + ax, it.y + ay);
    return Math.round(Math.atan2(p1[1] - p0[1], p1[0] - p0[0]) * 180 / Math.PI);
  }
  function handleCursor(h) {
    if (!h) return null; const [k, arg] = h.split(':');
    if (k === 'rot') return 'rotate'; if (k === 'piv') return 'pivot';
    if (k === 'w') return 'warp'; if (k === 'p') return 'persp'; if (k === 'n' || k === 'c') return 'node';
    if (k === 'ntr') return 'rotate';
    if (k === 'nt') { const [hx, hy] = arg.split(',').map(Number); if (!nodeBoxScr) return 'resize:' + Math.round(Math.atan2(hy, hx) * 180 / Math.PI); const p = nodeBoxScr.at(hx, hy), c = nodeBoxScr.ctr; return 'resize:' + Math.round(Math.atan2(p[1] - c[1], p[0] - c[0]) * 180 / Math.PI); }
    const [hx, hy] = arg.split(',').map(Number), it = single();
    if (k === 'k') return 'skew:' + (it ? screenAngle(it, hy ? 1 : 0, hy ? 0 : 1) : (hy ? 0 : 90));
    return 'resize:' + (it ? screenAngle(it, hx, hy) : Math.round(Math.atan2(hy, hx) * 180 / Math.PI));
  }
  // touch gestures that deserve a temporary indicator
  const TOUCH_FEEDBACK = new Set(['move', 'resize', 'mscale', 'rotate', 'rotateM', 'skew', 'pivot', 'warp', 'persp', 'node', 'ctrl', 'nscale', 'nrot']);
  function lockCursor(spec, e) {
    CURSOR.lock(spec, 'editor');
    if (e && e.pointerType !== 'mouse' && st && TOUCH_FEEDBACK.has(st.type)) CURSOR.touchShow(spec, e);
  }
  function unlockCursor() { CURSOR.unlock('editor'); CURSOR.touchHide(); }
  let stageCur = null;
  function setStageCursor(spec) { if (spec === stageCur) return; stageCur = spec; stage.style.cursor = ovl.style.cursor = CURSOR.css(spec); }
  function hoverCursor(e) {
    let c = 'select';
    if (tool === 'pen') c = 'draw';
    else if (PAINT.isTool(tool) && !spaceDown) c = 'draw';
    else if (tool === 'shape') c = 'cross';
    else if (tool === 'hand' || spaceDown) c = 'grab';
    else {
      const h = e.target.closest && e.target.closest('[data-h]');
      if (h) c = handleCursor(h.dataset.h);
      else {
        const it = pickTarget(e, true);
        if (it && DOC.isLocked(it)) c = 'na';
        else if (it) c = DOC.sel.includes(it.id) || insideSelection(...toDoc(e.clientX, e.clientY)) ? 'move' : 'select';
        else if (mode === 'nodes') { const r = rect(); c = insideNodeBox(e.clientX - r.left, e.clientY - r.top) ? 'move' : 'cross'; }
      }
    }
    setStageCursor(c);
    const hh = e.target.closest && e.target.closest('[data-h]'); const hk = hh ? hh.dataset.h : null;
    if (hk !== hoverH) { hoverH = hk; overlay.querySelectorAll('.hk.hov').forEach(n => n.classList.remove('hov')); if (hh) hh.parentNode.classList.add('hov'); }
  }

  /* ================= Viewport ================= */
  /* Smooth viewport: while a zoom/pan gesture is running the whole stage is moved with a
     GPU-composited CSS transform (no SVG re-render per event, at most one update per frame).
     When the gesture settles the real SVG transform is committed once and the CSS transform
     is cleared in the same frame, so there is no visible jump. */
  const VPC = { z: 1, tx: 0, ty: 0 };   // transform currently baked into the SVG
  let vpRaf = 0, vpIdle = 0, vpFast = false;
  function commitVP() {
    cancelAnimationFrame(vpRaf); vpRaf = 0; clearTimeout(vpIdle); vpIdle = 0;
    vpG.setAttribute('transform', `translate(${vp.tx} ${vp.ty}) scale(${vp.z})`);
    VPC.z = vp.z; VPC.tx = vp.tx; VPC.ty = vp.ty;
    if (vpFast) { vpFast = false; stage.style.transform = ovl.style.transform = stage.style.opacity = ovl.style.opacity = ''; stage.classList.remove('vp-fast'); LOD.hide(); }
    drawOverlay(); emit('zoom');
  }
  function applyVP() { commitVP(); }
  function liveVP() {
    if (lift) { endLift(); if (st) st.lift = null; }
    // wheel/trackpad has no end event: settle after a short pause. With fingers down nothing is redrawn until they lift
    // (a redraw in the middle of a slow pinch was itself a visible hitch).
    clearTimeout(vpIdle); vpIdle = setTimeout(commitVP, pointers.size ? 2500 : 160);
    if (vpRaf) return;
    vpRaf = requestAnimationFrame(() => {
      vpRaf = 0;
      const s = vp.z / VPC.z, zooming = Math.abs(s - 1) > .002;
      if (!vpFast) { vpFast = true; emit('zoomstart'); }
      if (!LOD.on && LOD.usable(vp.z, zooming)) { LOD.show(vp); stage.style.opacity = 0; stage.style.transform = ''; stage.classList.remove('vp-fast'); }
      const t = `translate(${vp.tx - s * VPC.tx}px,${vp.ty - s * VPC.ty}px) scale(${s})`;
      if (LOD.on) LOD.move(vp); else { stage.classList.add('vp-fast'); stage.style.transform = t; }
      if (LOD.on && zooming) ovl.style.opacity = 0; else ovl.style.transform = t;
      emit('zooming');
    });
  }
  const rect = () => (wrap || stage).getBoundingClientRect();
  function toDoc(cx, cy) { const r = rect(); return [(cx - r.left - vp.tx) / vp.z, (cy - r.top - vp.ty) / vp.z]; }
  const toScr = (x, y) => [x * vp.z + vp.tx, y * vp.z + vp.ty];
  // cover: pixels at the bottom of the canvas hidden by a bottom sheet (phones) — the artboard is fitted above it
  // smooth: glide there on a spring; any zoom/pan by the person takes over at once
  let glide = null;
  function fit(cover = 0, smooth = false) {
    const r = rect(); if (!r.width || !r.height) return;
    const m = r.width < 560, tray = STARTER.height(), bar = STUDIO.space(); // the brush bar: under the artboard on phones, above it elsewhere
    const pad = m ? 16 : 56, top = (m ? (cover ? 12 : 20) : 60) + bar.top, bot = cover ? cover + 12 : (m ? (bar.bottom || (tray ? tray + 8 : 76)) : 76 + tray);
    const z = U.clamp(Math.min((r.width - pad * 2) / DOC.W, (r.height - top - bot) / DOC.H), 0.1, 8);
    const to = { z, tx: (r.width - DOC.W * z) / 2, ty: top + (r.height - top - bot - DOC.H * z) / 2 };
    if (glide) { glide.stop(); glide = null; }
    api.userZoomed = false; api.cover = cover;
    if (!smooth || MOTION.reduced() || pointers.size || (Math.abs(to.z - vp.z) < 1e-4 && Math.abs(to.tx - vp.tx) < .5 && Math.abs(to.ty - vp.ty) < .5)) { Object.assign(vp, to); applyVP(); return; }
    const a = { z: vp.z, tx: vp.tx, ty: vp.ty };
    const g = glide = MOTION.spring({ dur: .46, b: Math.min(.2, MOTION.bounce), step: k => {
      if (glide !== g || api.userZoomed) { g.stop(); if (glide === g) glide = null; return; }
      vp.z = Math.max(.05, a.z + (to.z - a.z) * k); vp.tx = a.tx + (to.tx - a.tx) * k; vp.ty = a.ty + (to.ty - a.ty) * k; liveVP();
    }, done: () => { if (glide === g) { glide = null; commitVP(); } } });
  }
  function zoomAt(factor, sx, sy) {
    const r = rect(); if (sx == null) { sx = r.width / 2; sy = r.height / 2; }
    const nz = U.clamp(vp.z * factor, 0.1, 16), dx = (sx - vp.tx) / vp.z, dy = (sy - vp.ty) / vp.z;
    vp.z = nz; vp.tx = sx - dx * nz; vp.ty = sy - dy * nz; api.userZoomed = true; liveVP();
  }
  function zoomTo(target) {
    const z0 = vp.z, r = rect(), sx = r.width / 2, sy = r.height / 2, t0 = performance.now(), dur = opts.reduce ? 0 : 160;
    const step = now => { const k = dur ? Math.min(1, (now - t0) / dur) : 1, e = 1 - Math.pow(1 - k, 3); zoomAt((z0 + (target - z0) * e) / vp.z, sx, sy); if (k < 1) requestAnimationFrame(step); else commitVP(); };
    requestAnimationFrame(step);
  }
  // centre of the part of the canvas the user can see (above an open bottom sheet on phones)
  function viewCenter() { const r = rect(), h = Math.max(40, r.height - (api.cover || 0)); return toDoc(r.left + r.width / 2, r.top + h / 2); }

  /* ================= Selection helpers ================= */
  const single = () => { const s = DOC.selected(); return s.length === 1 ? s[0] : null; };
  const canDeform = it => it && it.kind !== 'group' && it.kind !== 'paint' && !DOC.isLocked(it) && !DOC.isHidden(it);
  const PM = it => DOC.parentMatrix(it);
  const toParent = (it, x, y) => TF.ap(TF.inv(PM(it)), x, y);
  const scrOf = (it, x, y) => { const [a, b] = TF.ap(PM(it), x, y); return toScr(a, b); };   // parent-space -> screen
  // ids under the pointer from the innermost element outwards
  let retarget = null;
  const targetOf = e => retarget && retarget.e === e ? retarget.at : e.target;
  function chainAt(e) {
    const tg = targetOf(e), out = []; let n = tg.closest && tg.closest('[data-id]');
    while (n && n.id !== 'items') { if (n.dataset && n.dataset.id) out.push(n.dataset.id); n = n.parentNode; }
    return out;
  }
  // choose which item a click targets, respecting the group the user has "entered"
  function pickTarget(e, peek) {
    let chain = chainAt(e).map(id => DOC.find(id)).filter(Boolean);
    // paint layers are hit where there is paint, not over their whole square
    const pl = PAINT.hit(...toDoc(e.clientX, e.clientY), chain[0] && chain[0].id); if (pl) chain = [pl, ...DOC.ancestors(pl.id).reverse()];
    if (!chain.length) return null;
    if (e.ctrlKey || e.metaKey) return chain.find(i => !DOC.isLocked(i)) || chain[0];
    const first = DOC.selected()[0];
    const entered = new Set(['_root']);
    if (first) { const p = DOC.parentOf(first.id); if (p) { entered.add(p.id); DOC.ancestors(p.id).forEach(a => entered.add(a.id)); } if (first.kind === 'group' && first.open !== false && peek !== true) { /* entering happens on double-click */ } }
    for (const it of chain) { const p = DOC.parentOf(it.id); if (entered.has(p ? p.id : '_root')) return it; }
    return chain[chain.length - 1];
  }
  function insideSelection(x, y) {
    const s = DOC.selected(); if (!s.length) return false;
    if (s.length === 1) { const pts = DOC.worldPoints(s[0]).slice(0, 4); return pointInPoly(x, y, pts); }
    const b = DOC.aabb(s); return x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1;
  }
  function pointInPoly(x, y, pts) { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; }

  /* ================= Overlay ================= */
  const P = p => p.map(v => Math.round(v * 10) / 10).join(',');
  function knob([x, y], h, kind = 'sq') {
    const r = coarse() ? 22 : 12, act = st && st.h === h ? ' act' : '', hov = hoverH === h ? ' hov' : '';
    let v;
    if (kind === 'round') v = `<circle cx="${x}" cy="${y}" r="7.5" class="kf"/><path d="M${x - 2.8} ${y - 1.4}a3 3 0 1 1 .8 3" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/>`;
    else if (kind === 'dia') v = `<rect x="${x - 6}" y="${y - 6}" width="12" height="12" rx="2" transform="rotate(45 ${x} ${y})" class="kp"/>`;
    else if (kind === 'node') v = `<circle cx="${x}" cy="${y}" r="5.5" class="kw"/>`;
    else if (kind === 'pin') v = `<circle cx="${x}" cy="${y}" r="8" class="kpin"/>`;
    else if (kind === 'anchor') v = `<rect x="${x - 4.5}" y="${y - 4.5}" width="9" height="9" class="ka ${nodeSel.has(h.slice(2)) ? 'on' : ''}"/>`;
    else if (kind === 'ctrl') v = `<circle cx="${x}" cy="${y}" r="4.5" class="kc"/>`;
    else if (kind === 'sm') v = `<rect x="${x - 4.5}" y="${y - 4.5}" width="9" height="9" rx="2" class="ks"/>`;
    else if (kind === 'pivot') v = `<circle cx="${x}" cy="${y}" r="7" fill="rgba(255,255,255,.9)" stroke="#ff5fa2" stroke-width="1.8"/><path d="M${x - 12} ${y}h24M${x} ${y - 12}v24" stroke="#ff5fa2" stroke-width="1.5"/><circle cx="${x}" cy="${y}" r="2" fill="#ff5fa2"/>`;
    else v = `<rect x="${x - 6}" y="${y - 6}" width="12" height="12" rx="3" class="ks"/>`;
    return `<g class="hk${act}${hov}" style="transform-origin:${x}px ${y}px"><circle cx="${x}" cy="${y}" r="${r}" fill="transparent" data-h="${h}"/><g pointer-events="none" class="hv">${v}</g></g>`;
  }
  const outline = (pts, extra = '') => `<polygon points="${pts.map(P).join(' ')}" fill="none" class="ol" ${extra}/>`;
  function drawOverlay() {
    cancelAnimationFrame(raf); raf = 0;
    if (vpFast) return;   // redrawn by commitVP() once the zoom/pan gesture settles
    nodeBoxScr = null;
    let h = '';
    if (st && st.guides) {
      const r = rect();
      st.guides.forEach(g => {
        if (g.x != null) { const x = toScr(g.x, 0)[0]; h += `<line x1="${x}" y1="0" x2="${x}" y2="${r.height}" class="guide"/>`; }
        else { const y = toScr(0, g.y)[1]; h += `<line x1="0" y1="${y}" x2="${r.width}" y2="${y}" class="guide"/>`; }
      });
    }
    const s = PAINT.isTool(tool) && !PAINT.wantsSel() ? [] : DOC.selected().filter(i => !DOC.isHidden(i)); // no boxes and handles in the way of a brush
    // context: outline of the entered group
    const first = s[0], ctxG = first && DOC.parentOf(first.id);
    if (ctxG) h += outline(DOC.worldPoints(ctxG).slice(0, 4).map(([x, y]) => toScr(x, y)), 'stroke-dasharray="2 4" opacity=".55"');
    const editing = tool === 'select';
    const busy = st && ['move', 'pinch'].includes(st.type);
    if (s.length === 1) {
      const it = s[0];
      const c = TF.corners(it).map(([x, y]) => scrOf(it, x, y));
      const locked = DOC.isLocked(it);
      if (mode === 'warp' && canDeform(it) && it.warp) h += warpOverlay(it, c);
      else if (mode === 'persp' && canDeform(it)) h += perspOverlay(it, c);
      else if (mode === 'nodes' && it.geo) h += nodesOverlay(it, c);
      else {
        h += outline(c);
        if (TF.isDeformed(it)) h += `<polygon points="${TF.quad(it).map(([u, v]) => P(scrOf(it, ...TF.uvToWorld(it, u, v)))).join(' ')}" fill="none" stroke="#ff5fa2" stroke-width="1" stroke-dasharray="3 3"/>`;
        if (!locked && editing && !busy) {
          const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
          // centre guides
          const cc = scrOf(it, it.x, it.y);
          h += `<path d="M${P(mid(c[0], c[3]))}L${P(mid(c[1], c[2]))}M${P(mid(c[0], c[1]))}L${P(mid(c[3], c[2]))}" class="cg"/><circle cx="${cc[0]}" cy="${cc[1]}" r="2.5" class="cdot"/>`;
          const pts = [[-1, -1, c[0]], [1, -1, c[1]], [1, 1, c[2]], [-1, 1, c[3]], [0, -1, mid(c[0], c[1])], [1, 0, mid(c[1], c[2])], [0, 1, mid(c[2], c[3])], [-1, 0, mid(c[3], c[0])]];
          const tm = pts[4][2], ctr = mid(c[0], c[2]);
          let ux = tm[0] - ctr[0], uy = tm[1] - ctr[1]; const ul = Math.hypot(ux, uy) || 1; ux /= ul; uy /= ul;
          const rk = [tm[0] + ux * 30, tm[1] + uy * 30];
          const small = Math.hypot(c[1][0] - c[0][0], c[1][1] - c[0][1]) < 40 || Math.hypot(c[3][0] - c[0][0], c[3][1] - c[0][1]) < 40;
          h += `<line x1="${tm[0]}" y1="${tm[1]}" x2="${rk[0]}" y2="${rk[1]}" class="stem"/>`;
          for (const [hx, hy, p] of pts) {
            const edge = !hx || !hy;
            if (small && edge && mode !== 'skew') continue;
            h += mode === 'skew' && edge ? knob(p, `k:${hx},${hy}`, 'dia') : knob(p, `r:${hx},${hy}`, 'sq');
          }
          h += knob(rk, 'rot', 'round');
          const pv = scrOf(it, ...TF.pivotWorld(it));
          if (pivotEdit) h += knob(pv, 'piv', 'pivot');
          else if (it.px || it.py) h += `<g pointer-events="none"><circle cx="${pv[0]}" cy="${pv[1]}" r="4" fill="#fff" stroke="#ff5fa2" stroke-width="1.5"/><path d="M${pv[0] - 8} ${pv[1]}h16M${pv[0]} ${pv[1] - 8}v16" stroke="#ff5fa2" stroke-width="1.2"/></g>`;
        }
      }
      if (locked) { const [x, y] = c[1]; h += `<g transform="translate(${x + 6} ${y - 24})" pointer-events="none"><rect width="20" height="20" rx="6" fill="#1e1a2c"/><path d="M7 9V7.5a3 3 0 0 1 6 0V9M6 9h8v6H6z" fill="none" stroke="#fff" stroke-width="1.5"/></g>`; }
    } else if (s.length > 1) {
      s.forEach(it => { h += outline(TF.corners(it).map(([x, y]) => scrOf(it, x, y)), 'opacity=".5"'); });
      const b = DOC.aabb(s), [x0, y0] = toScr(b.x0, b.y0), [x1, y1] = toScr(b.x1, b.y1);
      h += `<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" fill="none" class="ol" stroke-dasharray="5 4"/>`;
      if (editing && !busy) {
        const rk = [(x0 + x1) / 2, y0 - 30];
        h += `<line x1="${rk[0]}" y1="${y0}" x2="${rk[0]}" y2="${rk[1]}" class="stem"/>` + knob(rk, 'rot', 'round');
        [[x0, y0, '-1,-1'], [x1, y0, '1,-1'], [x1, y1, '1,1'], [x0, y1, '-1,1']].forEach(([x, y, k]) => h += knob([x, y], 'r:' + k, 'sq'));
      }
    }
    if (st && (st.type === 'marquee' || st.type === 'nodeMarquee') && st.moved) {
      const [ax, ay] = st.s0, [bx, by] = st.s1;
      h += `<rect x="${Math.min(ax, bx)}" y="${Math.min(ay, by)}" width="${Math.abs(bx - ax)}" height="${Math.abs(by - ay)}" style="fill:var(--sel)" fill-opacity=".07" style="stroke:var(--sel)" stroke-dasharray="4 3"/>`;
    }
    overlay.innerHTML = h;
    emit('overlay');
  }
  function warpOverlay(it, c) {
    const W = it.warp, { c: C, r: Rr } = W;
    let h = outline(c, 'stroke-dasharray="4 3" opacity=".4"');
    const toS = (u, v) => scrOf(it, ...TF.uvToWorld(it, ...TF.mapUV(it, u, v)));
    const N = 10; let d = '';
    for (let j = 0; j <= Rr; j++) for (let k = 0; k <= C * N; k++) d += (k ? 'L' : 'M') + P(toS(k / (C * N), j / Rr));
    for (let i = 0; i <= C; i++) for (let k = 0; k <= Rr * N; k++) d += (k ? 'L' : 'M') + P(toS(i / C, k / (Rr * N)));
    h += `<path d="${d}" fill="none" class="mesh"/>`;
    for (let j = 0; j <= Rr; j++) for (let i = 0; i <= C; i++) h += knob(toS(i / C, j / Rr), 'w:' + (j * (C + 1) + i), 'node');
    return h;
  }
  function perspOverlay(it, c) {
    const q = TF.quad(it).map(([u, v]) => scrOf(it, ...TF.uvToWorld(it, u, v)));
    let h = outline(c, 'stroke-dasharray="4 3" opacity=".35"') + `<polygon points="${q.map(P).join(' ')}" fill="rgba(255,95,162,.05)" stroke="#ff5fa2" stroke-width="1.6"/>`;
    const H = TF.sq2q(TF.quad(it)); let d = '';
    const S2 = (u, v) => P(scrOf(it, ...TF.uvToWorld(it, ...TF.hApply(H, u, v))));
    for (let k = 1; k < 4; k++) { const t = k / 4; d += 'M' + S2(t, 0) + 'L' + S2(t, 1) + 'M' + S2(0, t) + 'L' + S2(1, t); }
    h += `<path d="${d}" stroke="#ff5fa2" stroke-opacity=".45" stroke-width="1" fill="none"/>`;
    q.forEach((p, i) => h += knob(p, 'p:' + i, 'pin'));
    return h;
  }

  const schedule = () => { if (!raf) raf = requestAnimationFrame(drawOverlay); };
  const liveQ = new Set(); let liveRaf = 0;
  function liveUpdate(list) { list.forEach(i => liveQ.add(i)); if (!liveRaf) liveRaf = requestAnimationFrame(() => { liveRaf = 0; liveQ.forEach(i => R.syncItem(i)); liveQ.clear(); drawOverlay(); emit('live'); }); }

  /* ================= Node (path) editing ================= */
  // matrix from the shape's viewBox coordinates to the document
  function nodeMatrix(it) {
    const vb = it.vb.split(/[\s,]+/).map(Number);
    return TF.mul(PM(it), TF.mul(TF.matrix(it), TF.mul(TF.T(-it.w / 2, -it.h / 2), TF.mul(TF.S(it.w / vb[2], it.h / vb[3]), TF.T(-vb[0], -vb[1])))));
  }
  const nCount = sub => 1 + (sub.a.length - 2) / 6;
  const aIdx = k => k === 0 ? 0 : 2 + 6 * (k - 1) + 4;
  const isDupClosed = sub => { const n = nCount(sub); if (!sub.z || n < 2) return false; const a = sub.a, i = aIdx(n - 1); return Math.hypot(a[i] - a[0], a[i + 1] - a[1]) < 1e-6; };
  function handlesOf(sub, k) {
    const n = nCount(sub), dup = isDupClosed(sub), out = [];
    if (k >= 1) out.push(['in', 2 + 6 * (k - 1) + 2]); else if (dup) out.push(['in', 2 + 6 * (n - 2) + 2]);
    if (k < n - 1) out.push(['out', 2 + 6 * k]);
    return out;
  }
  function nodesOverlay(it, c) {
    const M = nodeMatrix(it), S2 = (x, y) => toScr(...TF.ap(M, x, y));
    let h = outline(c, 'stroke-dasharray="4 3" opacity=".35"'), d = '', hd = '', knobs = '';
    it.geo.shapes.forEach((subs, e) => subs.forEach((sub, si) => {
      const a = sub.a; if (a.length < 2) return;
      d += 'M' + P(S2(a[0], a[1]));
      for (let i = 2; i + 5 < a.length; i += 6) d += 'C' + P(S2(a[i], a[i + 1])) + ' ' + P(S2(a[i + 2], a[i + 3])) + ' ' + P(S2(a[i + 4], a[i + 5]));
      if (sub.z) d += 'Z';
      const n = nCount(sub), dup = isDupClosed(sub);
      for (let k = 0; k < n; k++) {
        if (dup && k === n - 1) continue;
        const key = `${e}:${si}:${k}`, ai = aIdx(k), ap = S2(a[ai], a[ai + 1]);
        if (nodeSel.has(key)) handlesOf(sub, k).forEach(([dir, ci]) => { const cp = S2(a[ci], a[ci + 1]); hd += `<line x1="${ap[0]}" y1="${ap[1]}" x2="${cp[0]}" y2="${cp[1]}" class="hl"/>`; knobs += knob(cp, `c:${key}:${dir}`, 'ctrl'); });
        knobs += knob(ap, 'n:' + key, 'anchor');
      }
    }));
    return h + `<path d="${d}" fill="none" class="np"/>` + nodeBoxOverlay(it) + hd + knobs;
  }
  const subOf = (it, key) => { const [e, si, k] = key.split(':').map(Number); return { sub: it.geo.shapes[e][si], k }; };
  function moveAnchor(it, key, dx, dy, base) {
    const { sub, k } = subOf(it, key), [e, si] = key.split(':').map(Number), b = base[e][si].a, a = sub.a;
    const n = nCount(sub), dup = isDupClosed({ a: b, z: sub.z });
    const mv = i => { a[i] = b[i] + dx; a[i + 1] = b[i + 1] + dy; };
    mv(aIdx(k)); handlesOf({ a: b, z: sub.z }, k).forEach(([, ci]) => mv(ci));
    if (dup && k === 0) mv(aIdx(n - 1));
  }
  function nodeOp(op) {
    const it = single(); if (!it || !it.geo) return;
    const keys = [...nodeSel];
    if (op === 'delete') {
      if (!keys.length) return;
      const byPath = {};
      keys.forEach(kk => { const [e, si, k] = kk.split(':').map(Number); (byPath[e + ':' + si] = byPath[e + ':' + si] || []).push(k); });
      Object.entries(byPath).forEach(([es, ks]) => {
        const [e, si] = es.split(':').map(Number), sub = it.geo.shapes[e][si];
        ks.sort((x, y) => y - x).forEach(k => {
          const n = nCount(sub); if (n <= 2) { sub.a = []; return; }
          const a = sub.a;
          if (k === 0) { const s1 = a.slice(2, 8); sub.a = [s1[4], s1[5], ...a.slice(8)]; if (sub.z && isDupClosed({ a, z: true })) { const L = sub.a.length; sub.a[L - 2] = sub.a[0]; sub.a[L - 1] = sub.a[1]; } return; }
          if (k === n - 1) { sub.a = a.slice(0, a.length - 6); return; }
          const s = 2 + 6 * (k - 1); // segment k (ends at anchor k) and k+1
          const merged = [a[s], a[s + 1], a[s + 8], a[s + 9], a[s + 10], a[s + 11]];
          sub.a = [...a.slice(0, s), ...merged, ...a.slice(s + 12)];
        });
      });
      it.geo.shapes = it.geo.shapes.map(subs => subs.filter(sb => sb.a.length >= 8));
      nodeSel.clear();
    } else if (op === 'add') {
      const targets = keys.length ? keys : [];
      if (!targets.length) { U.toast(T('node.pickFirst')); return; }
      const byPath = {};
      targets.forEach(kk => { const [e, si, k] = kk.split(':').map(Number); (byPath[e + ':' + si] = byPath[e + ':' + si] || []).push(k); });
      Object.entries(byPath).forEach(([es, ks]) => {
        const [e, si] = es.split(':').map(Number), sub = it.geo.shapes[e][si];
        ks.sort((x, y) => y - x).forEach(k => {
          const n = nCount(sub); const seg = k < n - 1 ? k + 1 : (sub.z ? null : k); if (!seg || seg > n - 1) return;
          const s = 2 + 6 * (seg - 1), a = sub.a, p0 = [a[aIdx(seg - 1)], a[aIdx(seg - 1) + 1]];
          const [c1x, c1y, c2x, c2y, x, y] = a.slice(s, s + 6), L = (u, v) => (u + v) / 2;
          const ax = L(p0[0], c1x), ay = L(p0[1], c1y), bx = L(c1x, c2x), by = L(c1y, c2y), cx = L(c2x, x), cy = L(c2y, y);
          const dx = L(ax, bx), dy = L(ay, by), ex = L(bx, cx), ey = L(by, cy), fx = L(dx, ex), fy = L(dy, ey);
          sub.a = [...a.slice(0, s), ax, ay, dx, dy, fx, fy, ex, ey, cx, cy, x, y, ...a.slice(s + 6)];
        });
      });
      nodeSel.clear();
    } else if (op === 'corner' || op === 'smooth') {
      keys.forEach(kk => {
        const { sub, k } = subOf(it, kk), a = sub.a, ai = aIdx(k), n = nCount(sub), hs = handlesOf(sub, k);
        if (op === 'corner') hs.forEach(([, ci]) => { a[ci] = a[ai]; a[ci + 1] = a[ai + 1]; });
        else {
          const prevK = k > 0 ? k - 1 : (sub.z ? n - 2 : null), nextK = k < n - 1 ? k + 1 : (sub.z ? 1 : null);
          const pp = prevK != null ? [a[aIdx(prevK)], a[aIdx(prevK) + 1]] : [a[ai], a[ai + 1]], np = nextK != null ? [a[aIdx(nextK)], a[aIdx(nextK) + 1]] : [a[ai], a[ai + 1]];
          let tx = np[0] - pp[0], ty = np[1] - pp[1]; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
          hs.forEach(([dir, ci]) => { const ref = dir === 'in' ? pp : np, len = Math.hypot(ref[0] - a[ai], ref[1] - a[ai + 1]) / 3, sg = dir === 'in' ? -1 : 1; a[ci] = a[ai] + tx * len * sg; a[ci + 1] = a[ai + 1] + ty * len * sg; });
        }
      });
    }
    else if (op === 'all') {
      nodeSel.clear(); it.geo.shapes.forEach((subs, e) => subs.forEach((sub, si) => { const n = nCount(sub), dup = isDupClosed(sub); for (let k = 0; k < n; k++) if (!(dup && k === n - 1)) nodeSel.add(`${e}:${si}:${k}`); }));
    } else if (op === 'flipH' || op === 'flipV' || op === 'rot90') {
      if (nodeSel.size < 2) { U.toast(T('node.pickTwo')); return; }
      const b = nodeBox(it), base = clone(it.geo.shapes);
      if (op === 'rot90') {
        const M = nodeMatrix(it), Mi = TF.inv(M), [cx, cy] = TF.ap(M, b.cx, b.cy);
        xformNodes(it, base, (x, y) => { const [X, Y] = TF.ap(M, x, y); return TF.ap(Mi, cx - (Y - cy), cy + (X - cx)); });
      } else xformNodes(it, base, (x, y) => op === 'flipH' ? [2 * b.cx - x, y] : [x, 2 * b.cy - y]);
    }
    R.syncItem(it); drawOverlay(); emit('mode');
  }

  /* ---- transforming a node selection: box with scale / rotate handles, drag inside to move,
     arrow-key nudge, flip, rotate 90° (all in the shape's own coordinates, so it follows the item) ---- */
  let nodeBoxScr = null;   // screen geometry of the node-selection box (for hit-testing and cursors)
  function nodePointIdx(it) {
    const out = new Map();
    nodeSel.forEach(kk => {
      const { sub, k } = subOf(it, kk); if (!sub) return;
      const [e, si] = kk.split(':').map(Number), id = e + ':' + si, set = out.get(id) || new Set();
      set.add(aIdx(k)); handlesOf(sub, k).forEach(([, ci]) => set.add(ci));
      if (k === 0 && isDupClosed(sub)) set.add(aIdx(nCount(sub) - 1));
      out.set(id, set);
    });
    return out;
  }
  function nodeBox(it) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    nodeSel.forEach(kk => { const { sub, k } = subOf(it, kk); if (!sub) return; const i = aIdx(k), x = sub.a[i], y = sub.a[i + 1]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
    return x1 < x0 ? null : { x0, y0, x1, y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
  }
  function xformNodes(it, base, f) {
    it.geo.shapes = clone(base);
    nodePointIdx(it).forEach((set, id) => {
      const [e, si] = id.split(':').map(Number), a = it.geo.shapes[e][si].a, b = base[e][si].a;
      set.forEach(i => { const [x, y] = f(b[i], b[i + 1]); a[i] = x; a[i + 1] = y; });
    });
  }
  function nodeBoxOverlay(it) {
    nodeBoxScr = null;
    if (nodeSel.size < 2 || (st && ['node', 'ctrl', 'nodeMarquee'].includes(st.type))) return '';
    const b = nodeBox(it); if (!b) return '';
    const M = nodeMatrix(it), S2 = (x, y) => toScr(...TF.ap(M, x, y));
    const padX = 9 / (vp.z * (Math.hypot(M[0], M[1]) || 1)), padY = 9 / (vp.z * (Math.hypot(M[2], M[3]) || 1));
    const X0 = b.x0 - padX, X1 = b.x1 + padX, Y0 = b.y0 - padY, Y1 = b.y1 + padY;
    const c = [S2(X0, Y0), S2(X1, Y0), S2(X1, Y1), S2(X0, Y1)], ctr = S2(b.cx, b.cy);
    const wS = Math.hypot(...TF.ap([M[0], M[1], M[2], M[3], 0, 0], b.x1 - b.x0, 0)) * vp.z, hS = Math.hypot(...TF.ap([M[0], M[1], M[2], M[3], 0, 0], 0, b.y1 - b.y0)) * vp.z;
    const at = (hx, hy) => { const u = (hx + 1) / 2, v = (hy + 1) / 2, top = [c[0][0] + (c[1][0] - c[0][0]) * u, c[0][1] + (c[1][1] - c[0][1]) * u], bot = [c[3][0] + (c[2][0] - c[3][0]) * u, c[3][1] + (c[2][1] - c[3][1]) * u]; return [top[0] + (bot[0] - top[0]) * v, top[1] + (bot[1] - top[1]) * v]; };
    nodeBoxScr = { c, ctr, at };
    let h = `<polygon points="${c.map(P).join(' ')}" class="nbox"/>`;
    for (const hy of [-1, 0, 1]) for (const hx of [-1, 0, 1]) {
      if (!hx && !hy) continue;
      if ((hx && wS < 3) || (hy && hS < 3)) continue;   // flat selection: no handle for the collapsed axis
      h += knob(at(hx, hy), `nt:${hx},${hy}`, 'sm');
    }
    const tm = at(0, -1); let nx = tm[0] - ctr[0], ny = tm[1] - ctr[1], nl = Math.hypot(nx, ny);
    if (nl < 1) { nx = c[1][1] - c[0][1]; ny = -(c[1][0] - c[0][0]); nl = Math.hypot(nx, ny) || 1; if ((tm[0] + nx - ctr[0]) * nx + (tm[1] + ny - ctr[1]) * ny < 0) { nx = -nx; ny = -ny; } }
    const rk = [tm[0] + nx / nl * 26, tm[1] + ny / nl * 26];
    h += `<line x1="${tm[0]}" y1="${tm[1]}" x2="${rk[0]}" y2="${rk[1]}" class="stem"/>` + knob(rk, 'ntr', 'round');
    return h;
  }
  const insideNodeBox = (sx, sy) => !!nodeBoxScr && pointInPoly(sx, sy, nodeBoxScr.c);

  /* ================= Snapping & guides ================= */
  const snapV = v => Math.round(v / opts.gridSize) * opts.gridSize;
  function guideTargets(excludeIds) {
    const xs = [], ys = [];
    if (opts.snapCenter) { xs.push(DOC.W / 2); ys.push(DOC.H / 2); }
    if (opts.guides) {
      xs.push(0, DOC.W); ys.push(0, DOC.H);
      DOC.walk(it => { if (it.hide || excludeIds.has(it.id)) return; const b = DOC.aabb([it]); xs.push(b.x0, b.cx, b.x1); ys.push(b.y0, b.cy, b.y1); });
    }
    return { xs, ys };
  }
  function snapMove(b, ox, oy, targets) {
    const thr = 6 / vp.z, guides = []; let bx = null, by = null;
    for (const v of [b.x0, b.cx, b.x1]) for (const t of targets.xs) { const d = t - (v + ox); if (Math.abs(d) <= thr && (bx == null || Math.abs(d) < Math.abs(bx.d))) bx = { d, t }; }
    for (const v of [b.y0, b.cy, b.y1]) for (const t of targets.ys) { const d = t - (v + oy); if (Math.abs(d) <= thr && (by == null || Math.abs(d) < Math.abs(by.d))) by = { d, t }; }
    if (bx) { ox += bx.d; guides.push({ x: bx.t }); } else if (opts.snap) ox = snapV(b.cx + ox) - b.cx;
    if (by) { oy += by.d; guides.push({ y: by.t }); } else if (opts.snap) oy = snapV(b.cy + oy) - b.cy;
    return { ox, oy, guides };
  }

  /* ================= Pointer handling ================= */
  const geo = it => ({ x: it.x, y: it.y, w: it.w, h: it.h, rot: it.rot, skx: it.skx || 0, sky: it.sky || 0, fx: it.fx, fy: it.fy });
  const clone = o => JSON.parse(JSON.stringify(o));
  let lastChain = [];
  function onDown(e) {
    if (e.button === 2) return;
    if (PAINT.reject(e)) return; // a palm on the glass while the pen draws
    retarget = null;
    if (glide) { glide.stop(); glide = null; }
    if (vpFast && !pointers.size) { commitVP(); retarget = { e, at: document.elementFromPoint(e.clientX, e.clientY) || e.target }; }  // the SVG has just moved: look again at what is under the finger
    lastChain = chainAt(e);
    // the hand landed before the pen: the pen wins, whatever the hand had started is taken back
    if (e.pointerType === 'pen' && PAINT.isTool(tool) && [...pointers.values()].some(p => p.type === 'touch')) { PAINT.cancel(); pointers.clear(); st = null; }
    UI.closeFloating();
    stage.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
    if (pointers.size === 2) { clearTimeout(lpTimer); dropMove(); startPinch(); return; }
    if (pointers.size > 2) return;
    const [dx, dy] = toDoc(e.clientX, e.clientY);
    const r = rect(), s0 = [e.clientX - r.left, e.clientY - r.top];
    if (spaceDown || e.button === 1 || tool === 'hand') { st = { type: 'pan', c0: [e.clientX, e.clientY], t0: [vp.tx, vp.ty] }; lockCursor('grabbing'); return; }
    if (tool === 'pen') {
      const u = 1 / vp.z, stab = INK.Stabilizer(pen.auto ? INK.params(pen.set, u).stabR : 0);
      st = { type: 'pen', raw: [], view: [], u, stab, pType: e.pointerType || 'mouse', pMin: 1, pMax: 0, prev: null };
      penPoint(dx, dy, e); drawPenPreview(); return;
    }
    if (PAINT.isTool(tool)) {
      if (e.pointerType === 'touch' && PAINT.fingerPans()) { st = { type: 'pan', c0: [e.clientX, e.clientY], t0: [vp.tx, vp.ty] }; return; }
      if (PAINT.down(e)) st = { type: 'brush' }; return;
    }
    if (tool === 'shape') { st = { type: 'shape', p0: [dx, dy], p1: [dx, dy] }; return; }
    const hEl = targetOf(e).closest && targetOf(e).closest('[data-h]');
    if (hEl) { startHandle(hEl.dataset.h, e, dx, dy); if (st) { st.h = hEl.dataset.h; lockCursor(st.type === 'move' ? 'grabbing' : handleCursor(hEl.dataset.h), e); drawOverlay(); } return; }
    if (mode === 'nodes') {
      const nit = single();
      if (nit && nit.geo && !e.shiftKey && insideNodeBox(s0[0], s0[1])) {
        const [pdx, pdy] = TF.ap(TF.inv(nodeMatrix(nit)), dx, dy);
        st = { type: 'node', it: nit, p0: [pdx, pdy], base: clone(nit.geo.shapes) }; lockCursor('move', e); return;
      }
      if (!e.shiftKey) nodeSel.clear(); st = { type: 'nodeMarquee', s0, s1: s0, moved: false }; drawOverlay(); emit('mode'); return;
    }
    const it = pickTarget(e);
    if ((mode === 'warp' || mode === 'persp') && (!it || !DOC.sel.includes(it.id))) applyMode();
    const additive = e.shiftKey || multiMode;
    // pressing inside the current selection drags the selection (click without moving still selects what is underneath)
    if (it && !additive && !DOC.sel.includes(it.id) && insideSelection(dx, dy) && !(e.ctrlKey || e.metaKey)) return startMove(e, dx, dy, s0, { clickSelect: it.id });
    if (it && !DOC.isLocked(it)) {
      let deselectOnUp = false;
      if (additive) { if (DOC.sel.includes(it.id)) deselectOnUp = true; else { const p = DOC.parentOf(it.id); DOC.select([...DOC.selected().filter(x => DOC.parentOf(x.id) === p).map(x => x.id), it.id]); } }
      else if (!DOC.sel.includes(it.id)) DOC.select([it.id]);
      return startMove(e, dx, dy, s0, { deselectOnUp, hit: it.id });
    }
    if (it && DOC.isLocked(it)) { DOC.select([it.id]); return; }
    if (insideSelection(dx, dy) && !additive) return startMove(e, dx, dy, s0, {});
    if (e.pointerType === 'touch') {
      st = { type: 'pan', c0: [e.clientX, e.clientY], t0: [vp.tx, vp.ty], tap: true };
      clearTimeout(lpTimer); lpTimer = setTimeout(() => { if (st && st.type === 'pan' && st.tap && pointers.size === 1) { st = null; UI.contextMenu(e.clientX, e.clientY, null); } }, 560);
    } else {
      if (!(e.shiftKey || multiMode)) DOC.select([]);
      const kp = DOC.selected()[0];
      st = { type: 'marquee', s0, s1: s0, keep: [...DOC.sel], moved: false, ctx: kp ? DOC.parentOf(kp.id) : null };
    }
  }
  function startMove(e, dx, dy, s0, extra) {
    const s = DOC.selected().filter(i => !DOC.isLocked(i)); if (!s.length) return;
    st = Object.assign({ type: 'move', items: s, base: s.map(geo), p0: [dx, dy], s0, moved: false, b0: DOC.aabb(s), targets: guideTargets(new Set(s.flatMap(i => { const ids = []; DOC.walk(n => { ids.push(n.id); }, [i]); return ids; }))) }, extra);
    if (e.pointerType === 'touch') { clearTimeout(lpTimer); const id = extra.hit || extra.clickSelect || s[0].id; lpTimer = setTimeout(() => { if (st && st.type === 'move' && !st.moved && pointers.size === 1) { st = null; unlockCursor(); UI.contextMenu(e.clientX, e.clientY, id); } }, 520); }
  }
  function startHandle(h, e, dx, dy) {
    const [kind, ...rest] = h.split(':'); const arg = rest.join(':');
    const s = DOC.selected().filter(i => !DOC.isLocked(i)); if (!s.length) return;
    const it = s[0];
    if (kind === 'nt' || kind === 'ntr') {
      if (!it.geo) return;
      const M = nodeMatrix(it), Mi = TF.inv(M), b = nodeBox(it); if (!b) return;
      const p0 = TF.ap(Mi, dx, dy), base = clone(it.geo.shapes);
      if (kind === 'nt') { const [hx, hy] = arg.split(',').map(Number); st = { type: 'nscale', it, hx, hy, b, p0, base, Mi }; }
      else { const c = TF.ap(M, b.cx, b.cy); st = { type: 'nrot', it, c, a0: Math.atan2(dy - c[1], dx - c[0]), base, M, Mi }; }
      return;
    }
    if (kind === 'n' || kind === 'c') {
      const [pdx, pdy] = TF.ap(TF.inv(nodeMatrix(it)), dx, dy);
      if (kind === 'n') {
        if (e.shiftKey) { nodeSel.has(arg) ? nodeSel.delete(arg) : nodeSel.add(arg); }
        else if (!nodeSel.has(arg)) { nodeSel.clear(); nodeSel.add(arg); }
        st = { type: 'node', it, p0: [pdx, pdy], base: clone(it.geo.shapes) }; emit('mode'); return;
      }
      const parts = arg.split(':'), key = parts.slice(0, 3).join(':'), dir = parts[3];
      st = { type: 'ctrl', it, key, dir, base: clone(it.geo.shapes) }; return;
    }
    const P0 = toParent(it, dx, dy);
    if (kind === 'rot') {
      if (s.length === 1) { const c = TF.pivotWorld(it); st = { type: 'rotate', one: true, it, base: geo(it), c, a0: Math.atan2(P0[1] - c[1], P0[0] - c[0]) }; }
      else { const b = DOC.aabb(s); st = { type: 'rotateM', items: s, base: s.map(i => ({ U: TF.unitMatrix(i) })), c: [b.cx, b.cy], a0: Math.atan2(dy - b.cy, dx - b.cx) }; }
      return;
    }
    if (kind === 'piv') { st = { type: 'pivot', it }; return; }
    if (kind === 'w') { st = { type: 'warp', it, idx: +arg, base: it.warp.d.slice(), p0: warpSpace(it, ...P0) }; return; }
    if (kind === 'p') { st = { type: 'persp', it, idx: +arg, base: (it.persp || [0, 0, 0, 0, 0, 0, 0, 0]).slice(), p0: TF.worldToUV(it, ...P0) }; return; }
    const [hx, hy] = arg.split(',').map(Number), edge = !hx || !hy;
    if (kind === 'k' || (kind === 'r' && edge && (e.ctrlKey || e.metaKey) && s.length === 1)) { st = { type: 'skew', it, hx, hy, base: geo(it), p0: P0 }; return; }
    if (kind === 'r' && !edge && (e.ctrlKey || e.metaKey) && s.length === 1 && canDeform(it)) {
      const idx = { '-1,-1': 0, '1,-1': 1, '1,1': 2, '-1,1': 3 }[arg];
      st = { type: 'persp', it, idx, base: (it.persp || [0, 0, 0, 0, 0, 0, 0, 0]).slice(), p0: TF.worldToUV(it, ...P0), quick: true }; return;
    }
    if (s.length === 1) {
      const L = TF.linear(it), [ax, ay] = TF.ap(L, -hx * it.w / 2, -hy * it.h / 2);
      st = { type: 'resize', it, base: geo(it), hx, hy, anchor: [it.x + ax, it.y + ay], center: [it.x, it.y], Linv: TF.inv(L), L };
    } else {
      const b = DOC.aabb(s);
      const anchor = [hx > 0 ? b.x0 : b.x1, hy > 0 ? b.y0 : b.y1], corner = [hx > 0 ? b.x1 : b.x0, hy > 0 ? b.y1 : b.y0];
      st = { type: 'mscale', items: s, base: s.map(i => ({ U: TF.unitMatrix(i) })), anchor, center: [b.cx, b.cy], d0: Math.hypot(corner[0] - anchor[0], corner[1] - anchor[1]), dc: Math.hypot(corner[0] - b.cx, corner[1] - b.cy) };
    }
  }
  function warpSpace(it, px, py) {
    let [u, v] = TF.worldToUV(it, px, py);
    if (!TF.perspIsZero(it.persp)) [u, v] = TF.hApply(TF.hInv(TF.sq2q(TF.quad(it))), u, v);
    return [u, v];
  }
  const restoreUnits = (items, base) => items.forEach((it, i) => { const keep = { px: it.px, py: it.py }; TF.setFromUnit(it, base[i].U); Object.assign(it, keep); });
  function onMove(e) {
    if (!st && !pointers.size && e.pointerType !== 'touch') { hoverCursor(e); return; }
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
    if (!st) return;
    if (st.type === 'pinch' || st.type === 'pinchView') { movePinch(); return; }
    // pen needs every sample; everything else is coalesced to one update per animation frame
    if (st.type === 'brush') return PAINT.move(e);
    if (st.type === 'pen') return moveStep(e);
    pendMove = e;
    if (!moveRaf) moveRaf = requestAnimationFrame(flushMove);
  }
  let pendMove = null, moveRaf = 0;
  function flushMove() { cancelAnimationFrame(moveRaf); moveRaf = 0; const e = pendMove; pendMove = null; if (e && st) moveStep(e); }
  function dropMove() { cancelAnimationFrame(moveRaf); moveRaf = 0; pendMove = null; }
  function moveStep(e) {
    const [dx, dy] = toDoc(e.clientX, e.clientY);
    const r = rect(), sp = [e.clientX - r.left, e.clientY - r.top];
    switch (st.type) {
      case 'pan': {
        const mx = e.clientX - st.c0[0], my = e.clientY - st.c0[1];
        if (Math.hypot(mx, my) > 5) { st.tap = false; clearTimeout(lpTimer); }
        vp.tx = st.t0[0] + mx; vp.ty = st.t0[1] + my; api.userZoomed = true; liveVP(); break;
      }
      case 'move': {
        if (!st.moved && Math.hypot(sp[0] - st.s0[0], sp[1] - st.s0[1]) < (e.pointerType === 'touch' ? 7 : 3)) return;
        if (!st.moved) { st.moved = true; st.deselectOnUp = false; st.clickSelect = null; clearTimeout(lpTimer); lockCursor('grabbing', e); emit('busy'); st.lift = startLift(st.items); }
        let ox = dx - st.p0[0], oy = dy - st.p0[1];
        if (e.shiftKey) { if (Math.abs(ox) > Math.abs(oy)) oy = 0; else ox = 0; }
        const sn = e.altKey ? { ox, oy, guides: [] } : snapMove(st.b0, ox, oy, st.targets);
        st.guides = sn.guides;
        st.items.forEach((it, i) => { DOC.moveWorld(it, sn.ox, sn.oy, st.base[i]); if (!st.lift) R.transformOnly(it); });
        if (st.lift) st.lift.svg.style.transform = `translate(${sn.ox * vp.z}px,${sn.oy * vp.z}px)`;
        schedule(); break;
      }
      case 'resize': {
        const { it, base: b, hx, hy, Linv, L } = st;
        const [px, py] = toParent(it, dx, dy);
        const fromCenter = e.altKey, anchor = fromCenter ? st.center : st.anchor;
        const [vx, vy] = TF.ap(Linv, px - anchor[0], py - anchor[1]), k2 = fromCenter ? 2 : 1;
        let nw = hx ? Math.max(2, hx * vx * k2) : b.w, nh = hy ? Math.max(2, hy * vy * k2) : b.h;
        const corner = hx && hy, keep = corner ? !e.shiftKey : e.shiftKey;
        if (keep) { const k = corner ? Math.max(nw / b.w, nh / b.h) : (hx ? nw / b.w : nh / b.h); nw = Math.max(2, b.w * k); nh = Math.max(2, b.h * k); }
        if (opts.snap && !keep) { if (hx) nw = Math.max(opts.gridSize, snapV(nw)); if (hy) nh = Math.max(opts.gridSize, snapV(nh)); }
        let cx, cy;
        if (fromCenter) [cx, cy] = st.center; else { const [ox, oy] = TF.ap(L, hx * nw / 2, hy * nh / 2); cx = anchor[0] + ox; cy = anchor[1] + oy; }
        Object.assign(it, { w: nw, h: nh, x: cx, y: cy });
        liveUpdate([it]); break;
      }
      case 'mscale': {
        const A = e.altKey ? st.center : st.anchor, d = Math.hypot(dx - A[0], dy - A[1]), k = Math.max(0.02, d / (e.altKey ? st.dc : st.d0));
        const G = TF.mul(TF.T(A[0], A[1]), TF.mul(TF.S(k, k), TF.T(-A[0], -A[1])));
        st.items.forEach((it, i) => { const keep = { px: it.px, py: it.py }; TF.setFromUnit(it, st.base[i].U); Object.assign(it, keep); DOC.applyWorld(it, G); });
        liveUpdate(st.items); break;
      }
      case 'rotate': {
        const { it, base: b } = st, [px, py] = toParent(it, dx, dy);
        let da = (Math.atan2(py - st.c[1], px - st.c[0]) - st.a0) * 180 / Math.PI;
        if (e.shiftKey || opts.snap) da = Math.round((b.rot + da) / 15) * 15 - b.rot;
        const [ox, oy] = U.rot(b.x - st.c[0], b.y - st.c[1], da);
        Object.assign(it, { rot: norm180(b.rot + da), x: st.c[0] + ox, y: st.c[1] + oy });
        R.transformOnly(it); st.angle = it.rot; schedule(); emit('live'); break;
      }
      case 'rotateM': {
        let da = (Math.atan2(dy - st.c[1], dx - st.c[0]) - st.a0) * 180 / Math.PI;
        if (e.shiftKey || opts.snap) da = Math.round(da / 15) * 15;
        const r0 = da * Math.PI / 180, c = Math.cos(r0), s2 = Math.sin(r0), [cx, cy] = st.c;
        const G = [c, s2, -s2, c, cx - c * cx + s2 * cy, cy - s2 * cx - c * cy];
        st.items.forEach((it, i) => { const keep = { px: it.px, py: it.py }; TF.setFromUnit(it, st.base[i].U); Object.assign(it, keep); DOC.applyWorld(it, G); });
        liveUpdate(st.items); break;
      }
      case 'skew': {
        const { it, hx, hy, base: b } = st, [px, py] = toParent(it, dx, dy);
        const [lx, ly] = U.rot(px - st.p0[0], py - st.p0[1], -b.rot);
        const Tn = a => Math.tan(a * Math.PI / 180), A = t => Math.atan(t) * 180 / Math.PI;
        Object.assign(it, { x: b.x, y: b.y, skx: b.skx, sky: b.sky });
        let skx = b.skx, sky = b.sky;
        if (hy) skx = U.clamp(A(Tn(b.skx) + hy * 2 * lx / b.h), -75, 75);
        if (hx) sky = U.clamp(A(Tn(b.sky) + hx * 2 * ly / b.w), -75, 75);
        if (e.shiftKey) { skx = Math.round(skx / 5) * 5; sky = Math.round(sky / 5) * 5; }
        TF.skewAroundPivot(it, skx, sky); liveUpdate([it]); break;
      }
      case 'pivot': {
        const { it } = st, [px, py] = toParent(it, dx, dy);
        const [lx, ly] = TF.ap(TF.inv(TF.boxMatrix(it)), px, py);
        let u = lx / it.w, v = ly / it.h; const thr = 9 / vp.z;
        for (const a of [-.5, 0, .5]) { if (Math.abs((u - a) * it.w) < thr) u = a; if (Math.abs((v - a) * it.h) < thr) v = a; }
        it.px = U.clamp(u, -3, 3); it.py = U.clamp(v, -3, 3); schedule(); break;
      }
      case 'warp': {
        const { it, idx, base } = st, [u, v] = warpSpace(it, ...toParent(it, dx, dy));
        it.warp = Object.assign({}, it.warp, { d: base.slice() });
        it.warp.d[idx * 2] = base[idx * 2] + (u - st.p0[0]); it.warp.d[idx * 2 + 1] = base[idx * 2 + 1] + (v - st.p0[1]);
        liveUpdate([it]); break;
      }
      case 'persp': {
        const { it, idx, base } = st, [u, v] = TF.worldToUV(it, ...toParent(it, dx, dy));
        const p = base.slice(); p[idx * 2] += u - st.p0[0]; p[idx * 2 + 1] += v - st.p0[1];
        if (e.shiftKey) { if (Math.abs(u - st.p0[0]) > Math.abs(v - st.p0[1])) p[idx * 2 + 1] = base[idx * 2 + 1]; else p[idx * 2] = base[idx * 2]; }
        const q = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b], i) => [a + p[i * 2], b + p[i * 2 + 1]]);
        if (TF.quadValid(q)) { it.persp = p; liveUpdate([it]); }
        break;
      }
      case 'node': {
        const { it } = st, [px, py] = TF.ap(TF.inv(nodeMatrix(it)), dx, dy);
        it.geo.shapes = clone(st.base);
        nodeSel.forEach(k => moveAnchor(it, k, px - st.p0[0], py - st.p0[1], st.base));
        liveUpdate([it]); break;
      }
      case 'nscale': {
        const { it, hx, hy, b, p0, base, Mi } = st, [px, py] = TF.ap(Mi, dx, dy), alt = e.altKey;
        const ax = alt ? b.cx : (hx > 0 ? b.x0 : b.x1), ay = alt ? b.cy : (hy > 0 ? b.y0 : b.y1);
        const fx = d => Math.abs(d) < 1e-6 ? null : d;
        let sx = hx && fx(p0[0] - ax) ? (px - ax) / (p0[0] - ax) : 1, sy = hy && fx(p0[1] - ay) ? (py - ay) / (p0[1] - ay) : 1;
        if (e.shiftKey) { if (hx && hy) { const m = Math.max(Math.abs(sx), Math.abs(sy)); sx = Math.sign(sx || 1) * m; sy = Math.sign(sy || 1) * m; } else if (hx) sy = Math.abs(sx); else sx = Math.abs(sy); }
        st.sx = sx; st.sy = sy;
        xformNodes(it, base, (x, y) => [ax + (x - ax) * sx, ay + (y - ay) * sy]);
        liveUpdate([it]); break;
      }
      case 'nrot': {
        const { it, c, a0, base, M, Mi } = st;
        let da = Math.atan2(dy - c[1], dx - c[0]) - a0;
        if (e.shiftKey) da = Math.round(da / (Math.PI / 12)) * (Math.PI / 12);
        st.angle = da * 180 / Math.PI;
        const co = Math.cos(da), si = Math.sin(da);
        xformNodes(it, base, (x, y) => { const [X, Y] = TF.ap(M, x, y), vx = X - c[0], vy = Y - c[1]; return TF.ap(Mi, c[0] + vx * co - vy * si, c[1] + vx * si + vy * co); });
        liveUpdate([it]); break;
      }
      case 'ctrl': {
        const { it, key, dir } = st, [px, py] = TF.ap(TF.inv(nodeMatrix(it)), dx, dy);
        it.geo.shapes = clone(st.base);
        const { sub, k } = subOf(it, key), a = sub.a, ai = aIdx(k), hs = handlesOf(sub, k);
        const mine = hs.find(h => h[0] === dir), other = hs.find(h => h[0] !== dir);
        a[mine[1]] = px; a[mine[1] + 1] = py;
        if (other && !e.altKey) {
          const b = st.base[key.split(':')[0]][key.split(':')[1]].a;
          const ox = b[other[1]] - b[ai], oy = b[other[1] + 1] - b[ai + 1], len = Math.hypot(ox, oy);
          const ox0 = b[mine[1]] - b[ai], oy0 = b[mine[1] + 1] - b[ai + 1];
          const smooth = Math.abs(ox * oy0 - oy * ox0) < 1e-3 * Math.max(1, len * Math.hypot(ox0, oy0)) && ox * ox0 + oy * oy0 < 0;
          if (smooth && len > 1e-6) { const vx = px - a[ai], vy = py - a[ai + 1], vl = Math.hypot(vx, vy) || 1; a[other[1]] = a[ai] - vx / vl * len; a[other[1] + 1] = a[ai + 1] - vy / vl * len; }
        }
        liveUpdate([it]); break;
      }
      case 'nodeMarquee': case 'marquee': {
        st.s1 = sp; st.moved = Math.hypot(sp[0] - st.s0[0], sp[1] - st.s0[1]) > 3;
        if (st.moved && st.type === 'marquee') {
          const [ax, ay] = toDoc(st.s0[0] + r.left, st.s0[1] + r.top);
          const x0 = Math.min(ax, dx), x1 = Math.max(ax, dx), y0 = Math.min(ay, dy), y1 = Math.max(ay, dy);
          const hits = DOC.listOf(st.ctx && DOC.find(st.ctx.id) ? st.ctx : null).filter(it => { if (it.lock || it.hide) return false; const b = DOC.aabb([it]); return b.x0 < x1 && b.x1 > x0 && b.y0 < y1 && b.y1 > y0; }).map(i => i.id);
          DOC.select([...new Set([...st.keep, ...hits])]);
        }
        if (st.moved && st.type === 'nodeMarquee') {
          const it = single(); if (it && it.geo) {
            const M = nodeMatrix(it), x0 = Math.min(st.s0[0], sp[0]), x1 = Math.max(st.s0[0], sp[0]), y0 = Math.min(st.s0[1], sp[1]), y1 = Math.max(st.s0[1], sp[1]);
            it.geo.shapes.forEach((subs, e2) => subs.forEach((sub, si) => { const n = nCount(sub); for (let k = 0; k < n; k++) { const ai = aIdx(k), [sx, sy] = toScr(...TF.ap(M, sub.a[ai], sub.a[ai + 1])); if (sx >= x0 && sx <= x1 && sy >= y0 && sy <= y1) nodeSel.add(`${e2}:${si}:${k}`); } }));
          }
        }
        schedule(); break;
      }
      case 'pen': {
        const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : null;
        if (evs && evs.length > 1) evs.forEach(ce => { const [cx, cy] = toDoc(ce.clientX, ce.clientY); penPoint(cx, cy, ce); });
        else penPoint(dx, dy, e);
        if (!st.raf) st.raf = requestAnimationFrame(() => { if (st && st.type === 'pen') { st.raf = 0; drawPenPreview(); } });
        break;
      }
      case 'shape': st.p1 = [dx, dy]; st.sq = e.shiftKey; drawShapePreview(); break;
    }
  }
  function endInteraction() { endLift(); unlockCursor(); stage.classList.remove('panning'); }

  /* Lifted drag layer: while top-level items are dragged they are moved (not copied) into their own
     composited <svg> and translated with CSS, so the rest of the artwork is not re-rasterised on every
     frame. Placeholders keep their exact stacking position; everything is put back on release/cancel. */
  let lift = null;
  function startLift(items) {
    if (lift || !items.length || items.some(i => DOC.parentOf(i.id))) return null;
    const nodes = items.map(i => (R.nodes.get(i.id) || {}).g).filter(n => n && n.parentNode);
    if (nodes.length !== items.length) return null;
    nodes.sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) ? -1 : 1);
    const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'liftLayer'); svg.setAttribute('aria-hidden', 'true');
    const g = document.createElementNS(NS, 'g'); g.setAttribute('transform', vpG.getAttribute('transform') || ''); svg.appendChild(g);
    const marks = nodes.map(n => { const ph = document.createComment('lift'); n.replaceWith(ph); g.appendChild(n); return { n, ph }; });
    stage.after(svg);
    lift = { svg, g, marks, items: items.slice() };
    return lift;
  }
  function endLift() {
    if (!lift) return;
    const L = lift; lift = null;
    L.marks.forEach(({ n, ph }) => { if (ph.parentNode) { if (n.parentNode === L.g) ph.replaceWith(n); else ph.remove(); } });
    L.items.forEach(it => R.transformOnly(it));
    L.svg.remove();
  }
  function onUp(e) {
    if (!pointers.has(e.pointerId)) return;
    if (pendMove && pendMove.pointerId === e.pointerId && e.type !== 'pointercancel') flushMove(); else dropMove();
    pointers.delete(e.pointerId);
    clearTimeout(lpTimer);
    if (!st) { endInteraction(); return; }
    if (st.type === 'pinch' || st.type === 'pinchView') {
      if (pointers.size < 2) { if (st.type === 'pinchView') commitVP(); if (st.type === 'pinch') { st.items.forEach(i => DOC.fitAncestors(i.id)); DOC.commit(); DOC.emit('items'); } st = null; endInteraction(); drawOverlay(); emit('idle'); }
      return;
    }
    const s = st; st = null; endInteraction();
    const fitCommit = list => { list.forEach(i => DOC.fitAncestors(i.id)); DOC.commit(); DOC.emit('items'); };
    switch (s.type) {
      case 'pan': commitVP(); if (s.tap && tool !== 'hand') DOC.select([]); break;
      case 'brush': PAINT.up(e); break;
      case 'move': if (s.moved) fitCommit(s.items); else if (s.clickSelect) DOC.select([s.clickSelect]); else if (s.deselectOnUp) DOC.toggleSel(s.hit); break;
      case 'resize': case 'rotate': case 'skew': case 'pivot': fitCommit([s.it]); break;
      case 'mscale': case 'rotateM': fitCommit(s.items); break;
      case 'warp': case 'persp': if (s.quick) fitCommit([s.it]); else DOC.emit('items'); break;
      case 'node': case 'ctrl': case 'nscale': case 'nrot': DOC.emit('items'); emit('mode'); break;
      case 'nodeMarquee': emit('mode'); break;
      case 'pen': { cancelAnimationFrame(s.raf); const [ex, ey] = toDoc(e.clientX, e.clientY); if (e.type !== 'pointercancel' && s.raw.length) s.raw.push([ex, ey, s.raw[s.raw.length - 1][2]]); finishPen(s); break; }
      case 'shape': finishShape(s); break;
    }
    drawOverlay(); emit('idle'); hoverCursor(e);
  }
  const norm180 = a => { a = ((a + 180) % 360 + 360) % 360 - 180; return Math.abs(a) < 1e-6 ? 0 : a; };

  /* ================= Two-finger gestures ================= */
  function pinchInfo() { const [a, b] = [...pointers.values()]; return { d: Math.hypot(b.x - a.x, b.y - a.y), ang: Math.atan2(b.y - a.y, b.x - a.x), m: [(a.x + b.x) / 2, (a.y + b.y) / 2] }; }
  function startPinch() {
    const prev = st, info = pinchInfo(), s = DOC.selected().filter(i => !DOC.isLocked(i));
    let onItems = false;
    if (s.length && mode === 'free' && !PAINT.isTool(tool)) {
      if (prev && ['move', 'resize', 'rotate'].includes(prev.type)) onItems = true;
      else { const b = DOC.aabb(s), [mx, my] = toDoc(...info.m); onItems = mx > b.x0 - 24 && mx < b.x1 + 24 && my > b.y0 - 24 && my < b.y1 + 24; }
    }
    if (prev && prev.type === 'pen') drawLayer.innerHTML = '';
    if (prev && prev.type === 'brush') PAINT.cancel();
    if (prev && prev.type === 'move' && prev.base) { prev.items.forEach((it, i) => Object.assign(it, prev.base[i])); endLift(); }
    unlockCursor();
    if (onItems) { const b = DOC.aabb(s); st = { type: 'pinch', items: s, base: s.map(i => ({ U: TF.unitMatrix(i) })), c: [b.cx, b.cy], i0: info, m0: toDoc(...info.m) }; emit('busy'); }
    else st = { type: 'pinchView', i0: info, z0: vp.z, d0: toDoc(...info.m) };
  }
  function movePinch() {
    const info = pinchInfo(), k = info.d / Math.max(1, st.i0.d);
    if (st.type === 'pinchView') {
      const r = rect(); vp.z = U.clamp(st.z0 * k, 0.1, 16);
      vp.tx = info.m[0] - r.left - st.d0[0] * vp.z; vp.ty = info.m[1] - r.top - st.d0[1] * vp.z; api.userZoomed = true; liveVP(); return;
    }
    const da = (info.ang - st.i0.ang), m = toDoc(...info.m), [cx, cy] = st.c, c = Math.cos(da) * k, s2 = Math.sin(da) * k;
    const off = [m[0] - st.m0[0], m[1] - st.m0[1]];
    const G = [c, s2, -s2, c, cx - c * cx + s2 * cy + off[0], cy - s2 * cx - c * cy + off[1]];
    st.items.forEach((it, i) => { const keep = { px: it.px, py: it.py }; TF.setFromUnit(it, st.base[i].U); Object.assign(it, keep); DOC.applyWorld(it, G); });
    liveUpdate(st.items);
  }

  /* ================= Transform modes ================= */
  function toEditableShape(it) {
    if (it.geo) return true;
    const src = DOC.source(it); let s = src.s;
    if (it.style) s = R.applyStyle(s, it.style, it, src.vb);
    if (TF.isDeformed(it)) s = TF.deform(TF.prepare(src.vb, s), it);
    const g = TF.geoFrom(src.vb, s);
    if (!g.shapes.length) return false;
    const meta = it.ref && AS.meta(it.ref);
    if (!it.name && !it.nameKey && meta) it.name = AS.label(meta);
    if (meta) it.from = meta.src;
    Object.assign(it, { kind: 'shape', vb: src.vb, geo: g, warp: null, persp: null }); delete it.ref; delete it.s; delete it.style;
    return true;
  }
  function setMode(m) {
    if (m === mode) return;
    if (mode === 'warp' || mode === 'persp' || mode === 'nodes') applyMode(true);
    const it = single();
    if ((m === 'warp' || m === 'persp' || m === 'nodes') && !canDeform(it)) { U.toast(T(it && it.kind === 'group' ? 'toast.noGroupDeform' : 'toast.pickOne')); return; }
    if (m === 'warp' || m === 'persp' || m === 'nodes') {
      if (tool !== 'select') setTool('select');
      modeSnap = { id: it.id, json: clone(it) };
      if (m === 'warp' && !it.warp) it.warp = TF.newWarp(3, 3);
      if (m === 'nodes') { if (!toEditableShape(it)) { U.toast(T('toast.noPaths')); modeSnap = null; return; } nodeSel.clear(); R.syncItem(it); }
    }
    mode = m; drawOverlay(); emit('mode');
  }
  function applyMode(silent) {
    if (mode !== 'warp' && mode !== 'persp' && mode !== 'nodes') { if (mode === 'skew') { mode = 'free'; emit('mode'); } return; }
    const it = modeSnap && DOC.find(modeSnap.id);
    if (it) { if (TF.warpIsZero(it.warp)) it.warp = null; if (TF.perspIsZero(it.persp)) it.persp = null; R.syncItem(it); DOC.fitAncestors(it.id); }
    if (it && it.geo && it.ink) delete it.ink;   // edited by hand: the stored pen samples no longer describe it
    mode = 'free'; modeSnap = null; nodeSel.clear(); DOC.commit(); if (!silent) DOC.emit('items'); drawOverlay(); emit('mode');
  }
  function cancelMode() {
    if (mode !== 'warp' && mode !== 'persp' && mode !== 'nodes') return;
    const it = modeSnap && DOC.find(modeSnap.id);
    if (it) { Object.keys(it).forEach(k => delete it[k]); Object.assign(it, modeSnap.json); R.syncItem(it); }
    mode = 'free'; modeSnap = null; nodeSel.clear(); DOC.emit('items'); drawOverlay(); emit('mode');
  }
  function warpRes(dc, dr) {
    const it = single(); if (!it || !it.warp) return;
    it.warp = TF.resampleWarp(it.warp, U.clamp(it.warp.c + dc, 1, 8), U.clamp(it.warp.r + dr, 1, 8)); R.syncItem(it); drawOverlay(); emit('mode');
  }
  function setDeform(it, patch, commit) {
    Object.assign(it, patch); R.syncItem(it); drawOverlay();
    if (commit) { if (mode !== 'warp' && mode !== 'persp') { if (TF.warpIsZero(it.warp)) it.warp = null; if (TF.perspIsZero(it.persp)) it.persp = null; DOC.commit(); } DOC.emit('items'); }
  }

  /* ================= Pen & shapes ================= */
  /* ---- vector pen (see INK in 052_ink.js) ---- */
  const hasPressure = s => s.pType === 'pen' && s.pMax - s.pMin > 0.05;
  function penPoint(x, y, e) {
    let pr = e.pressure; if (!(pr > 0)) pr = 0.5;
    if (st.pType === 'pen') { st.pMin = Math.min(st.pMin, pr); st.pMax = Math.max(st.pMax, pr); }
    // raw = real pointer samples (corners are found on these); view = stabilised line shown while drawing
    const last = st.raw[st.raw.length - 1];
    if (last && Math.hypot(x - last[0], y - last[1]) < 0.35 * st.u) { last[2] = pr; return; }
    st.raw.push([x, y, pr]);
    const q = st.stab.push(x, y, pr); if (q) st.view.push(q.slice());
  }
  // live preview: appended incrementally (no full rebuild per event); with pressure, segments are
  // bucketed into a few stroke widths so the width follows the pen while drawing
  function drawPenPreview() {
    if (!st || st.type !== 'pen') return;
    const raw = st.view; if (!raw.length) return;
    if (!st.pv) {
      drawLayer.innerHTML = ''; st.pv = { n: 0, paths: {} };
    }
    const pv = st.pv, pres = pen.pressure && hasPressure(st);
    const pathFor = k => {
      if (!pv.paths[k]) { const el = document.createElementNS(NS, 'path'); el.setAttribute('fill', 'none'); el.setAttribute('stroke', pen.color); el.setAttribute('stroke-linecap', 'round'); el.setAttribute('stroke-linejoin', 'round'); el.setAttribute('stroke-width', U.r2(pres ? pen.width * (0.18 + 0.82 * Math.pow(k / 8, 0.75)) : pen.width)); drawLayer.appendChild(el); pv.paths[k] = { el, d: '' }; }
      return pv.paths[k];
    };
    if (raw.length === 1 && !pv.n) { const P0 = pathFor(pres ? Math.round(raw[0][2] * 8) : 8); P0.d = `M${U.r2(raw[0][0])} ${U.r2(raw[0][1])}h.01`; P0.el.setAttribute('d', P0.d); pv.n = 1; return; }
    const touched = new Set();
    for (let i = Math.max(1, pv.n); i < raw.length; i++) {
      const a = raw[i - 1], b = raw[i], k = pres ? Math.max(1, Math.round((a[2] + b[2]) / 2 * 8)) : 8, P1 = pathFor(k);
      const m0 = i > 1 ? [(raw[i - 2][0] + a[0]) / 2, (raw[i - 2][1] + a[1]) / 2] : a, m1 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      P1.d += `M${U.r2(m0[0])} ${U.r2(m0[1])}Q${U.r2(a[0])} ${U.r2(a[1])} ${U.r2(m1[0])} ${U.r2(m1[1])}`; touched.add(P1);
    }
    pv.n = raw.length;
    touched.forEach(P1 => P1.el.setAttribute('d', P1.d));
  }
  function finishPen(s) {
    drawLayer.innerHTML = '';
    let raw = s.raw; if (!raw.length) return;
    if (raw.length > 4000) raw = INK.resample(raw, (raw.length / 3000) * 0.6 * s.u);
    const pres = pen.pressure && hasPressure(s), set = pen.auto ? Object.assign({}, pen.set) : Object.assign({}, INK.PRESETS.off);
    const built = INK.build(raw, { set, u: s.u, width: pen.width, color: pen.color, pressure: pres });
    const pad = 2 * s.u, b = built.bbox, x0 = b.x0 - pad, y0 = b.y0 - pad, w = b.x1 - b.x0 + 2 * pad, h = b.y1 - b.y0 + 2 * pad;
    const ink = { raw: raw.map(p => [U.r2(p[0] - x0), U.r2(p[1] - y0), Math.round(p[2] * 100) / 100]), w: pen.width, c: pen.color, pr: pres, u: s.u, set };
    DOC.addShape({ nameKey: 'shape.stroke', vb: `0 0 ${U.r2(w)} ${U.r2(h)}`, s: built.markup(x0, y0), x: x0 + w / 2, y: y0 + h / 2, w, h, ink });
  }
  /* regenerate a pen stroke from its stored samples (re-smoothing, width, colour); grows the viewBox
     if needed without moving the artwork */
  function inkApply(it, patch, commit = true) {
    if (!it || !it.ink || it.geo) return false;
    const ink = it.ink = Object.assign({}, it.ink, patch);
    const built = INK.build(ink.raw, { set: ink.set, u: ink.u, width: ink.w, color: ink.c, pressure: ink.pr, brush: ink.b, rg: ink.rg });
    const vb = it.vb.split(/[\s,]+/).map(Number), b = built.bbox, pad = 2 * ink.u;
    const nx0 = Math.min(vb[0], b.x0 - pad), ny0 = Math.min(vb[1], b.y0 - pad), nx1 = Math.max(vb[0] + vb[2], b.x1 + pad), ny1 = Math.max(vb[1] + vb[3], b.y1 + pad);
    if (nx0 < vb[0] - 1e-6 || ny0 < vb[1] - 1e-6 || nx1 > vb[0] + vb[2] + 1e-6 || ny1 > vb[1] + vb[3] + 1e-6) {
      const kx = it.w / vb[2], ky = it.h / vb[3], ocx = vb[0] + vb[2] / 2, ocy = vb[1] + vb[3] / 2, ncx = (nx0 + nx1) / 2, ncy = (ny0 + ny1) / 2;
      const [ox, oy] = TF.ap(TF.linear(it), (ncx - ocx) * kx, (ncy - ocy) * ky);
      it.x += ox; it.y += oy; it.w = (nx1 - nx0) * kx; it.h = (ny1 - ny0) * ky;
      it.vb = `${U.r2(nx0)} ${U.r2(ny0)} ${U.r2(nx1 - nx0)} ${U.r2(ny1 - ny0)}`;
    }
    it.s = built.markup(0, 0);
    R.syncItem(it); DOC.fitAncestors(it.id);
    if (commit) { DOC.commit(); DOC.emit('items'); } else drawOverlay();
    return true;
  }
  /* smooth any path item again: pen strokes are rebuilt from their samples, other shapes are
     converted to editable paths and each sub-path is re-fitted */
  function smoothItem(it, set) {
    if (!it || it.kind === 'group' || it.kind === 'paint' || DOC.isLocked(it)) return false;
    if (it.ink && !it.geo) return inkApply(it, { set: Object.assign({}, set) });
    if (mode !== 'nodes' && !toEditableShape(it)) { U.toast(T('toast.noPaths')); return false; }
    if (!it.geo) return false;
    const M = nodeMatrix(it), u = 1 / (vp.z * Math.sqrt(Math.abs(M[0] * M[3] - M[1] * M[2])) || 1);
    it.geo.shapes.forEach(subs => subs.forEach(sb => { sb.a = INK.smoothSub(sb.a, !!sb.z, set, u); }));
    nodeSel.clear(); R.syncItem(it); DOC.fitAncestors(it.id);
    if (mode !== 'nodes') { DOC.commit(); DOC.emit('items'); } else { drawOverlay(); emit('mode'); }
    return true;
  }
  const SHAPES = {
    circle: c => `<circle cx="50" cy="50" r="50" fill="${c}"/>`,
    rect: c => `<rect width="100" height="100" rx="18" fill="${c}"/>`,
    tri: c => `<path d="M50 4 98 92H2z" fill="${c}" stroke="${c}" stroke-width="6" stroke-linejoin="round"/>`,
    star: c => `<path d="m50 2 14.7 30.3 33.3 4.6-24.2 23.3 5.9 33.1L50 77.6 20.3 93.3l5.9-33.1L2 36.9l33.3-4.6z" fill="${c}" stroke="${c}" stroke-width="3" stroke-linejoin="round"/>`,
    heart: c => `<path d="M50 94S2 64 2 32C2 15 14 4 28 4c10 0 18 6 22 14 4-8 12-14 22-14 14 0 26 11 26 28 0 32-48 62-48 62z" fill="${c}"/>`,
    sparkle: c => `<path d="M50 0c4 30 16 42 50 50-34 8-46 20-50 50-4-30-16-42-50-50C34 42 46 30 50 0z" fill="${c}"/>`,
    drop: c => `<path d="M50 0S14 44 14 66a36 36 0 0 0 72 0C86 44 50 0 50 0z" fill="${c}"/>`,
    bubble: c => `<path d="M14 4h72a12 12 0 0 1 12 12v48a12 12 0 0 1-12 12H42L22 96V76h-8A12 12 0 0 1 2 64V16A12 12 0 0 1 14 4z" fill="${c}"/>`,
    ring: c => `<circle cx="50" cy="50" r="42" fill="none" stroke="${c}" stroke-width="14"/>`,
    blob: c => `<path d="M52 3c22 0 44 12 46 38s-12 52-42 56S2 84 2 54 30 3 52 3z" fill="${c}"/>`,
    cloud: c => `<path d="M26 86a24 24 0 0 1-2-48 28 28 0 0 1 52-8 22 22 0 0 1 2 44v12z" fill="${c}"/>`,
    bolt: c => `<path d="M60 0 10 58h32l-8 42 56-62H56z" fill="${c}"/>`,
  };
  function shapeBox(s) {
    let w = Math.abs(s.p1[0] - s.p0[0]), h = Math.abs(s.p1[1] - s.p0[1]);
    if (w * vp.z < 6 && h * vp.z < 6) return null;
    if (s.sq) w = h = Math.max(w, h);
    const sx = Math.sign(s.p1[0] - s.p0[0]) || 1, sy = Math.sign(s.p1[1] - s.p0[1]) || 1;
    return { x: s.p0[0] + sx * w / 2, y: s.p0[1] + sy * h / 2, w: Math.max(w, 4), h: Math.max(h, 4) };
  }
  function drawShapePreview() {
    const b = shapeBox(st); if (!b) { drawLayer.innerHTML = ''; return; }
    drawLayer.innerHTML = `<svg x="${b.x - b.w / 2}" y="${b.y - b.h / 2}" width="${b.w}" height="${b.h}" viewBox="0 0 100 100" preserveAspectRatio="none" overflow="visible" opacity=".7">${SHAPES[shapeOpt.kind](shapeOpt.color)}</svg>`;
  }
  function finishShape(s) {
    drawLayer.innerHTML = '';
    const b = shapeBox(s) || { x: s.p0[0], y: s.p0[1], w: 140, h: 140 };
    DOC.addShape({ nameKey: 'shape.' + shapeOpt.kind, vb: '0 0 100 100', s: SHAPES[shapeOpt.kind](shapeOpt.color), x: b.x, y: b.y, w: b.w, h: b.h });
    setTool('select');
  }

  /* ================= Tools & options ================= */
  function setTool(t) {
    if (t !== 'select' && (mode === 'warp' || mode === 'persp' || mode === 'nodes')) applyMode();
    tool = t; unlockCursor();
    setStageCursor(t === 'hand' ? 'grab' : t === 'pen' || PAINT.isTool(t) ? 'draw' : t === 'shape' ? 'cross' : 'select');
    drawOverlay(); emit('tool');
  }
  function setOpt(k, v) {
    opts[k] = v; U.store.set('em.opts', opts);
    document.getElementById('gridLayer').style.display = opts.grid ? '' : 'none';
    const gp = document.getElementById('gridP'); gp.setAttribute('width', opts.gridSize); gp.setAttribute('height', opts.gridSize); gp.firstElementChild.setAttribute('d', `M${opts.gridSize} 0H0V${opts.gridSize}`);
    const g4 = opts.gridSize * 4, p4 = document.getElementById('gridP4'); p4.setAttribute('width', g4); p4.setAttribute('height', g4); p4.firstElementChild.setAttribute('d', `M${g4} 0H0V${g4}`);
    document.getElementById('artboard').setAttribute('fill', opts.bg === 'white' ? '#fff' : opts.bg === 'dark' ? '#2b2838' : 'url(#checker)');
    document.getElementById('canvasWrap').classList.toggle('bg-dark', opts.bg === 'dark');
    document.documentElement.classList.toggle('reduce', !!opts.reduce); LOD.stale();
    emit('opts');
  }

  /* ================= Keyboard ================= */
  function onKey(e) {
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable) return;
    if (document.getElementById('modal').classList.contains('show')) { if (e.key === 'Escape') IO.closeModal(); return; }
    if (UI.floatingOpen()) { if (e.key === 'Escape') UI.closeFloating(); return; }
    const mod = e.ctrlKey || e.metaKey, k = KEYS.of(e);
    if (e.key === ' ') { spaceDown = true; e.preventDefault(); if (!st) setStageCursor('grab'); return; }
    if (mod && k === 'z') { e.preventDefault(); cancelMode(); e.shiftKey ? DOC.redo() : DOC.undo(); return; }
    if (mod && k === 'y') { e.preventDefault(); DOC.redo(); return; }
    if (mod && k === 'd') { e.preventDefault(); DOC.duplicate(); return; }
    if (mod && k === 'c') { DOC.copy(); return; }
    if (mod && k === 'x') { DOC.copy(); DOC.remove(); return; }
    if (mod && k === 'v') { e.preventDefault(); DOC.paste(); return; }
    if (mod && k === 'a') { e.preventDefault(); if (mode === 'nodes') nodeOp('all'); else DOC.selectAll(); return; }
    if (mod && k === 'g') { e.preventDefault(); e.shiftKey ? DOC.ungroup() : DOC.group(); return; }
    if (mod && k === 'e') { e.preventDefault(); EXT.merge(); return; }
    if (mod && k === 's') { e.preventDefault(); IO.quickSave(); return; }
    if (mod && (k === '=' || k === '+')) { e.preventDefault(); zoomTo(vp.z * 1.25); return; }
    if (mod && k === '-') { e.preventDefault(); zoomTo(vp.z / 1.25); return; }
    if (mod) return;
    if (e.key === 'Enter') { if (mode !== 'free') { applyMode(); return; } const it = single(); if (it && it.kind === 'group' && it.children.length) { DOC.select([it.children[it.children.length - 1].id]); return; } }
    if (e.key === 'Escape') {
      if (mode === 'warp' || mode === 'persp' || mode === 'nodes') cancelMode();
      else if (mode === 'skew') setMode('free');
      else if (tool !== 'select') setTool('select');
      else { const it = DOC.selected()[0], p = it && DOC.parentOf(it.id); DOC.select(p ? [p.id] : []); }
      return;
    }
    if (mode === 'nodes' && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); nodeOp('delete'); return; }
    if (e.key === 'Delete' || e.key === 'Backspace') { if (DOC.sel.length) { e.preventDefault(); DOC.remove(); } return; }
    if (mode === 'nodes' && e.key.startsWith('Arrow') && nodeSel.size) {
      const it = single(); if (!it || !it.geo) return;
      e.preventDefault(); const d = e.shiftKey ? 10 : opts.nudge;
      const [ox, oy] = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key];
      const Mi = TF.inv(nodeMatrix(it)), o = TF.ap(Mi, 0, 0), q = TF.ap(Mi, ox, oy), base = clone(it.geo.shapes);
      nodeSel.forEach(kk => moveAnchor(it, kk, q[0] - o[0], q[1] - o[1], base));
      R.syncItem(it); drawOverlay(); emit('live'); return;
    }
    if (mode === 'nodes' && e.shiftKey && (k === 'h' || k === 'v')) { nodeOp(k === 'h' ? 'flipH' : 'flipV'); return; }
    if (e.key.startsWith('Arrow')) {
      const s = DOC.selected().filter(i => !DOC.isLocked(i)); if (!s.length) return;
      e.preventDefault(); const d = e.shiftKey ? 10 : opts.nudge;
      const [ox, oy] = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key];
      s.forEach(it => DOC.moveWorld(it, ox, oy)); DOC.emit('items'); nudgeCommit(s); return;
    }
    if (PAINT.isTool(tool) && (k === ']' || k === '[')) { STUDIO.nudgeSize(k === ']' ? 1 : -1, e.shiftKey); return; }
    if (k === ']') DOC.reorder(e.shiftKey ? 'top' : 1);
    else if (k === '[') DOC.reorder(e.shiftKey ? 'bottom' : -1);
    else if (k === 'h' && e.shiftKey) DOC.flip('h');
    else if (k === 'v' && e.shiftKey) DOC.flip('v');
    else if (k === 'v') setTool('select');
    else if (k === 'p') setTool('pen');
    else if (k === 'b') setTool('brush');
    else if (k === 'x') setTool('erase');
    else if (k === 'u') setTool('smudge');
    else if (k === 's') setTool('shape');
    else if (k === 'h') setTool('hand');
    else if (k === 'o') { pivotEdit = !pivotEdit; drawOverlay(); emit('mode'); }
    else if (k === 't') setMode('free');
    else if (k === 'k') setMode('skew');
    else if (k === 'w') setMode(mode === 'warp' ? 'free' : 'warp');
    else if (k === 'e') setMode(mode === 'persp' ? 'free' : 'persp');
    else if (k === 'a') setMode(mode === 'nodes' ? 'free' : 'nodes');
    else if (k === '0') fit(0, true);
    else if (k === '=' || k === '+') zoomTo(vp.z * 1.25);
    else if (k === '-') zoomTo(vp.z / 1.25);
    else if (k === 'g') setOpt('grid', !opts.grid);
  }
  let nudged = [];
  const nudgeCommit = s => { nudged = s; nudgeDeb(); };
  const nudgeDeb = U.debounce(() => { nudged.forEach(i => DOC.find(i.id) && DOC.fitAncestors(i.id)); DOC.commit(); }, 400);

  function init() {
    stage = document.getElementById('stage'); vpG = document.getElementById('vp'); overlay = document.getElementById('overlay'); ovl = document.getElementById('ovl');
    drawLayer = document.getElementById('drawLayer'); wrap = document.getElementById('canvasWrap');
    const on2 = (ev, fn, o) => { stage.addEventListener(ev, fn, o); ovl.addEventListener(ev, fn, o); };
    on2('pointerdown', onDown);
    CURSOR.on(() => { const c = stageCur; stageCur = null; setStageCursor(c || 'select'); });
    on2('pointermove', onMove);
    on2('pointerup', onUp);
    on2('pointercancel', onUp);
    on2('pointerleave', () => { if (!st) { hoverH = null; overlay.querySelectorAll('.hk.hov').forEach(n => n.classList.remove('hov')); } });
    on2('lostpointercapture', e => { if (pointers.has(e.pointerId)) onUp(e); });
    window.addEventListener('blur', () => { unlockCursor(); spaceDown = false; });
    on2('wheel', e => {
      e.preventDefault(); const r = rect();
      if (e.ctrlKey || e.metaKey || e.deltaMode === 1 || (Math.abs(e.deltaY) >= 50 && e.deltaX === 0)) zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018)), e.clientX - r.left, e.clientY - r.top);
      else { vp.tx -= e.deltaX; vp.ty -= e.deltaY; api.userZoomed = true; liveVP(); }
    }, { passive: false });
    on2('contextmenu', e => {
      e.preventDefault();
      const it = pickTarget(e);
      if (it && !DOC.sel.includes(it.id) && !DOC.isLocked(it)) DOC.select([it.id]);
      UI.contextMenu(e.clientX, e.clientY, it ? it.id : null);
    });
    on2('dblclick', e => {
      if (e.target.closest && e.target.closest('[data-h="piv"]')) { const it = single(); if (it) { it.px = 0; it.py = 0; DOC.commit(); DOC.emit('items'); } return; }
      const cur = single();
      // double-click a group to step into it; double-click a shape to edit its nodes
      if (cur && cur.kind === 'group') { const chain = lastChain; const childId = chain.find(id => { const p = DOC.parentOf(id); return p && p.id === cur.id; }); if (childId) { DOC.select([childId]); return; } }
      if (cur && cur.kind === 'paint' && tool === 'select') return STUDIO.enter();
      if (cur && cur.kind !== 'group' && !DOC.isLocked(cur) && lastChain.includes(cur.id) && mode === 'free') setMode('nodes');
    });
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', e => { if (e.key === ' ') { spaceDown = false; if (!st) setStageCursor(tool === 'hand' ? 'grab' : tool === 'pen' || PAINT.isTool(tool) ? 'draw' : tool === 'shape' ? 'cross' : 'select'); } });
    new ResizeObserver(U.debounce(() => { if (!api.userZoomed) fit(); else drawOverlay(); emit('resize'); }, 50)).observe(wrap);
    setOpt('grid', opts.grid); LOD.init(ovl);
    DOC.on(w => {
      if (w === 'sel' || w === 'all') { const it = single(); if (mode !== 'free' && mode !== 'skew' && (!it || !modeSnap || it.id !== modeSnap.id)) applyMode(true); }
      if (w !== 'commit') drawOverlay();
    });
    fit();
  }
  Object.defineProperties(api, Object.getOwnPropertyDescriptors({
    init, fit, zoomAt, zoomTo, toDoc, toScr, viewCenter, drawOverlay, setTool, setOpt, SHAPES,
    setMode, applyMode, cancelMode, warpRes, setDeform, canDeform, nodeOp, toEditableShape,
    get tool() { return tool; }, redraw: () => drawOverlay(), get drawLayer() { return drawLayer; }, get panning() { return spaceDown || !!(st && st.type === 'pan'); }, get mode() { return mode; }, get vp() { return vp; },
    get busy() { return !!(st && ['move', 'resize', 'mscale', 'rotate', 'rotateM', 'skew', 'pinch', 'warp', 'persp', 'pivot', 'node', 'ctrl'].includes(st.type) && (st.type !== 'move' || st.moved)); },
    get nodeSelCount() { return nodeSel.size; },
    opts, pen, shapeOpt, inkApply, smoothItem, get multi() { return multiMode; }, set multi(v) { multiMode = v; emit('opts'); },
    get pivotEdit() { return pivotEdit; }, set pivotEdit(v) { pivotEdit = v; drawOverlay(); emit('mode'); },
    on: f => listeners.add(f), stageRect: rect, interacting: () => !!st || pointers.size > 0,
    savePrefs() { U.store.set('em.pen', pen); U.store.set('em.shape', shapeOpt); }
  }));
  return api;
})();
