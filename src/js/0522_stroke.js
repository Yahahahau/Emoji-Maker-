/* ===== STROKE: from pointer samples to brush marks =====
   Proc    raw samples → noise filter → streamline (the point eases after the pen) → stabilisation (running average of the
           path) → curve through the points, with corners kept → evenly usable points {x,y,p,v,tl,az,tw,s}
   Painter walks those points and places dabs: spacing, dynamics, taper, scatter, colour, grain, bristles, wet mixing.
   The three smoothings are different things: streamline lags, stabilisation averages, curve only rounds between points.
   Raw samples are kept apart (Proc.raw); nothing here writes to them. Randomness is seeded, so a stroke is repeatable. */
const STROKE = (() => {
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, D2R = Math.PI / 180;
  const Rng = seed => { const g = { a: seed >>> 0, n() { let t = g.a = (g.a + 0x6D2B79F5) >>> 0; t = Math.imul(t ^ t >>> 15, 1 | t); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; } }; return g; };

  /* pressure curve: cubic Bézier from (0,0) to (1,1) with two free handles, as a table */
  const curves = new Map();
  function curve(c) {
    const k = c.join(); let t = curves.get(k); if (t) return t; t = new Float32Array(65); let n = 0, px = 0, py = 0;
    for (let i = 1; i <= 400; i++) { const u = i / 400, m = 1 - u, x = 3 * m * m * u * c[0] + 3 * m * u * u * c[2] + u * u * u, y = 3 * m * m * u * c[1] + 3 * m * u * u * c[3] + u * u * u; while (n <= 64 && n / 64 <= x) { t[n] = x > px ? py + (y - py) * (n / 64 - px) / (x - px) : y; n++; } px = x; py = y; }
    while (n <= 64) t[n++] = 1; if (curves.size > 60) curves.clear(); curves.set(k, t); return t;
  }
  const atCurve = (t, p) => { const x = clamp(p, 0, 1) * 64, i = Math.min(63, x | 0); return t[i] + (t[i + 1] - t[i]) * (x - i); };

  /* ---------- input processing. u = layer px per screen px, so filters feel the same at every zoom ---------- */
  function Proc(B, u, o = {}) {
    const raw = [], pts = []; let q = null, last = null, win = [], ctl = [], v = 0, pSm = 0, S = 0, pen = !!o.pressure;
    const str = B.stream / 100, W = B.stab / 100 * 46 * u, cornerCos = Math.cos((150 - B.corner * 1.15) * D2R), curved = B.smooth / 100, kP = 1 - B.pSm / 100 * .9;
    const out = (x, y, c) => { const l = pts[pts.length - 1]; if (l) { const d = Math.hypot(x - l.x, y - l.y); if (d < 1e-3) { l.p = c.p; return; } S += d; } pts.push({ x, y, p: c.p, v: c.v, tl: c.tl, az: c.az, tw: c.tw, s: S }); };
    const mixC = (a, b, t) => ({ p: lerp(a.p, b.p, t), v: lerp(a.v, b.v, t), tl: lerp(a.tl, b.tl, t), az: a.az + (((b.az - a.az + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * t, tw: a.tw + (((b.tw - a.tw + 540) % 360) - 180) * t });
    const turn = (a, b, c) => { const x1 = b.x - a.x, y1 = b.y - a.y, x2 = c.x - b.x, y2 = c.y - b.y, l = Math.hypot(x1, y1) * Math.hypot(x2, y2); return l > 1e-9 ? (x1 * x2 + y1 * y2) / l : 1; };
    // curve from the middle of a–b to the middle of b–c, bent by b; `curved` blends towards the plain corner
    function seg(a, b, c, to, emit) {
      const m0 = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, m1 = { x: (b.x + c.x) / 2, y: (b.y + c.y) / 2 }, L = Math.hypot(b.x - m0.x, b.y - m0.y) + Math.hypot(m1.x - b.x, m1.y - b.y), sharp = turn(a, b, c) < cornerCos;
      const n = Math.max(2, Math.min(64, Math.ceil(L / Math.max(1.2, 1.5 * u)))), k = sharp ? 0 : curved, ca = mixC(a, b, .5), cc = mixC(b, c, .5);
      for (let i = 1; i <= n; i++) { const t = i / n, m = 1 - t, qx = m * m * m0.x + 2 * m * t * b.x + t * t * m1.x, qy = m * m * m0.y + 2 * m * t * b.y + t * t * m1.y, h = t < .5 ? t * 2 : t * 2 - 1, lx = t < .5 ? lerp(m0.x, b.x, h) : lerp(b.x, m1.x, h), ly = t < .5 ? lerp(m0.y, b.y, h) : lerp(b.y, m1.y, h); emit(lerp(lx, qx, k), lerp(ly, qy, k), t < .5 ? mixC(ca, b, h) : mixC(b, cc, h)); }
    }
    function control(c) {
      ctl.push(c); const n = ctl.length;
      if (n === 1) { out(c.x, c.y, c); return; }
      if (n === 2) { const a = ctl[0]; out((a.x + c.x) / 2, (a.y + c.y) / 2, mixC(a, c, .5)); return; }
      seg(ctl[n - 3], ctl[n - 2], c, null, out); if (n > 6) ctl.shift();
    }
    const P = {
      raw, pts, get length() { return S; }, get pen() { return pen; }, set pen(x) { pen = x; }, get last() { return last; },
      push(s) {
        raw.push(s); const dt = last ? Math.max(.5, s.T - last.T) : 8, dx = last ? s.x - last.x : 0, dy = last ? s.y - last.y : 0, d = Math.hypot(dx, dy);
        const sp = d / u / dt; v += (Math.min(1, sp / 3.2) - v) * Math.min(1, dt / 45); // 0 still … 1 ≈ 3.2 screen px per ms
        let p = pen ? s.p : B.simP ? clamp(.95 - v * .8, .18, 1) * Math.min(1, .35 + raw.length * .09) : 1; pSm = last ? pSm + (p - pSm) * kP : p; 
        if (last && d < .22 * u) { last.p = s.p; if (ctl.length) ctl[ctl.length - 1].p = pSm; return false; } last = s;
        if (!q) q = { x: s.x, y: s.y }; const k = str ? 1 - Math.pow(str * .97, dt / 8) : 1; q = { x: q.x + (s.x - q.x) * k, y: q.y + (s.y - q.y) * k };
        let c = { x: q.x, y: q.y, p: pSm, v, tl: s.tl || 0, az: s.az || 0, tw: s.tw || 0 };
        if (W > 0) { // running average over the last W px of path; a real corner starts a new window
          win.push({ x: q.x, y: q.y }); let len = 0, i = win.length - 1; for (; i > 0; i--) { len += Math.hypot(win[i].x - win[i - 1].x, win[i].y - win[i - 1].y); if (len > W) break; } if (i > 0) win = win.slice(i);
          if (win.length > 5 && B.corner > 0) { const m = win.length >> 1; if (turn(win[0], win[m], win[win.length - 1]) < cornerCos) win = win.slice(-2); }
          let X = 0, Y = 0, w = 0; win.forEach((g, j) => { const h = j + 1; X += g.x * h; Y += g.y * h; w += h; }); c.x = X / w; c.y = Y / w;
        }
        control(c); return true;
      },
      // the not yet settled end: up to the pen itself, plus the browser's prediction. Only ever shown, never kept.
      lead(pred) {
        const n = ctl.length; if (!n) return []; const L = [], e = ctl[n - 1]; let s = S, lx = pts[pts.length - 1].x, ly = pts[pts.length - 1].y; const add = (x, y, c) => { const d = Math.hypot(x - lx, y - ly); if (d < .4 * u) return; s += d; lx = x; ly = y; L.push({ x, y, p: c.p, v: c.v, tl: c.tl, az: c.az, tw: c.tw, s }); };
        const line = (x, y, c) => { const X = lx, Y = ly, d = Math.hypot(x - X, y - Y), k = Math.min(60, Math.ceil(d / Math.max(1, 2 * u))); for (let i = 1; i <= k; i++) add(X + (x - X) * i / k, Y + (y - Y) * i / k, c); };
        line(e.x, e.y, e); if (B.catchUp && str + W === 0) line(last.x, last.y, e); if (pred) pred.forEach(g => line(g.x, g.y, e)); return L;
      },
      // pen up: the average and the easing catch up with the real end point
      finish() {
        if (!last) return; const n = ctl.length, e = ctl[n - 1];
        if (B.catchUp && (str || W)) { const k = 10, sx = e.x, sy = e.y; if (Math.hypot(last.x - sx, last.y - sy) > .5 * u) for (let i = 1; i <= k; i++) control(Object.assign({}, e, { x: lerp(sx, last.x, i / k), y: lerp(sy, last.y, i / k) })); }
        const z = ctl[ctl.length - 1]; out(z.x, z.y, z);
      }
    };
    return P;
  }

  /* ---------- colour helpers ---------- */
  const rgbOf = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  function shift(c, dh, ds, dl) {
    let [r, g, b] = c; r /= 255; g /= 255; b /= 255; const M = Math.max(r, g, b), m = Math.min(r, g, b), d = M - m; let l = (M + m) / 2, s = d ? d / (1 - Math.abs(2 * l - 1)) : 0, h = d ? (M === r ? (g - b) / d + 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4) % 6 * 60 : 0;
    h = (h + dh + 720) % 360; s = clamp(s + ds * (s > .02 || ds > .4 ? 1 : 0), 0, 1); l = clamp(l + dl, 0, 1); const a = s * Math.min(l, 1 - l), f = n => { const k = (n + h / 30) % 12; return (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255; }; return [f(0), f(8), f(4)];
  }

  /* ---------- dynamics: a target (size, op …) answers to pressure, speed, tilt, twist and chance ----------
     positive pressure: grows with pressure · negative: shrinks with it; speed and tilt: more or less of it as they rise */
  function Dyn(B, pen) {
    const C = curve(B.curve), any = {}; ['size', 'op', 'flow', 'sp', 'scat', 'grain'].forEach(t => any[t] = B[t + '_p'] || B[t + '_v'] || B[t + '_t'] || B[t + '_w'] || B[t + '_r']);
    return { C, f(t, q, rnd) { if (!any[t]) return 1; let f = 1, a;
      if (a = B[t + '_p']) { const p = atCurve(C, q.p); f *= a > 0 ? 1 - a / 100 * (1 - p) : 1 + a / 100 * p; }
      if (a = B[t + '_v']) f *= 1 + a / 100 * q.v; if (a = B[t + '_t']) f *= 1 + (a > 0 ? 2.2 : 1) * a / 100 * q.tl; if (a = B[t + '_w']) f *= 1 + a / 100 * Math.abs(((q.tw + 180) % 360) - 180) / 180; if (a = B[t + '_r']) f *= 1 - Math.abs(a) / 100 * rnd; return Math.max(0, f); } };
  }

  /* ---------- painter ----------
     S surface · B brush · o: {color, k: layer px per artboard unit, seed, pen} */
  function Painter(S, B, o) {
    const rng = Rng(o.seed || 1), K = o.k, D = Dyn(B, o.pen), smudge = B.eng === 's', bristle = B.tip === 'bristle' && !smudge, tip = TIPS.tip(B.tip);
    let base = rgbOf(o.color); if (B.sH || B.sS || B.sL) base = shift(base, (rng.n() - .5) * 3.6 * B.sH, (rng.n() - .5) * B.sS / 50, (rng.n() - .5) * B.sL / 60);
    const jit = B.cH || B.cS || B.cL || B.col_p || B.col_v || B.col_t, wetMix = B.mPull > 0, tipCol = !!(B.tipCol && tip && tip[0].rgb), multi = !smudge && !B.erase && (!!jit || wetMix || tipCol || (bristle && B.bVar > 0)); if (multi) S.needColor();
    let lin = B.tIn / 100 * 14 * Math.max(4, B.size) * K * .5, lout = B.tOut / 100 * 14 * Math.max(4, B.size) * K * .5, tMin = B.tMin / 100;
    const gn = B.grain && B.grain !== 'none' ? TIPS.grain(B.grain) : null, gRot = (B.gRot + (B.gVar ? (rng.n() - .5) * 3.6 * B.gVar : 0)) * D2R, gS = 100 / B.gScale * (2 / K), gOX = (B.gOffX / 100 + (B.gVar ? rng.n() * B.gVar / 100 : 0)) * 256, gOY = (B.gOffY / 100 + (B.gVar ? rng.n() * B.gVar / 100 : 0)) * 256;
    const G = gn ? { n: gn, s: gS, c: Math.cos(gRot), sn: Math.sin(gRot), ox: gOX, oy: gOY, depth: B.gDepth / 100, k: .5 + B.gCon / 100 * 3.5, b: B.gBri / 200, mode: { height: 0, multiply: 1, subtract: 2 }[B.gBlend] || 0, load: 1, lin: gS < .75 } : null, drag = B.gMode === 'brush' ? B.gMove / 100 : 0;
    const d = { r: 1, hard: B.hard, asp: B.asp / 100, sup: B.tip === 'square' ? 0 : B.sup / 100, ang: 0, tip, a: 1, cap: 1, build: !!B.build, col: multi ? base : null, tipCol, g: G, rough: B.rough / 100, rn: B.rough ? TIPS.grain('clouds') : null, rs: 1.1 * (2 / K), mix: B.sMix / 100 };
    let st = { i: 1, s: 0, next: 0, dir: null, load: 1, carry: null, pk: 0, sm: null }; const carry = { on: false, s: 0, b: null };
    /* bristles: each hair has its own place in the brush, reach, paint and shade */
    const H = []; if (bristle) { const r2 = Rng((o.seed || 1) ^ 0x51ab); const n = B.bN; for (let i = 0; i < n; i++) { const a = r2.n() * 6.283, q = Math.sqrt((i + .5) / n); H.push({ u: Math.cos(i * 2.39996) * q + (r2.n() - .5) * .12, v: Math.sin(i * 2.39996) * q + (r2.n() - .5) * .12, reach: r2.n(), load: .55 + r2.n() * .45, w: .6 + r2.n() * .8, sh: r2.n() - .5, ph: a, x: 0, y: 0 }); } }
    const box = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 };
    const ease = t => t <= 0 ? 0 : t >= 1 ? 1 : 1 - (1 - t) * (1 - t);
    const at = (pts, i, s) => { const a = pts[i - 1], b = pts[i], t = b.s > a.s ? clamp((s - a.s) / (b.s - a.s), 0, 1) : 1; return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, p: lerp(a.p, b.p, t), v: lerp(a.v, b.v, t), tl: lerp(a.tl, b.tl, t), az: a.az + (b.az - a.az) * t, tw: lerp(a.tw, b.tw, t), s }; };
    function sizeAt(q, tot) { let f = D.f('size', q, rng.n()); const m = B.pMin / 100; if (f < 1) f = m + (1 - m) * f; let t = 1; if (lin > 0) t = ease(q.s / lin); if (lout > 0 && tot < 1e9) t = Math.min(t, ease((tot - q.s) / lout)); return [B.size * K * f, t]; }
    function place(q, dir, tot, still) {
      const [D0, t] = sizeAt(q, tot), dia = Math.max(.35, D0 * (tMin + (1 - tMin) * t)); let op = clamp(D.f('op', q, rng.n()), 0, 1) * (B.tOp ? lerp(1, t, B.tOp / 100) : 1), fl = clamp(B.flow / 100 * D.f('flow', q, rng.n()), 0, 1);
      if (B.mLoad) fl *= Math.exp(-q.s / K / (1400 * Math.pow(1 - B.mLoad / 101, 2) + 12)); // the brush runs out of paint
      if (B.mDil) op *= 1 - B.mDil / 100 * .75;
      if (G) { G.load = clamp(.16 + .84 * D.f('grain', q, rng.n()), 0, 1.6); if (B.gJit) { G.ox = gOX + rng.n() * 256 * B.gJit / 100; G.oy = gOY + rng.n() * 256 * B.gJit / 100; } else { G.ox = gOX; G.oy = gOY; } if (drag) { G.ox += q.x * drag; G.oy += q.y * drag; } }
      let ang = B.ang * D2R; if (B.rotBy === 'dir' && dir != null) ang += dir; else if (B.rotBy === 'tilt') ang += q.az; else if (B.rotBy === 'twist') ang += q.tw * D2R; else if (B.rotBy === 'random') ang = rng.n() * 6.2832;
      if (B.rot_p) ang += B.rot_p / 100 * Math.PI * q.p; if (B.rot_v) ang += B.rot_v / 100 * Math.PI * q.v; if (B.rot_t) ang += B.rot_t / 100 * q.az; if (B.rot_w) ang += B.rot_w / 100 * q.tw * D2R; if (B.rot_r) ang += B.rot_r / 100 * Math.PI * (rng.n() * 2 - 1);
      let col = base;
      if (wetMix) { if (st.pk-- <= 0) { st.pk = 2; const c = S.pick(q.x, q.y, dia / 2); if (c) { const m = B.mPull / 100 * .5 * c[3]; st.carry = st.carry ? st.carry.map((v, i) => i < 3 ? v + (c[i] - v) * m : Math.min(1, v + m)) : [c[0], c[1], c[2], m]; } else if (st.carry) st.carry[3] *= .97; } if (st.carry) { const m = st.carry[3] * B.mPull / 100; col = base.map((v, i) => v + (st.carry[i] - v) * m); } }
      if (smudge) { d.r = dia / 2; d.ang = ang; d.a = clamp(B.sStr / 100 * op * (.6 + .4 * fl), 0, .985); d.col = base; S.smudge(q.x, q.y, d, carry); grow(q.x, q.y, dia); return; }
      if (bristle) return hairs(q, ang, dia, op, fl, t, col);
      const n = B.count, sc = B.scat / 100 * D.f('scat', q, rng.n()) * dia, part = B.part / 100;
      for (let c = 0; c < n; c++) {
        let x = q.x, y = q.y, r = dia / 2;
        if (part) { const a = rng.n() * 6.2832, w = Math.pow(rng.n(), B.hard > 60 ? .5 : .8) * dia / 2 * (1 + B.scat / 100); x += Math.cos(a) * w; y += Math.sin(a) * w; r = dia / 2 * part; }
        else if (sc) { x += (rng.n() - .5) * 2 * sc; y += (rng.n() - .5) * 2 * sc; }
        if (B.sizeJ) r *= 1 - B.sizeJ / 100 * rng.n(); d.r = r; d.ang = B.rotJ ? ang + (rng.n() * 2 - 1) * Math.PI * B.rotJ / 100 : ang; d.a = fl; d.cap = op * (B.opJ ? 1 - B.opJ / 100 * rng.n() : 1);
        if (multi) d.col = jit ? shift(col, (rng.n() - .5) * 3.6 * B.cH, (rng.n() - .5) * B.cS / 50 , (rng.n() - .5) * B.cL / 60 + (B.col_p ? B.col_p / 100 * .45 * (q.p - .5) : 0) + (B.col_v ? B.col_v / 100 * .45 * q.v : 0) + (B.col_t ? B.col_t / 100 * .45 * q.tl : 0)) : col;
        S.dab(x, y, d); grow(x, y, r * 2.9);
      }
    }
    const grow = (x, y, w) => { if (x - w < box.x0) box.x0 = x - w; if (y - w < box.y0) box.y0 = y - w; if (x + w > box.x1) box.x1 = x + w; if (y + w > box.y1) box.y1 = y + w; };
    function hairs(q, ang, dia, op, fl, t, col) {
      const co = Math.cos(ang), si = Math.sin(ang), pr = clamp(atCurve(D.C, q.p) * t, 0, 1), spread = 1 + (pr - .5) * .35 * (B.bSplit / 100), thick = Math.max(.55, B.bW / 100 * dia * .09), hard = d.hard;
      const wob = q.s / K * .045;
      for (const h of H) {
        const touch = clamp((pr * 1.25 + .28 - h.reach * (B.bSplit / 100) * 1.15) * 3, 0, 1); if (touch <= .02) continue;
        const dry = B.bDry ? Math.exp(-q.s / K / (900 * Math.pow(1 - B.bDry / 104, 2) * h.load + 8)) : 1; if (dry < .03) continue;
        const u = (h.u + Math.sin(wob + h.ph) * .05) * dia / 2 * spread, v = (h.v + Math.cos(wob * .8 + h.ph) * .05) * dia / 2 * (B.asp / 100) * spread;
        d.r = thick * h.w * (.6 + .4 * touch) * .5 + .35; d.hard = 70; d.ang = 0; d.a = clamp(fl * h.load * touch * dry * 1.05, 0, 1); d.cap = op; if (multi) d.col = B.bVar ? shift(col, h.sh * B.bVar * .12, 0, h.sh * B.bVar / 220) : col;
        S.dab(q.x + u * co - v * si, q.y + u * si + v * co, d);
      }
      d.hard = hard; grow(q.x, q.y, dia * 1.1);
    }
    const stepOf = q => { if (bristle) return Math.max(.7, B.bW / 100 * B.size * K * .035); const [D0] = sizeAt(q, 1e9); return Math.max(smudge ? 1 : .45, D0 * Math.max(.01, B.sp / 100 * D.f('sp', q, 0)) * (B.asp < 60 && B.rotBy !== 'dir' ? Math.max(.25, B.asp / 100) : 1)); };
    /* walk along pts from the saved position to arc length `end`; stops when `until` (ms clock) passes. Returns true when done */
    function walk(pts, end, tot, until) {
      if (!pts.length) return true; let n = 0;
      if (st.next === 0 && end >= 0) { const q = Object.assign({}, pts[0]); place(q, pts.length > 1 ? Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x) : null, tot); st.next = Math.max(.01, stepOf(q)); }
      while (st.next <= end) {
        while (st.i < pts.length && pts[st.i].s < st.next) st.i++; if (st.i >= pts.length) break;
        const q = at(pts, st.i, st.next), a = pts[st.i - 1], b = pts[st.i]; let dir = Math.atan2(b.y - a.y, b.x - a.x); if (st.dir != null) { const df = ((dir - st.dir + Math.PI * 3) % (Math.PI * 2)) - Math.PI; dir = st.dir + df * .45; } st.dir = dir;
        place(q, dir, tot); const step = stepOf(q); st.next += step * (B.spJ ? 1 + (rng.n() - .5) * 1.8 * B.spJ / 100 : 1);
        if (until && (++n & 7) === 0 && performance.now() > until) return false;
      }
      return true;
    }
    return {
      multi, base, box, lout,
      paint: (pts, until) => walk(pts, (pts.length ? pts[pts.length - 1].s : 0) - lout, 1e9, until),
      // draw the end of the stroke for this frame only
      tail(pts, lead) {
        if (smudge) return; const all = lead.length ? pts.concat(lead) : pts; if (!all.length) return; const end = all[all.length - 1].s; if (st.next > end && !lout) return;
        const m = B.size * K * (1.6 + B.scat / 50) + 4; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let i = Math.max(0, st.i - 1); i < all.length; i++) { const p = all[i]; if (p.x < x0) x0 = p.x; if (p.y < y0) y0 = p.y; if (p.x > x1) x1 = p.x; if (p.y > y1) y1 = p.y; }
        S.saveTail(x0 - m, y0 - m, x1 + m, y1 + m); const keep = Object.assign({}, st), a = rng.a; walk(all, end, end, 0); st = keep; rng.a = a;
      },
      end(pts) { const e = pts.length ? pts[pts.length - 1].s : 0; if (e < B.size * K * .35) lin = lout = 0; walk(pts, e, e, 0); },
      // airbrush: paint keeps coming while the pen rests
      still(q, n) { for (let i = 0; i < n; i++) place(Object.assign({}, q), st.dir, 1e9, true); },
      get stamps() { return S.dabs; }
    };
  }

  /* ---------- vector strokes: one factor per sample, geometry by INK ---------- */
  function widths(raw, B, pen) { const D = Dyn(B, pen), kP = 1 - B.pSm / 100 * .85, m = B.pMin / 100; let s = null; return raw.map(q => { const p = pen ? q[2] : B.simP ? clamp(.95 - (q[3] || 0) * .8, .18, 1) : 1; s = s == null ? p : s + (p - s) * kP; let f = D.f('size', { p: s, v: q[3] || 0, tl: q[4] || 0, tw: 0 }, .5); if (f < 1) f = m + (1 - m) * f; return [q[0], q[1], f]; }); }
  return { Proc, Painter, Dyn, Rng, curve, atCurve, shift, rgbOf, widths, clamp };
})();
