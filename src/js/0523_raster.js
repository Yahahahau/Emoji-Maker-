/* ===== RASTER: the paint renderer =====
   A stroke is a coverage map (A) that dabs are added to; it is laid over the untouched layer (L) into the shown picture (V).
   So opacity limits the whole stroke, flow works per dab, and the layer is only changed when the stroke is finished.
   Everything is plain typed arrays shown through Canvas 2D: the result is the same on every device, undo and smudging never
   wait for a GPU read-back, and only the touched rectangle is recomputed. Sizes here are layer pixels. */
const RASTER = (() => {
  const LN = 1024;
  /* ---- edge profile of a round tip as a table over distance² (no square roots in the loop) ---- */
  const profs = new Map();
  function profile(r, hard) {
    const rq = r < 6 ? Math.round(r * 16) / 16 : r < 60 ? Math.round(r * 2) / 2 : Math.round(r / 4) * 4, k = rq + '|' + hard; let t = profs.get(k); if (t) return t;
    if (profs.size > 160) profs.clear();
    const R = Math.max(rq, .25), lim = 1 + 1 / R, a = new Float32Array(LN + 2), h = Math.min(.985, hard / 100), thin = R < .5 ? 4 * R * R : 1;
    for (let i = 0; i <= LN; i++) {
      const d = Math.sqrt(i / LN) * lim, aa = Math.min(1, Math.max(0, (1 - d) * R + .5)); let s = 1;
      if (d > h) { const q = Math.min(1, (d - h) / (1 - h)); s = 1 - q * q * (3 - 2 * q); if (hard < 50) s = s * (hard / 50) + s * s * (1 - hard / 50); }
      a[i] = (R < 2 ? aa : Math.min(aa, s + (hard > 97 ? aa : 0))) * thin;
    }
    t = { a, lim2: lim * lim, k: LN / (lim * lim), lim }; profs.set(k, t); return t;
  }

  /* ---- blend functions on 0–255 channel values (W3C compositing) ---- */
  const BL = {
    multiply: (b, s) => b * s / 255, screen: (b, s) => b + s - b * s / 255, darken: Math.min, lighten: Math.max,
    overlay: (b, s) => b < 128 ? 2 * b * s / 255 : 255 - 2 * (255 - b) * (255 - s) / 255,
    hard: (b, s) => s < 128 ? 2 * b * s / 255 : 255 - 2 * (255 - b) * (255 - s) / 255,
    soft: (b, s) => { b /= 255; s /= 255; const d = b <= .25 ? ((16 * b - 12) * b + 4) * b : Math.sqrt(b); return 255 * (s <= .5 ? b - (1 - 2 * s) * b * (1 - b) : b + (2 * s - 1) * (d - b)); },
    dodge: (b, s) => b === 0 ? 0 : s >= 255 ? 255 : Math.min(255, b * 255 / (255 - s)), burn: (b, s) => b >= 255 ? 255 : s <= 0 ? 0 : 255 - Math.min(255, (255 - b) * 255 / s),
    add: (b, s) => Math.min(255, b + s), diff: (b, s) => Math.abs(b - s)
  };
  const MODES = ['normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'soft', 'hard', 'dodge', 'burn', 'add', 'diff', 'behind'];

  function Surface(w, h) {
    const n = w * h, S = { w, h, L: new Uint8ClampedArray(n * 4), img: null, V: null, A: new Float32Array(n), C: null, W: null, wt: null, px: 0, dabs: 0 };
    S.img = new ImageData(w, h); S.V = S.img.data;
    /* dirty rectangles: `d` = changed since the last composite, `all` = touched by this stroke */
    const none = () => [w, h, 0, 0]; S.d = none(); S.all = none();
    const grow = (r, x0, y0, x1, y1) => { if (x0 < r[0]) r[0] = x0; if (y0 < r[1]) r[1] = y0; if (x1 > r[2]) r[2] = x1; if (y1 > r[3]) r[3] = y1; };
    // … and per row, the part of `d` that really changed: a big brush only adds a thin crescent with each step
    const rl = new Int32Array(h).fill(w), rr = new Int32Array(h), clean = () => { rl.fill(w); rr.fill(0); };
    S.mark = (x0, y0, x1, y1) => { grow(S.d, x0, y0, x1, y1); grow(S.all, x0, y0, x1, y1); for (let y = y0; y < y1; y++) { if (x0 < rl[y]) rl[y] = x0; if (x1 > rr[y]) rr[y] = x1; } };
    S.needColor = () => { if (!S.C) S.C = new Float32Array(n * 3); };

    /* ---- one dab ----
       o: { r, hard, asp 0–1, sup 0–1 (0 square, 1 round), ang, tip (mask sizes) , a flow 0–1, cap 0–1, build, col [r,g,b] or null (one colour stroke), tipCol,
            g: {n (heights), s texels/px, c, sn, ox, oy, depth 0–1, k contrast, b brightness, mode, load 0–1} or null, rough 0–1, rn (noise heights) } */
    S.dab = (cx, cy, o) => {
      const r = o.r, A = S.A, C = o.col || o.tipCol ? S.C : null; if (!(r > 0) || o.a <= 0) return;
      const P = o.tip ? null : profile(r, o.hard), lim = P ? P.lim : 1.01, R = r * lim * (o.tip || o.sup < 1 ? 1.4143 : 1) + (o.rough ? r * o.rough * .5 : 0);
      const x0 = Math.max(0, Math.floor(cx - R)), y0 = Math.max(0, Math.floor(cy - R)), x1 = Math.min(w, Math.ceil(cx + R) + 1), y1 = Math.min(h, Math.ceil(cy + R) + 1); if (x0 >= x1 || y0 >= y1) return;
      const co = Math.cos(o.ang) / r, si = Math.sin(o.ang) / r, ia = 1 / Math.max(.04, o.asp), cap = o.cap, fl = o.a, build = o.build, sup = o.sup, sq = !o.tip && sup < 1;
      let M = null, MN = 0, RGB = null; if (o.tip) { let i = 0; while (i < o.tip.length - 1 && o.tip[i].n > r * 2.2) i++; const m = o.tip[i]; M = m.a; MN = m.n; RGB = o.tipCol ? m.rgb : null; }
      const T = P && P.a, PK = P && P.k, L2 = P && P.lim2, G = o.g, gn = G && G.n, col = o.col, cr = col ? col[0] : 0, cg = col ? col[1] : 0, cb = col ? col[2] : 0;
      const rough = o.rough, rn = o.rn, rs = o.rs; const flat = G ? 1 - G.depth : 1, full = C ? 9 : (build ? cap : fl * cap) - 1e-4; let bx0 = w, bx1 = 0, by0 = h, by1 = 0;
      for (let y = y0; y < y1; y++) {
        const dy = y + .5 - cy, dx0 = x0 + .5 - cx; let u = dx0 * co + dy * si, v = (-dx0 * si + dy * co) * ia, i = y * w + x0;
        const dv = -si * ia; let gu = 0, gv = 0, dgu = 0, dgv = 0;
        if (G) { const gx = x0 - G.ox, gy = y - G.oy; gu = (gx * G.c + gy * G.sn) * G.s + 1048576; gv = (-gx * G.sn + gy * G.c) * G.s + 1048576; dgu = G.c * G.s; dgv = -G.sn * G.s; }
        let lo = -1, hi = 0;
        for (let x = x0; x < x1; x++, i++, u += co, v += dv, gu += dgu, gv += dgv) {
          if (A[i] >= full) continue; // already as strong as this dab can make it
          let t, mr = 0, mg = 0, mb = 0;
          if (M) {
            const fx = (u * .5 + .5) * MN - .5, fy = (v * .5 + .5) * MN - .5; if (fx <= -1 || fy <= -1 || fx >= MN || fy >= MN) continue;
            const ix = Math.floor(fx), iy = Math.floor(fy), ax = fx - ix, ay = fy - iy, q = iy * MN + ix, X0 = ix >= 0, X1 = ix < MN - 1, Y0 = iy >= 0, Y1 = iy < MN - 1;
            t = ((Y0 ? (X0 ? M[q] : 0) * (1 - ax) + (X1 ? M[q + 1] : 0) * ax : 0) * (1 - ay) + (Y1 ? (X0 ? M[q + MN] : 0) * (1 - ax) + (X1 ? M[q + MN + 1] : 0) * ax : 0) * ay) / 255;
            if (RGB) { const p = ((ay > .5 && Y1 || !Y0 ? iy + 1 : iy) * MN + (ax > .5 && X1 || !X0 ? ix + 1 : ix)) * 3; mr = RGB[p]; mg = RGB[p + 1]; mb = RGB[p + 2]; }
          } else {
            let d = u * u + v * v;
            if (sq) { const m = u * u > v * v ? u * u : v * v; d = m + (d - m) * sup; }
            if (rough) d *= 1 + (rn[(((y * rs) | 0) & 255) << 8 | ((x * rs) | 0) & 255] / 255 - .42) * rough * 1.7;
            if (d >= L2) continue; t = T[(d * PK) | 0];
          }
          if (t <= .002) continue;
          if (G) {
            let q;
            if (G.lin) { const iu = gu | 0, iv = gv | 0, fu = gu - iu, fv = gv - iv, r0 = (iv & 255) << 8, r1 = ((iv + 1) & 255) << 8, c0 = iu & 255, c1 = (iu + 1) & 255; q = ((gn[r0 | c0] * (1 - fu) + gn[r0 | c1] * fu) * (1 - fv) + (gn[r1 | c0] * (1 - fu) + gn[r1 | c1] * fu) * fv) / 255; }
            else q = gn[(gv & 255) << 8 | gu & 255] / 255;
            q += G.b;
            if (G.mode === 1) { q = .5 + (q - .5) * G.k; t *= flat + G.depth * (q < 0 ? 0 : q > 1 ? 1 : q); }              // multiply
            else if (G.mode === 2) { q = .5 + (q - .5) * G.k; t -= G.depth * (1 - (q < 0 ? 0 : q > 1 ? 1 : q)) * 1.05; if (t <= 0) continue; } // subtract
            else { let m = (q - 1 + G.load * (t > .5 ? .5 + (t - .5) * .92 : t)) * G.k * 2.4; m = m < 0 ? 0 : m > 1 ? 1 : m; t = t * flat + G.depth * m * (t * 3 > 1 ? 1 : t * 3); } // height: paint catches the peaks first and fills the valleys with pressure
            if (t <= .002) continue;
          }
          const o0 = A[i]; let o1, k;
          if (build) { const c = cap * (t > 1 ? 1 : 1); if (o0 >= c) { if (!C) continue; o1 = o0; k = t * fl * .5; } else { o1 = o0 + (c - o0) * (t * fl); k = (o1 - o0) / o1; } }
          else { const a = t * fl * cap; if (a <= o0) { if (!C) continue; o1 = o0; k = 0; } else { o1 = a; k = (a - o0) / a; k = k < t * fl * .6 ? t * fl * .6 : k; } }
          A[i] = o1; if (lo < 0) lo = x; hi = x;
          if (C && k > 0) { const j = i * 3; if (RGB) { C[j] += (mr - C[j]) * k; C[j + 1] += (mg - C[j + 1]) * k; C[j + 2] += (mb - C[j + 2]) * k; } else { C[j] += (cr - C[j]) * k; C[j + 1] += (cg - C[j + 1]) * k; C[j + 2] += (cb - C[j + 2]) * k; } }
        }
        if (lo >= 0) { if (lo < rl[y]) rl[y] = lo; if (hi >= rr[y]) rr[y] = hi + 1; if (lo < bx0) bx0 = lo; if (hi >= bx1) bx1 = hi + 1; if (y < by0) by0 = y; by1 = y + 1; }
      }
      S.px += (x1 - x0) * (y1 - y0); S.dabs++; if (bx1 > bx0) { grow(S.d, bx0, by0, bx1, by1); grow(S.all, bx0, by0, bx1, by1); }
    };

    /* ---- the tail: the end of a live stroke is drawn, shown, and taken back before the next part arrives ---- */
    let snap = null;
    S.saveTail = (x0, y0, x1, y1) => {
      x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(w, Math.ceil(x1)); y1 = Math.min(h, Math.ceil(y1)); if (x0 >= x1 || y0 >= y1) { snap = null; return; }
      const sw = x1 - x0, a = new Float32Array(sw * (y1 - y0)), c = S.C ? new Float32Array(a.length * 3) : null;
      for (let y = y0; y < y1; y++) { a.set(S.A.subarray(y * w + x0, y * w + x1), (y - y0) * sw); if (c) c.set(S.C.subarray((y * w + x0) * 3, (y * w + x1) * 3), (y - y0) * sw * 3); }
      snap = { x0, y0, x1, y1, a, c };
    };
    S.dropTail = () => {
      if (!snap) return; const { x0, y0, x1, y1, a, c } = snap, sw = x1 - x0; snap = null;
      for (let y = y0; y < y1; y++) { S.A.set(a.subarray((y - y0) * sw, (y - y0 + 1) * sw), y * w + x0); if (c) S.C.set(c.subarray((y - y0) * sw * 3, (y - y0 + 1) * sw * 3), (y * w + x0) * 3); }
      S.mark(x0, y0, x1, y1);
    };
    S.keepTail = () => { snap = null; };

    /* ---- lay the stroke over the layer: V = L + stroke, inside the dirty rectangle ----
       o: { op 0–1, mode, erase, col [r,g,b], edge (table from edgeTable) or null } */
    S.composite = o => {
      const [x0, y0, x1, y1] = S.d; S.d = none(); if (x0 >= x1) return null;
      const { L, V, A, C } = S, E = o.edge, op = o.op, er = o.erase, B = BL[o.mode], behind = o.mode === 'behind', own = o.multi && C; let cr = o.col[0], cg = o.col[1], cb = o.col[2];
      for (let y = y0; y < y1; y++) { const xs = Math.max(x0, rl[y]), xe = Math.min(x1, rr[y]); rl[y] = w; rr[y] = 0; for (let i = y * w + xs, e = y * w + xe, j = i * 4; i < e; i++, j += 4) {
        let a = A[i]; if (a <= .0015) { V[j] = L[j]; V[j + 1] = L[j + 1]; V[j + 2] = L[j + 2]; V[j + 3] = L[j + 3]; continue; }
        if (E) a = E[(a * 1023) | 0]; a *= op; const la = L[j + 3] / 255;
        if (er) { V[j] = L[j]; V[j + 1] = L[j + 1]; V[j + 2] = L[j + 2]; V[j + 3] = L[j + 3] * (1 - a); continue; }
        if (own) { const q = i * 3; cr = C[q]; cg = C[q + 1]; cb = C[q + 2]; }
        if (behind) { const k = a * (1 - la), oa = la + k; if (oa > 0) { V[j] = (L[j] * la + cr * k) / oa; V[j + 1] = (L[j + 1] * la + cg * k) / oa; V[j + 2] = (L[j + 2] * la + cb * k) / oa; } V[j + 3] = oa * 255; continue; }
        let r = cr, g = cg, b = cb; if (B && la > 0) { r += (B(L[j], cr) - cr) * la; g += (B(L[j + 1], cg) - cg) * la; b += (B(L[j + 2], cb) - cb) * la; }
        const k = la * (1 - a), oa = a + k; V[j] = (r * a + L[j] * k) / oa; V[j + 1] = (g * a + L[j + 1] * k) / oa; V[j + 2] = (b * a + L[j + 2] * k) / oa; V[j + 3] = oa * 255;
      } }
      return [x0, y0, x1, y1];
    };
    /* finish: the shown picture becomes the layer, the coverage is wiped where it was used */
    S.commit = () => {
      const [x0, y0, x1, y1] = S.all; S.all = none(); S.d = none(); clean(); snap = null; if (x0 >= x1) return null;
      for (let y = y0; y < y1; y++) { S.L.set(S.V.subarray((y * w + x0) * 4, (y * w + x1) * 4), (y * w + x0) * 4); S.A.fill(0, y * w + x0, y * w + x1); if (S.C) S.C.fill(0, (y * w + x0) * 3, (y * w + x1) * 3); }
      S.wt = null; return [x0, y0, x1, y1];
    };
    S.cancel = () => { const [x0, y0, x1, y1] = S.all; S.all = none(); S.d = none(); clean(); snap = null; if (x0 >= x1) return null; for (let y = y0; y < y1; y++) { S.V.set(S.L.subarray((y * w + x0) * 4, (y * w + x1) * 4), (y * w + x0) * 4); S.A.fill(0, y * w + x0, y * w + x1); if (S.C) S.C.fill(0, (y * w + x0) * 3, (y * w + x1) * 3); } S.wt = null; return [x0, y0, x1, y1]; };

    /* average colour of the layer under a circle (12 samples): what a wet brush picks up */
    S.pick = (cx, cy, r) => { let R = 0, G = 0, B = 0, a = 0; for (let k = 0; k < 13; k++) { const q = k ? .3 + (k % 2) * .5 : 0, t = k * 2.399, x = (cx + Math.cos(t) * r * q) | 0, y = (cy + Math.sin(t) * r * q) | 0; if (x < 0 || y < 0 || x >= w || y >= h) continue; const j = (y * w + x) * 4, al = S.L[j + 3]; R += S.L[j] * al; G += S.L[j + 1] * al; B += S.L[j + 2] * al; a += al; } return a ? [R / a, G / a, B / a, a / 13 / 255] : null; };

    /* ---- smudge: the brush carries real pixels from dab to dab and leaves part of them behind ----
       W is the layer in premultiplied floats, filled in 64 px blocks where the finger goes. */
    const load = (x0, y0, x1, y1) => {
      if (!S.W) S.W = new Float32Array(n * 4); if (!S.wt) S.wt = new Uint8Array(Math.ceil(w / 64) * Math.ceil(h / 64)); const tw = Math.ceil(w / 64);
      for (let ty = y0 >> 6; ty <= (y1 - 1) >> 6; ty++) for (let tx = x0 >> 6; tx <= (x1 - 1) >> 6; tx++) { if (S.wt[ty * tw + tx]) continue; S.wt[ty * tw + tx] = 1; for (let y = ty << 6; y < Math.min(h, (ty + 1) << 6); y++) for (let x = tx << 6; x < Math.min(w, (tx + 1) << 6); x++) { const j = (y * w + x) * 4, a = S.L[j + 3] / 255; S.W[j] = S.L[j] * a; S.W[j + 1] = S.L[j + 1] * a; S.W[j + 2] = S.L[j + 2] * a; S.W[j + 3] = a; } }
    };
    /* carry: { b Float32 (size² × 4), s, on } */
    S.smudge = (cx, cy, o, carry) => {
      const r = o.r, P = o.tip ? null : profile(r, o.hard), R = Math.ceil(r * 1.1) + 1, s = R * 2 + 1, bx = Math.round(cx) - R, by = Math.round(cy) - R;
      const x0 = Math.max(0, bx), y0 = Math.max(0, by), x1 = Math.min(w, bx + s), y1 = Math.min(h, by + s); if (x0 >= x1 || y0 >= y1) return; load(x0, y0, x1, y1);
      const W = S.W, V = S.V, keep = o.a, mix = o.mix || 0, first = !carry.on || carry.s !== s; if (first) { carry.b = new Float32Array(s * s * 4); carry.s = s; }
      const c = carry.b, M = o.tip ? o.tip.find((m, i) => m.n <= r * 2.2 || i === o.tip.length - 1) : null, co = Math.cos(o.ang) / r, si = Math.sin(o.ang) / r, G = o.g;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const j = (y * w + x) * 4, q = ((y - by) * s + x - bx) * 4;
        if (first) { c[q] = W[j]; c[q + 1] = W[j + 1]; c[q + 2] = W[j + 2]; c[q + 3] = W[j + 3]; continue; }
        const dx = x + .5 - cx, dy = y + .5 - cy, u = dx * co + dy * si, v = -dx * si + dy * co; let t;
        if (M) { const fx = ((u * .5 + .5) * M.n) | 0, fy = ((v * .5 + .5) * M.n) | 0; t = u > -1 && v > -1 && fx < M.n && fy < M.n ? M.a[fy * M.n + fx] / 255 : 0; } else { const d = u * u + v * v; t = d < P.lim2 ? P.a[(d * P.k) | 0] : 0; }
        if (t > 0 && G) t *= 1 - G.depth + G.depth * G.n[((y * G.s) & 255) << 8 | (x * G.s) & 255] / 255 * 1.6; if (t > 1) t = 1;
        const w0 = W[j], w1 = W[j + 1], w2 = W[j + 2], w3 = W[j + 3];
        if (t > 0) {
          const k = t * keep; let n0 = w0 + (c[q] - w0) * k, n1 = w1 + (c[q + 1] - w1) * k, n2 = w2 + (c[q + 2] - w2) * k, n3 = w3 + (c[q + 3] - w3) * k;
          if (mix) { const m = t * mix; n0 += (o.col[0] - n0) * m; n1 += (o.col[1] - n1) * m; n2 += (o.col[2] - n2) * m; n3 += (1 - n3) * m; }
          W[j] = n0; W[j + 1] = n1; W[j + 2] = n2; W[j + 3] = n3;
          if (n3 > .002) { V[j] = n0 / n3; V[j + 1] = n1 / n3; V[j + 2] = n2 / n3; V[j + 3] = n3 * 255 + .5; } else V[j + 3] = 0;
        }
        // what stays on the finger: mostly the old load, a little of what it just touched
        const p = 1 - keep * .92; c[q] += (w0 - c[q]) * p; c[q + 1] += (w1 - c[q + 1]) * p; c[q + 2] += (w2 - c[q + 2]) * p; c[q + 3] += (w3 - c[q + 3]) * p;
      }
      carry.on = true; S.px += (x1 - x0) * (y1 - y0); S.dabs++; S.mark(x0, y0, x1, y1);
    };
    S.bytes = () => S.L.length + S.V.length + S.A.byteLength + (S.C ? S.C.byteLength : 0) + (S.W ? S.W.byteLength : 0);
    return S;
  }
  /* how coverage becomes opacity: wet edges (thin inside, pigment gathered at the rim), darker or softer rim, hard cut */
  function edgeTable(wet, rim, cut) {
    if (!wet && !rim && !cut) return null; const t = new Float32Array(1024), W = wet / 100, E = rim / 100;
    for (let i = 0; i < 1024; i++) {
      let a = i / 1023; const bump = m => Math.exp(-Math.pow((a - m) / .16, 2));
      if (W) a = Math.min(1, Math.min(1, a * 5) * (1 - W + W * .36) * (a * (1 - W) + W) + W * .38 * Math.exp(-Math.pow((a - .2) / .11, 2)) * Math.min(1, a * 9));
      if (E > 0) a = Math.min(1, a * (1 - .25 * E) + E * .45 * bump(.45)); else if (E < 0) a = a + (a * a - a) * -E;
      if (cut) { const w = .5 - cut / 100 * .47; a = Math.min(1, Math.max(0, (a - .5 + w) / (2 * w))); }
      t[i] = a;
    }
    t[0] = 0; return t;
  }
  return { Surface, edgeTable, MODES, profile };
})();
