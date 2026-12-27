/* ===== SWEEP: the area a brush tip covers =====
   The way the old Flash brush worked: the tip is a flat shape, the stroke is every point it passed over, stored as one closed filled
   outline. For each step of the path the exact area swept by the tip is entered in a fine grid as a signed distance; the zero line of
   the grid is followed (marching squares) and fitted with Béziers. Loops, holes, sharp turns and changing width or angle all come out
   as one clean outline: no stamps, no gaps, no self-crossings, no spikes. */
const SWEEP = (() => {
  const { hypot, abs, min, max, cos, sin, ceil, floor, sqrt } = Math, D2R = Math.PI / 180;
  // tip outline (unit size, before scaling): used for the live line and the cursor
  const tip = (sq, k, a, n = 28) => { const c = cos(a), s = sin(a), o = []; if (sq) [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([x, y]) => { y *= k; o.push([x * c - y * s, x * s + y * c]); }); else for (let i = 0; i < n; i++) { const t = i / n * 6.283185307, x = cos(t), y = sin(t) * k; o.push([x * c - y * s, x * s + y * c]); } return o; };
  function hull(p) { p = p.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]); const X = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), L = [], U = []; for (const q of p) { while (L.length > 1 && X(L[L.length - 2], L[L.length - 1], q) <= 0) L.pop(); L.push(q); } for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (U.length > 1 && X(U[U.length - 2], U[U.length - 1], q) <= 0) U.pop(); U.push(q); } L.pop(); U.pop(); return L.concat(U); }
  // the piece between two samples {x, y, r, a}, as path data
  function piece(p, q, sq, k) { const F = v => v.toFixed(2), P = (z, n) => tip(sq, k, z.a, n).map(([x, y]) => [z.x + x * z.r, z.y + y * z.r]); return 'M' + hull(q ? P(p).concat(P(q)) : P(p)).map(z => F(z[0]) + ' ' + F(z[1])).join('L') + 'Z'; }

  /* S: samples {x, y, r (half size), a (angle)}, sq square tip, k thickness 0–1 → closed rings of points */
  function rings(S, sq, k, u) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, rm = 1e9, R = 0; S.forEach(p => { const e = p.r * (sq ? 1.4143 : 1); x0 = min(x0, p.x - e); y0 = min(y0, p.y - e); x1 = max(x1, p.x + e); y1 = max(y1, p.y + e); rm = min(rm, p.r * k); R = max(R, p.r); });
    let h = min(max(rm / 2.6, .16 * u, .1), max(.9 * u, R / 60)); const lim = 5e6, area = (x1 - x0 + 8 * h) * (y1 - y0 + 8 * h); if (area / (h * h) > lim) h = sqrt(area / lim);
    x0 -= 3 * h + .013; y0 -= 3 * h + .017; const W = ceil((x1 - x0) / h) + 4, H = ceil((y1 - y0) / h) + 4, G = new Float32Array(W * H).fill(1e6), ik = 1 / k, deep = -2.5 * h;
    // steps: long ones, and ones where the angle turns, are divided
    const T = []; S.forEach((p, i) => { if (!i) { T.push(p); return; } const q = S[i - 1], n = max(1, ceil(abs(p.a - q.a) / .05)); for (let j = 1; j <= n; j++) { const t = j / n; T.push({ x: q.x + (p.x - q.x) * t, y: q.y + (p.y - q.y) * t, r: q.r + (p.r - q.r) * t, a: q.a + (p.a - q.a) * t }); } });
    for (let i = 0; i < max(1, T.length - 1); i++) {
      const p = T[i], q = T[i + 1] || p, a = (p.a + q.a) / 2, c = cos(a), s = sin(a), e = max(p.r, q.r) * (sq ? 1.4143 : 1) + 2 * h, g0 = max(0, floor((min(p.x, q.x) - e - x0) / h)), g1 = min(W - 1, ceil((max(p.x, q.x) + e - x0) / h)), h0 = max(0, floor((min(p.y, q.y) - e - y0) / h)), h1 = min(H - 1, ceil((max(p.y, q.y) + e - y0) / h));
      // in the tip's own space (turned, and stretched so that it is a circle or a square)
      const dx = q.x - p.x, dy = q.y - p.y, vx = dx * c + dy * s, vy = (-dx * s + dy * c) * ik, r0 = p.r, dr = q.r - p.r, L2 = vx * vx + vy * vy, L = sqrt(L2), un = c * h, vn = -s * h * ik, sl = !sq && L > 1e-9 ? dr / L : 0, near = sqrt(max(1e-9, 1 - sl * sl)), dot = L < 1e-9 || abs(sl) >= .999;
      for (let y = h0; y <= h1; y++) {
        const Y = y0 + y * h - p.y; let X = x0 + g0 * h - p.x, U = X * c + Y * s, V = (-X * s + Y * c) * ik;
        for (let x = g0, i = y * W + g0; x <= g1; x++, i++, U += un, V += vn) {
          if (G[i] < deep) continue; let f;
          if (!sq) {
            if (dot) { f = min(hypot(U, V) - r0, hypot(U - vx, V - vy) - r0 - dr); }
            else { const al = (U * vx + V * vy) / L2, pe = abs(U * vy - V * vx) / L; let t = al + pe * sl / near / L; t = t < 0 ? 0 : t > 1 ? 1 : t; f = hypot(U - vx * t, V - vy * t) - r0 - dr * t; }
          } else {
            const at = t => { t = t < 0 ? 0 : t > 1 ? 1 : t; const a = abs(U - vx * t), b = abs(V - vy * t); return (a > b ? a : b) - r0 - dr * t; };
            f = min(at(0), at(1)); if (L > 1e-9) { if (abs(vx) > 1e-9) f = min(f, at(U / vx)); if (abs(vy) > 1e-9) f = min(f, at(V / vy)); if (abs(vx - vy) > 1e-9) f = min(f, at((U - V) / (vx - vy))); if (abs(vx + vy) > 1e-9) f = min(f, at((U + V) / (vx + vy))); }
          }
          if (f < G[i]) G[i] = f;
        }
      }
    }
    // follow the zero line; every crossed grid edge has one point, every cell joins its edges with the covered side on the same hand
    const nx = new Map(), E = (x, y, v) => (y * W + x) * 2 + v, pt = e => { const v = e & 1, i = e >> 1, x = i % W, y = (i / W) | 0, a = G[i], b = G[v ? i + W : i + 1], t = a / (a - b), m = t < .02 ? .02 : t > .98 ? .98 : t; return [x0 + (x + (v ? 0 : m)) * h, y0 + (y + (v ? m : 0)) * h]; };
    for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) {
      const i = y * W + x, A = G[i] < 0, B = G[i + 1] < 0, C = G[i + W + 1] < 0, D = G[i + W] < 0, m = (A ? 1 : 0) | (B ? 2 : 0) | (C ? 4 : 0) | (D ? 8 : 0); if (!m || m === 15) continue;
      const t = E(x, y, 0), r = E(x + 1, y, 1), b = E(x, y + 1, 0), l = E(x, y, 1), j = (p, q) => nx.set(p, q), mid = G[i] + G[i + 1] + G[i + W + 1] + G[i + W] < 0;
      switch (m) { case 1: j(l, t); break; case 2: j(t, r); break; case 3: j(l, r); break; case 4: j(r, b); break; case 6: j(t, b); break; case 7: j(l, b); break; case 8: j(b, l); break; case 9: j(b, t); break; case 11: j(b, r); break; case 12: j(r, l); break; case 13: j(r, t); break; case 14: j(t, l); break; case 5: if (mid) { j(l, b); j(r, t); } else { j(l, t); j(r, b); } break; case 10: if (mid) { j(t, l); j(b, r); } else { j(t, r); j(b, l); } break; }
    }
    const out = []; while (nx.size) { const s = nx.keys().next().value, o = []; let e = s; while (nx.has(e)) { const n = nx.get(e); nx.delete(e); o.push(pt(e)); e = n; } if (o.length > 5) out.push(o); }
    return { rings: out, h };
  }

  /* rings → Béziers. Corners stay corners; `smooth` 0–1 evens out the hand's wobble in the outline */
  function fit(ring, h, u, smooth, sq) {
    const n0 = ring.length; let ar = 0; for (let i = 0; i < n0; i++) { const a = ring[i], b = ring[(i + 1) % n0]; ar += a[0] * b[1] - b[0] * a[1]; } if (abs(ar) / 2 < h * h * 3) return null;
    // start at the sharpest place, so that the seam never lands on a smooth run
    const w = max(3, Math.round(1.1 / h * u)) | 0, turn = i => { const a = ring[(i - w + n0) % n0], b = ring[i], c = ring[(i + w) % n0], x1 = b[0] - a[0], y1 = b[1] - a[1], x2 = c[0] - b[0], y2 = c[1] - b[1], l = hypot(x1, y1) * hypot(x2, y2); return l ? (x1 * x2 + y1 * y2) / l : 1; };
    let best = 0, bt = 2; if (n0 > 2 * w) for (let i = 0; i < n0; i++) { const t = turn(i); if (t < bt) { bt = t; best = i; } } const P = ring.slice(best).concat(ring.slice(0, best)); P.push(P[0]);
    const step = max(h * .9, .45 * u), pts = INK.resample(P.map(p => [p[0], p[1], 0]), step), cs = INK.corners(pts, max(2, Math.round(1.5 * u / step)), sq ? 38 : 58), tol = sq ? (.1 + smooth * .12) * u : (.12 + smooth * .5) * u + h * .12, sm = sq ? 0 : smooth * 1.6 * u / step, o = [];
    for (let c = 0; c < cs.length - 1; c++) { let s = pts.slice(cs[c], cs[c + 1] + 1); if (s.length < 2) continue; if (sm > .3 && s.length > 6) s = INK.smoothPiece(s, sm, 0); INK.fitCubic(s.map(q => [q[0], q[1]]), tol).forEach(b => o.push(b)); }
    return o.length ? o : null;
  }

  /* raw samples [x, y, pressure, speed, tilt, azimuth, roll] + the brush → size and angle along the path */
  const pw = (B, p) => { // the pen's pressure → part of the brush size
    const th = B.fThr / 100, x = p <= th ? 0 : (p - th) / (1 - th), g = Math.pow(2, (50 - B.fSen) / 25); return (B.fMin + (B.fMax - B.fMin) * STROKE.atCurve(STROKE.curve(B.curve), Math.pow(x, g))) / 100;
  };
  function angles(L, B) { // L: [{tl, az, tw, dx, dy}] → radians, turned smoothly, never the long way round
    const A0 = B.ang * D2R, per = shape(B).sq && B.fFlat < 1 ? Math.PI / 2 : Math.PI, near = (a, b) => b + (((a - b) % per + per * 1.5) % per) - per / 2; let cur = null, seen = false;
    return L.map(q => { let a = A0; if (B.rotBy === 'dir' && (q.dx || q.dy)) a = Math.atan2(q.dy, q.dx) + A0; else if (B.rotBy === 'twist' && q.tw) a = A0 + q.tw * D2R; if (B.fTilt && q.tl > .06) { seen = true; const t = near(q.az, a); a += (t - a) * min(1, B.fTiltS / 100 * min(1, q.tl * 2.4)); } cur = cur == null ? a : cur + (near(a, cur) - cur) * (B.rotBy === 'fixed' && !seen ? 1 : .22); return cur; });
  }
  const shape = B => ({ sq: B.fShp === 'square' || B.fShp === 'flat', k: max(.04, 1 - B.fFlat / 100) });
  // smoothed samples of the finished stroke
  function samples(raw, B, o) {
    const W = o.width / 2, r = INK.refine(raw.map(q => [q[0], q[1], o.pressure && B.fPr ? q[2] : 1]), o.set, o.u, false), use = o.pressure && B.fPr, f = p => W * (use ? pw(B, p) : 1); const len = [0]; for (let i = 1; i < raw.length; i++) len.push(len[i - 1] + hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1])); const T = len[len.length - 1] || 1;
    let pts = r.dot ? [[raw[0][0], raw[0][1], use ? max(...raw.map(q => q[2])) : 1]] : r.samples, s = 0, j = 0; const tot = pts.reduce((a, p, i) => i ? a + hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0, 0) || 1;
    if (use && B.pSm) { const k = 1 - B.pSm / 100 * .9; let a = pts[0][2]; const fw = pts.map(p => a += (p[2] - a) * k); a = pts[pts.length - 1][2]; const bw = pts.slice().reverse().map(p => a += (p[2] - a) * k).reverse(); pts = pts.map((p, i) => [p[0], p[1], (fw[i] + bw[i]) / 2]); } // both ways, so the width does not lag behind the hand
    const at = pts.map((p, i) => { if (i) s += hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]); const t = s / tot * T; while (j < raw.length - 2 && len[j + 1] < t) j++; const q = raw[j], a = pts[max(0, i - 2)], b = pts[min(pts.length - 1, i + 2)]; return { tl: q[4] || 0, az: q[5] || 0, tw: q[6] || 0, dx: b[0] - a[0], dy: b[1] - a[1] }; }), an = angles(at, B);
    const out = pts.map((p, i) => ({ x: p[0], y: p[1], r: max(.12 * o.u, f(p[2])), a: an[i] })); 
    // only the points that matter: in between, position, width and angle change evenly to within a small fraction of a pixel
    const n = out.length, mark = new Uint8Array(n), tol = .07 * o.u, todo = [[0, n - 1]]; mark[0] = mark[n - 1] = 1;
    while (todo.length) { const [i, j] = todo.pop(); if (j - i < 2) continue; const p = out[i], q = out[j], dx = q.x - p.x, dy = q.y - p.y, L2 = dx * dx + dy * dy; let m = 0, at = 0; for (let k = i + 1; k < j; k++) { const z = out[k]; let t = L2 > 1e-9 ? ((z.x - p.x) * dx + (z.y - p.y) * dy) / L2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; const e = hypot(z.x - p.x - dx * t, z.y - p.y - dy * t) + abs(z.r - p.r - (q.r - p.r) * t) + abs(z.a - p.a - (q.a - p.a) * t) * z.r * .5; if (e > m) { m = e; at = k; } } if (m > tol) { mark[at] = 1; todo.push([i, at], [at, j]); } }
    const keep = out.filter((q, i) => mark[i]); return { S: keep, r };
  }
  function build(raw, o) {
    const B = o.brush, { sq, k } = shape(B), { S, r } = samples(raw, B, o), g = rings(S, sq, k, o.u), sm = (o.set.out || 0) / 100, L = g.rings.map(q => fit(q, g.h, o.u, sm, sq)).filter(Boolean); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; L.forEach(l => l.forEach(b => b.forEach(p => { x0 = min(x0, p[0]); y0 = min(y0, p[1]); x1 = max(x1, p[0]); y1 = max(y1, p[1]); })));
    const d = (ox = 0, oy = 0) => L.map(l => INK.segsD(l, ox, oy, true)).join('');
    return { bbox: { x0, y0, x1, y1 }, d, info: { anchors: L.reduce((a, l) => a + l.length, 0), corners: r.corners || 0, holes: L.length - 1 }, markup: (ox = 0, oy = 0) => `<path d="${d(ox, oy)}" fill="${o.color}" fill-rule="evenodd"/>` };
  }
  // the area of a line of constant width, for line art in the way of a brush
  const line = (pts, w, u) => { const g = rings(pts.map(p => ({ x: p[0], y: p[1], r: w / 2, a: 0 })), false, 1, u); return g.rings.map(q => fit(q, g.h, u, 0, false)).filter(Boolean).map(l => INK.segsD(l, 0, 0, true)).join(''); };
  return { build, piece, pw, angles, shape, tip, line, samples };
})();
