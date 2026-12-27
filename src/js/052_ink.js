/* ===== INK: vector pen stroke refinement =====
   Pipeline (all distances are given in screen px at draw time and scaled by `u` = doc units per px,
   so the result looks the same at any zoom and any drawing speed):
     stabiliser (live, "pulled string")  → arc-length resampling (speed independent)
     → corner detection (turning angle over a fixed arc window, non-max suppressed)
     → edge-pinned Gaussian smoothing per piece between corners (no drift at ends/corners)
     → least-squares cubic Bézier fitting per piece (Schneider) with tolerance = simplification/precision
   Output is editable SVG path data: a stroked centre line, or — when real pen pressure is present —
   a filled outline whose width follows the pressure. */
const INK = (() => {
  const PRESETS = {
    off: { smooth: 0, stab: 0, simplify: 0, corner: 100, precision: 100 },
    low: { smooth: 22, stab: 10, simplify: 25, corner: 75, precision: 70 },
    medium: { smooth: 45, stab: 25, simplify: 45, corner: 55, precision: 55 },
    high: { smooth: 72, stab: 45, simplify: 65, corner: 35, precision: 40 },
  };
  const KEYS = ['smooth', 'stab', 'simplify', 'corner', 'precision'];
  function params(set, u) {
    return {
      spacing: 1.25 * u,
      sigma: (set.smooth / 100) * 7 * u,
      cornerDeg: set.corner <= 0 ? 999 : 100 - set.corner * 0.65,
      win: 8 * u,
      tol: (0.25 + (set.simplify / 100) * 3) * (1.6 - set.precision / 100) * u,
      stabR: (set.stab / 100) * 14 * u,
    };
  }
  const presetOf = set => Object.keys(PRESETS).find(k => KEYS.every(q => PRESETS[k][q] === set[q])) || 'custom';

  /* ---------- vector helpers ---------- */
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], add = (a, b) => [a[0] + b[0], a[1] + b[1]], mul = (a, s) => [a[0] * s, a[1] * s];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1], len = a => Math.hypot(a[0], a[1]);
  const norm = a => { const l = len(a); return l > 1e-12 ? [a[0] / l, a[1] / l] : [0, 0]; };
  const bez = (b, t) => { const m = 1 - t; return [m * m * m * b[0][0] + 3 * m * m * t * b[1][0] + 3 * m * t * t * b[2][0] + t * t * t * b[3][0], m * m * m * b[0][1] + 3 * m * m * t * b[1][1] + 3 * m * t * t * b[2][1] + t * t * t * b[3][1]]; };
  const bez1 = (b, t) => { const m = 1 - t; return [3 * (m * m * (b[1][0] - b[0][0]) + 2 * m * t * (b[2][0] - b[1][0]) + t * t * (b[3][0] - b[2][0])), 3 * (m * m * (b[1][1] - b[0][1]) + 2 * m * t * (b[2][1] - b[1][1]) + t * t * (b[3][1] - b[2][1]))]; };
  const bez2 = (b, t) => [6 * ((1 - t) * (b[2][0] - 2 * b[1][0] + b[0][0]) + t * (b[3][0] - 2 * b[2][0] + b[1][0])), 6 * ((1 - t) * (b[2][1] - 2 * b[1][1] + b[0][1]) + t * (b[3][1] - 2 * b[2][1] + b[1][1]))];

  /* ---------- live stabiliser: the ink point trails the pointer on a string of length R ---------- */
  function Stabilizer(R) {
    let p = null;
    return {
      push(x, y, pr) {
        if (!p || R <= 0) { p = [x, y, pr]; return p; }
        const dx = x - p[0], dy = y - p[1], d = Math.hypot(dx, dy);
        if (d <= R) { p = [p[0], p[1], pr]; return null; }
        const k = (d - R) / d; p = [p[0] + dx * k, p[1] + dy * k, pr]; return p;
      },
    };
  }

  /* ---------- resampling to uniform arc length (removes the effect of drawing speed) ---------- */
  function resample(pts, step) {
    const out = [pts[0].slice()]; let carry = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-9) continue;
      let t = step - carry;
      while (t <= L) { const k = t / L; out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]); t += step; }
      carry = L - (t - step);
    }
    const last = pts[pts.length - 1], o = out[out.length - 1];
    if (Math.hypot(last[0] - o[0], last[1] - o[1]) > step * 0.3) out.push(last.slice()); else out[out.length - 1] = last.slice();
    return out;
  }

  /* ---------- corners: turning angle over ±window, keep local maxima above the threshold ---------- */
  function corners(p, W, thrDeg) {
    const n = p.length, ang = new Float32Array(n), res = [0];
    if (thrDeg >= 180 || n < 2 * W + 1) { res.push(n - 1); return res; }
    for (let i = W; i < n - W; i++) {
      const a = norm(sub(p[i], p[i - W])), b = norm(sub(p[i + W], p[i]));
      ang[i] = Math.acos(Math.max(-1, Math.min(1, dot(a, b)))) * 180 / Math.PI;
    }
    for (let i = W; i < n - W; i++) {
      if (ang[i] < thrDeg) continue;
      let isMax = true; for (let j = Math.max(0, i - W); j <= Math.min(n - 1, i + W); j++) if (ang[j] > ang[i] || (ang[j] === ang[i] && j < i)) { isMax = false; break; }
      if (isMax && i - res[res.length - 1] >= 2) res.push(i);
    }
    if (n - 1 - res[res.length - 1] < 2 && res.length > 1) res.pop();
    res.push(n - 1);
    return res;
  }

  /* ---------- Gaussian smoothing with the window shrinking toward the piece ends (ends stay put) ---------- */
  function smoothPiece(p, sig, sigP) {
    const n = p.length; if (n < 3 || (sig <= 0 && sigP <= 0)) return p.map(q => q.slice());
    const out = new Array(n);
    for (let i = 0; i < n; i++) {
      const edge = Math.min(i, n - 1 - i), s = Math.min(sig, edge / 2), sp = Math.min(sigP, edge / 2 + 2);
      let sx = 0, sy = 0, sw = 0, spp = 0, swp = 0;
      const R = Math.ceil(3 * Math.max(s, sp, 0.01));
      for (let j = Math.max(0, i - R); j <= Math.min(n - 1, i + R); j++) {
        const d = j - i;
        if (s > 0.05 && Math.abs(d) <= 3 * s) { const w = Math.exp(-d * d / (2 * s * s)); sx += p[j][0] * w; sy += p[j][1] * w; sw += w; }
        if (sp > 0.05) { const w = Math.exp(-d * d / (2 * sp * sp)); spp += p[j][2] * w; swp += w; }
      }
      out[i] = [sw ? sx / sw : p[i][0], sw ? sy / sw : p[i][1], swp ? spp / swp : p[i][2]];
    }
    return out;
  }

  /* ---------- least-squares cubic fitting (Schneider, Graphics Gems I) ---------- */
  function tangentAt(P, i, dir) {
    const k = Math.min(3, P.length - 1);
    return norm(sub(P[dir > 0 ? i + k : i - k], P[i]));
  }
  function chordParam(P, f, l) {
    const u = [0]; for (let i = f + 1; i <= l; i++) u.push(u[u.length - 1] + len(sub(P[i], P[i - 1])));
    const L = u[u.length - 1] || 1; return u.map(v => v / L);
  }
  function generate(P, f, l, u, t1, t2) {
    const p0 = P[f], p3 = P[l]; let C00 = 0, C01 = 0, C11 = 0, X0 = 0, X1 = 0;
    for (let i = 0; i < u.length; i++) {
      const t = u[i], m = 1 - t, b0 = m * m * m, b1 = 3 * m * m * t, b2 = 3 * m * t * t, b3 = t * t * t;
      const A1 = mul(t1, b1), A2 = mul(t2, b2);
      C00 += dot(A1, A1); C01 += dot(A1, A2); C11 += dot(A2, A2);
      const tmp = sub(P[f + i], add(mul(p0, b0 + b1), mul(p3, b2 + b3)));
      X0 += dot(A1, tmp); X1 += dot(A2, tmp);
    }
    const det = C00 * C11 - C01 * C01, seg = len(sub(p3, p0));
    let a1 = Math.abs(det) > 1e-12 ? (X0 * C11 - X1 * C01) / det : 0, a2 = Math.abs(det) > 1e-12 ? (C00 * X1 - C01 * X0) / det : 0;
    if (a1 < 1e-6 * seg || a2 < 1e-6 * seg || a1 > seg * 3 || a2 > seg * 3) a1 = a2 = seg / 3;
    return [p0, add(p0, mul(t1, a1)), add(p3, mul(t2, a2)), p3];
  }
  function maxErr(P, f, l, b, u) {
    let m = 0, at = Math.floor((l - f + 1) / 2) + f;
    for (let i = f + 1; i < l; i++) { const d = sub(bez(b, u[i - f]), P[i]), e = dot(d, d); if (e >= m) { m = e; at = i; } }
    return [m, Math.max(f + 1, Math.min(l - 1, at))];
  }
  function reparam(P, f, l, u, b) {
    return u.map((t, i) => {
      const q = sub(bez(b, t), P[f + i]), q1 = bez1(b, t), q2 = bez2(b, t), den = dot(q1, q1) + dot(q, q2);
      if (Math.abs(den) < 1e-12) return t; const r = t - dot(q, q1) / den; return r < 0 ? 0 : r > 1 ? 1 : r;
    });
  }
  function fitRec(P, f, l, t1, t2, e2, depth, out) {
    if (l - f === 1) { const d = len(sub(P[l], P[f])) / 3; out.push([P[f], add(P[f], mul(t1, d)), add(P[l], mul(t2, d)), P[l]]); return; }
    // a run that is straight within a fraction of the tolerance stays an exact straight segment
    const ch = sub(P[l], P[f]), cl = len(ch);
    if (cl > 1e-9) { let md = 0; for (let i = f + 1; i < l && md * md <= e2 * 0.12; i++) md = Math.max(md, Math.abs(ch[0] * (P[i][1] - P[f][1]) - ch[1] * (P[i][0] - P[f][0])) / cl);
      if (md * md <= e2 * 0.12) { const dv = mul(ch, 1 / 3); out.push([P[f], add(P[f], dv), sub(P[l], dv), P[l]]); return; } }
    let u = chordParam(P, f, l), b = generate(P, f, l, u, t1, t2), [m, sp] = maxErr(P, f, l, b, u);
    if (m < e2) { out.push(b); return; }
    if (m < e2 * 16) for (let k = 0; k < 6; k++) { u = reparam(P, f, l, u, b); b = generate(P, f, l, u, t1, t2); [m, sp] = maxErr(P, f, l, b, u); if (m < e2) { out.push(b); return; } }
    if (depth > 32) { out.push(b); return; }
    let tc = norm(sub(P[sp - 1], P[sp + 1])); if (!tc[0] && !tc[1]) tc = norm(sub(P[sp - 1], P[sp]));
    fitRec(P, f, sp, t1, tc, e2, depth + 1, out); fitRec(P, sp, l, mul(tc, -1), t2, e2, depth + 1, out);
  }
  function fitCubic(P, tol) {
    const out = []; if (P.length < 2) return out;
    fitRec(P, 0, P.length - 1, tangentAt(P, 0, 1), tangentAt(P, P.length - 1, -1), tol * tol, 0, out);
    return out;
  }

  /* ---------- full refinement of a raw stroke [[x,y,pressure]…] ---------- */
  function refine(raw, set, u, closed) {
    const P = params(set, u);
    let pts = raw.filter((p, i) => i === 0 || Math.hypot(p[0] - raw[i - 1][0], p[1] - raw[i - 1][1]) > 1e-9).map(p => [p[0], p[1], p[2] == null ? 0.5 : p[2]]);
    if (closed && pts.length > 2) pts.push(pts[0].slice());
    let total = 0; for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (pts.length < 2 || total < 1.2 * u) return { dot: pts[0], segs: [], samples: pts, total };
    const step = Math.min(P.spacing, total / 4);
    const rs = resample(pts, step);
    const W = Math.max(2, Math.round(P.win / step));
    const cs = corners(rs, W, P.cornerDeg);
    const sig = P.sigma / step, segs = [], samples = [];
    for (let c = 0; c < cs.length - 1; c++) {
      let seg = rs.slice(cs[c], cs[c + 1] + 1);
      // stabilise each piece on its own so the pulled string never rounds off a detected corner
      if (P.stabR > 0 && seg.length > 3) {
        const sb = Stabilizer(P.stabR), out = []; seg.forEach(q => { const r = sb.push(q[0], q[1], q[2]); if (r) out.push(r.slice()); });
        const e = seg[seg.length - 1], l = out[out.length - 1]; if (!l || Math.hypot(e[0] - l[0], e[1] - l[1]) > 1e-9) out.push(e.slice());
        if (out.length >= 2) seg = resample(out, step);
      }
      const piece = smoothPiece(seg, sig, Math.max(sig * 2, 3));
      if (c) piece.shift(); samples.push(...piece);
      const fitPts = c ? [samples[samples.length - piece.length - 1], ...piece] : piece;
      fitCubic(fitPts.map(q => [q[0], q[1]]), P.tol).forEach(b => segs.push(b));
    }
    return { segs, samples, corners: cs.length - 2, total };
  }

  /* ---------- geometry → path data ---------- */
  const F = v => (Math.round(v * 100) / 100).toString();
  const Pt = p => F(p[0]) + ' ' + F(p[1]);
  function segsD(segs, ox = 0, oy = 0, close = false) {
    if (!segs.length) return '';
    const o = p => [p[0] - ox, p[1] - oy];
    let d = 'M' + Pt(o(segs[0][0]));
    segs.forEach(b => { d += 'C' + Pt(o(b[1])) + ' ' + Pt(o(b[2])) + ' ' + Pt(o(b[3])); });
    return close ? d + 'Z' : d;
  }
  function bboxOf(segs) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    segs.forEach(b => b.forEach(p => { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }));
    return { x0, y0, x1, y1 };
  }

  /* variable-width outline from the fitted centre line + smoothed pressure samples */
  function outline(segs, samples, wAt, u, cap0 = 'round') {
    // pressure by arc fraction
    const cum = [0]; for (let i = 1; i < samples.length; i++) cum.push(cum[i - 1] + Math.hypot(samples[i][0] - samples[i - 1][0], samples[i][1] - samples[i - 1][1]));
    const T = cum[cum.length - 1] || 1;
    const prAt = f => { const s = f * T; let lo = 0, hi = cum.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] < s) lo = m; else hi = m; } const k = cum[hi] > cum[lo] ? (s - cum[lo]) / (cum[hi] - cum[lo]) : 0; return samples[lo][2] + (samples[hi][2] - samples[lo][2]) * Math.max(0, Math.min(1, k)); };
    const segLen = segs.map(b => { let L = 0, p = b[0]; for (let i = 1; i <= 8; i++) { const q = bez(b, i / 8); L += len(sub(q, p)); p = q; } return L; });
    const LT = segLen.reduce((a, b) => a + b, 0) || 1;
    const L = [], Rr = []; let acc = 0, prevN = null;
    segs.forEach((b, si) => {
      const n = Math.max(2, Math.ceil(segLen[si] / (1.5 * u)));
      for (let i = si ? 1 : 0; i <= n; i++) {
        const t = i / n, p = bez(b, t), tg = norm(bez1(b, t)), nr = [-tg[1], tg[0]], w = wAt(prAt((acc + segLen[si] * t) / LT), tg, acc + segLen[si] * t, LT) / 2;
        if (i === 0 && prevN && dot(prevN, nr) < 0.97) {   // round join at a corner
          let a0 = Math.atan2(prevN[1], prevN[0]), a1 = Math.atan2(nr[1], nr[0]); let da = a1 - a0; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
          const k = Math.ceil(Math.abs(da) / (Math.PI / 10));
          for (let j = 1; j < k; j++) { const a = a0 + da * j / k, m = [Math.cos(a), Math.sin(a)]; L.push(add(p, mul(m, w))); Rr.push(sub(p, mul(m, w))); }
        }
        L.push(add(p, mul(nr, w))); Rr.push(sub(p, mul(nr, w))); prevN = nr;
      }
      acc += segLen[si];
    });
    // round caps
    const cap = (p, nr, w, fromLeft) => { const pts = [], a0 = Math.atan2(nr[1], nr[0]); for (let j = 1; j < 10; j++) { const a = a0 + (fromLeft ? -1 : 1) * Math.PI * j / 10; pts.push(add(p, mul([Math.cos(a), Math.sin(a)], w))); } return pts; };
    const sEnd = segs[segs.length - 1][3], tEnd = norm(bez1(segs[segs.length - 1], 1)), nEnd = [-tEnd[1], tEnd[0]], wEnd = wAt(prAt(1), tEnd, LT, LT) / 2;
    const sSt = segs[0][0], tSt = norm(bez1(segs[0], 0)), nSt = [-tSt[1], tSt[0]], wSt = wAt(prAt(0), tSt, 0, LT) / 2;
    const flat = cap0 === 'flat', ring = [...L, ...(flat ? [] : cap(sEnd, nEnd, wEnd, true)), ...Rr.reverse(), ...(flat ? [] : cap(sSt, mul(nSt, -1), wSt, true))];
    ring.push(ring[0]);
    // fit the ring in pieces split at sharp turns so joins stay crisp
    const pts = resample(ring.map(p => [p[0], p[1], 0]), 0.9 * u), cs = corners(pts, 3, 70), out = [];
    for (let c = 0; c < cs.length - 1; c++) fitCubic(pts.slice(cs[c], cs[c + 1] + 1).map(q => [q[0], q[1]]), 0.3 * u).forEach(b => out.push(b));
    return out;
  }

  /* raw [[x,y,p,speed,tilt]] → { markup(ox,oy), bbox, info }. With o.brush the width follows that brush: dynamics, taper, nib, caps */
  function build(raw, o) {
    if (o.rg) { const b = build(raw, Object.assign({}, o, { rg: null })), d = REGION.apply(b.d(), o.rg); return { bbox: d ? REGION.boxOf(d) : b.bbox, info: b.info, cut: true, empty: !d, d: (x = 0, y = 0) => x || y ? REGION.shift({ d }, -x, -y).d : d, markup: (x = 0, y = 0) => `<path d="${d ? (x || y ? REGION.shift({ d }, -x, -y).d : d) : 'M0 0'}" fill="${o.color}"/>` }; }
    const B = o.brush;
    if (B && B.fl) return SWEEP.build(raw, o);
    if (B) {
      const W = o.width, r = refine(STROKE.widths(raw, B, o.pressure), o.set, o.u, false), Lin = B.tIn / 100 * 14 * Math.max(4, W) * .5, Lout = B.tOut / 100 * 14 * Math.max(4, W) * .5, m = B.tMin / 100, ea = t => t >= 1 ? 1 : 1 - (1 - t) * (1 - t);
      const an = B.ang * Math.PI / 180, nib = B.asp < 99, ca = Math.cos(an), sa = Math.sin(an), k = B.asp / 100;
      const wAt = (f, tg, s, L) => { let t = 1; if (tg && L > W * .7) { const fit = Math.min(1, L / (Lin + Lout + 1e-6)); if (Lin) t = ea(s / (Lin * fit)); if (Lout) t = Math.min(t, ea((L - s) / (Lout * fit))); t = m + (1 - m) * t; } let n = 1; if (nib && tg) { const x = tg[0] * ca + tg[1] * sa, y = -tg[0] * sa + tg[1] * ca; n = Math.hypot(y, x * k); } return Math.max(.12, W * f * t * n); };
      if (!r.dot && (B.size_p || B.size_v || B.size_t || B.tIn || B.tOut || nib || B.simP)) {
        const ol = outline(r.segs, r.samples, wAt, o.u, B.cap), b = bboxOf(ol);
        return { bbox: b, d: (ox = 0, oy = 0) => segsD(ol, ox, oy, true), info: { anchors: r.segs.length + 1, corners: r.corners, outline: ol.length }, markup: (ox = 0, oy = 0) => `<path d="${segsD(ol, ox, oy, true)}" fill="${o.color}"/>` };
      }
      if (r.dot) { const [x, y, f] = r.dot, q = Math.max(.3, W * f / 2); if (nib) { const X = q * ca, Y = q * sa, x2 = -q * k * sa, y2 = q * k * ca, D = (ox, oy) => `M${F(x - X - x2 - ox)} ${F(y - Y - y2 - oy)}L${F(x + X - x2 - ox)} ${F(y + Y - y2 - oy)}L${F(x + X + x2 - ox)} ${F(y + Y + y2 - oy)}L${F(x - X + x2 - ox)} ${F(y - Y + y2 - oy)}Z`; return { bbox: { x0: x - q, y0: y - q, x1: x + q, y1: y + q }, info: { anchors: 1, corners: 0 }, d: D, markup: (ox = 0, oy = 0) => `<path d="${D(ox, oy)}" fill="${o.color}"/>` }; }
        return { bbox: { x0: x - q, y0: y - q, x1: x + q, y1: y + q }, info: { anchors: 1, corners: 0 }, d: (ox = 0, oy = 0) => `M${F(x - q - ox)} ${F(y - oy)}a${F(q)} ${F(q)} 0 1 0 ${F(2 * q)} 0a${F(q)} ${F(q)} 0 1 0 ${F(-2 * q)} 0Z`, markup: (ox = 0, oy = 0) => `<circle cx="${F(x - ox)}" cy="${F(y - oy)}" r="${F(q)}" fill="${o.color}"/>` }; }
      const b = bboxOf(r.segs), h = W / 2, cp = B.cap === 'flat' ? 'butt' : 'round';
      return { bbox: { x0: b.x0 - h, y0: b.y0 - h, x1: b.x1 + h, y1: b.y1 + h }, info: { anchors: r.segs.length + 1, corners: r.corners }, d: (ox = 0, oy = 0) => segsD(outline(r.segs, r.samples, () => W, o.u, B.cap), ox, oy, true),
        markup: (ox = 0, oy = 0) => `<path d="${segsD(r.segs, ox, oy)}" fill="none" stroke="${o.color}" stroke-width="${F(W)}" stroke-linecap="${cp}" stroke-linejoin="round"/>` };
    }
    const r = refine(raw, o.set, o.u, false), color = o.color, W = o.width;
    const minW = 0.18, wAt = p => W * (o.pressure ? minW + (1 - minW) * Math.pow(Math.max(0, Math.min(1, p)), 0.75) : 1);
    if (r.dot) {
      const [x, y, p] = r.dot, rr = Math.max(0.3, wAt(p) / 2);
      return { bbox: { x0: x - rr, y0: y - rr, x1: x + rr, y1: y + rr }, info: { anchors: 1, corners: 0 },
        markup: (ox = 0, oy = 0) => `<circle cx="${F(x - ox)}" cy="${F(y - oy)}" r="${F(rr)}" fill="${color}"/>` };
    }
    if (o.pressure) {
      const ol = outline(r.segs, r.samples, wAt, o.u), b = bboxOf(ol);
      return { bbox: b, info: { anchors: r.segs.length + 1, corners: r.corners, outline: ol.length },
        markup: (ox = 0, oy = 0) => `<path d="${segsD(ol, ox, oy, true)}" fill="${color}"/>` };
    }
    const b = bboxOf(r.segs), h = W / 2;
    return { bbox: { x0: b.x0 - h, y0: b.y0 - h, x1: b.x1 + h, y1: b.y1 + h }, info: { anchors: r.segs.length + 1, corners: r.corners },
      markup: (ox = 0, oy = 0) => `<path d="${segsD(r.segs, ox, oy)}" fill="none" stroke="${color}" stroke-width="${F(W)}" stroke-linecap="round" stroke-linejoin="round"/>` };
  }

  /* re-fit an editable sub-path (geo format: [x0,y0, c1x,c1y,c2x,c2y,x,y, …]).
     Existing artwork is treated differently from a live stroke: no stabiliser (that is a drawing-time
     filter), and every anchor where the path data itself has a real tangent break is locked as a
     corner, so designed shapes keep their straight edges and points. */
  function smoothSub(a, closed, set, u) {
    if (a.length < 8) return a;
    const nSeg = (a.length - 2) / 6, P = params(set, u), lockDeg = Math.max(20, Math.min(P.cornerDeg, 180) * 0.5);
    const anc = k => [a[k ? 2 + 6 * (k - 1) + 4 : 0], a[k ? 2 + 6 * (k - 1) + 5 : 1]];
    const segOf = k => [anc(k - 1), [a[2 + 6 * (k - 1)], a[3 + 6 * (k - 1)]], [a[4 + 6 * (k - 1)], a[5 + 6 * (k - 1)]], anc(k)];   // k = 1..nSeg
    const tIn = k => { const b = segOf(k); let d = sub(b[3], b[2]); if (len(d) < 1e-9) d = sub(b[3], b[1]); if (len(d) < 1e-9) d = sub(b[3], b[0]); return norm(d); };
    const tOut = k => { const b = segOf(k + 1); let d = sub(b[1], b[0]); if (len(d) < 1e-9) d = sub(b[2], b[0]); if (len(d) < 1e-9) d = sub(b[3], b[0]); return norm(d); };
    const isCorner = k => { const i = k === 0 ? nSeg : k, o = k === nSeg ? 1 : k + 1; const v1 = tIn(i), v2 = tOut(o - 1); return Math.acos(Math.max(-1, Math.min(1, dot(v1, v2)))) * 180 / Math.PI > lockDeg; };
    const dup = closed && Math.hypot(anc(nSeg)[0] - a[0], anc(nSeg)[1] - a[1]) < 1e-6;
    let locks = [];
    for (let k = 1; k < nSeg; k++) if (isCorner(k)) locks.push(k);
    if (closed && dup && isCorner(0)) locks.unshift(0);
    const set2 = Object.assign({}, set, { stab: 0 });
    // drift guard: the refit may not leave the original outline by more than `limit`; if it does,
    // smoothing and simplification are reduced and the run is fitted again
    const limit = (0.8 + set.smooth / 100 * 2.2) * u;
    const devOf = (segs, pts) => { let m = 0; segs.forEach(b => { for (let q = 0; q <= 8; q++) { const p = bez(b, q / 8); let d = Infinity; for (let i = 0; i < pts.length; i++) { const e = Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]); if (e < d) d = e; } if (d > m) m = d; } }); return m; };
    const guarded = (pts, cl) => {
      let st = set2, r = refine(pts, st, u, cl);
      for (let t = 0; t < 4 && r.segs.length && devOf(r.segs, pts) > limit; t++) { st = Object.assign({}, st, { smooth: st.smooth * 0.55, simplify: st.simplify * 0.6 }); r = refine(pts, st, u, cl); }
      return r;
    };
    const sampleRun = (k0, k1) => {   // anchors k0 → k1 (k1 may wrap past nSeg for closed paths)
      const pts = [[...anc(k0 % nSeg === 0 && k0 ? nSeg : k0 % (nSeg + 1)), 0.5]];
      for (let k = k0 + 1; k <= k1; k++) {
        const kk = ((k - 1) % nSeg) + 1, b = segOf(kk);
        const L = len(sub(b[1], b[0])) + len(sub(b[2], b[1])) + len(sub(b[3], b[2])), n = Math.max(2, Math.ceil(L / u));
        for (let q = 1; q <= n; q++) { const p = bez(b, q / n); pts.push([p[0], p[1], 0.5]); }
      }
      return pts;
    };
    const runs = [];
    if (!locks.length) {
      const pts = sampleRun(0, nSeg); if (closed && dup) pts.pop();
      const r = guarded(pts, closed && dup);
      if (!r.segs.length) return a; runs.push(r.segs);
    } else {
      const cuts = closed && dup ? [...locks, locks[0] + nSeg] : [0, ...locks.filter(k => k > 0), nSeg];
      for (let c = 0; c < cuts.length - 1; c++) { const r = guarded(sampleRun(cuts[c], cuts[c + 1]), false); runs.push(r.segs.length ? r.segs : [segOf(((cuts[c + 1] - 1) % nSeg) + 1)]); }
    }
    const segs = runs.flat(); if (!segs.length) return a;
    const out = [segs[0][0][0], segs[0][0][1]];
    segs.forEach(b => out.push(b[1][0], b[1][1], b[2][0], b[2][1], b[3][0], b[3][1]));
    return out;
  }

  return { PRESETS, KEYS, params, presetOf, Stabilizer, resample, corners, smoothPiece, refine, fitCubic, build, smoothSub, segsD };
})();
