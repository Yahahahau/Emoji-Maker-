/* ===== Transform Engine (no UI): affine matrices, skew, pivot, mesh warp, perspective =====
   Deformations are applied to real SVG geometry (paths are converted to cubic Béziers,
   subdivided, and every point is mapped), so the output stays vector in preview and export. */
const TF = (() => {
  const NS = 'http://www.w3.org/2000/svg';
  const D2R = Math.PI / 180;
  /* ---------- 2D affine [a b c d e f] ---------- */
  const mul = (A, B) => [A[0] * B[0] + A[2] * B[1], A[1] * B[0] + A[3] * B[1], A[0] * B[2] + A[2] * B[3], A[1] * B[2] + A[3] * B[3], A[0] * B[4] + A[2] * B[5] + A[4], A[1] * B[4] + A[3] * B[5] + A[5]];
  const ap = (M, x, y) => [M[0] * x + M[2] * y + M[4], M[1] * x + M[3] * y + M[5]];
  function inv(M) { const det = M[0] * M[3] - M[1] * M[2] || 1e-12; return [M[3] / det, -M[1] / det, -M[2] / det, M[0] / det, (M[2] * M[5] - M[3] * M[4]) / det, (M[1] * M[4] - M[0] * M[5]) / det]; }
  const T = (x, y) => [1, 0, 0, 1, x, y];
  const Rm = d => { const r = d * D2R, c = Math.cos(r), s = Math.sin(r); return [c, s, -s, c, 0, 0]; };
  const SkX = d => [1, 0, Math.tan(d * D2R), 1, 0, 0];
  const SkY = d => [1, Math.tan(d * D2R), 0, 1, 0, 0];
  const S = (x, y) => [x, 0, 0, y, 0, 0];
  // box frame (no translation, no flip)
  const linear = it => mul(mul(Rm(it.rot || 0), SkX(it.skx || 0)), SkY(it.sky || 0));
  const matrix = it => mul(mul(T(it.x, it.y), linear(it)), S(it.fx || 1, it.fy || 1));
  const boxMatrix = it => mul(T(it.x, it.y), linear(it));
  const f = v => Math.round(v * 100) / 100;
  function svgTransform(it) {
    let t = `translate(${f(it.x)} ${f(it.y)})`;
    if (it.rot) t += ` rotate(${f(it.rot)})`;
    if (it.skx) t += ` skewX(${f(it.skx)})`;
    if (it.sky) t += ` skewY(${f(it.sky)})`;
    if ((it.fx || 1) !== 1 || (it.fy || 1) !== 1) t += ` scale(${it.fx || 1} ${it.fy || 1})`;
    return t;
  }
  function corners(it) {
    const M = boxMatrix(it), hw = it.w / 2, hh = it.h / 2;
    return [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([x, y]) => ap(M, x, y));
  }
  // points describing where the item is visible (box + perspective quad)
  function visualPoints(it) {
    const pts = corners(it);
    if (it.persp) { const M = matrix(it); quad(it).forEach(([u, v]) => pts.push(ap(M, (u - .5) * it.w, (v - .5) * it.h))); }
    return pts;
  }
  const pivotLocal = it => [(it.px || 0) * it.w, (it.py || 0) * it.h];
  function pivotWorld(it) { const [lx, ly] = pivotLocal(it); return ap(boxMatrix(it), lx, ly); }
  // set center so that a given box-local point lands on a world point
  function placeLocalAt(it, lx, ly, wx, wy) { const L = linear(it); const [ox, oy] = ap(L, lx, ly); it.x = wx - ox; it.y = wy - oy; }
  function rotateAroundPivot(it, newRot) {
    const [wx, wy] = pivotWorld(it); it.rot = newRot; const [lx, ly] = pivotLocal(it); placeLocalAt(it, lx, ly, wx, wy);
  }
  function scaleAroundPivot(it, k) {
    const [wx, wy] = pivotWorld(it); it.w *= k; it.h *= k; const [lx, ly] = pivotLocal(it); placeLocalAt(it, lx, ly, wx, wy);
  }
  function skewAroundPivot(it, skx, sky) {
    const [wx, wy] = pivotWorld(it); it.skx = skx; it.sky = sky; const [lx, ly] = pivotLocal(it); placeLocalAt(it, lx, ly, wx, wy);
  }

  /* ---------- perspective (unit square -> quad) ---------- */
  const UNIT = [[0, 0], [1, 0], [1, 1], [0, 1]];
  function quad(it) { const p = it.persp || [0, 0, 0, 0, 0, 0, 0, 0]; return UNIT.map(([u, v], i) => [u + p[i * 2], v + p[i * 2 + 1]]); }
  // Heckbert square-to-quad projective map
  function sq2q(q) {
    const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
    const dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2;
    const sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3;
    let g = 0, h = 0;
    if (Math.abs(sx) > 1e-12 || Math.abs(sy) > 1e-12) {
      const den = dx1 * dy2 - dx2 * dy1 || 1e-12;
      g = (sx * dy2 - dx2 * sy) / den; h = (dx1 * sy - sx * dy1) / den;
    }
    return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h, 1];
  }
  const hApply = (H, u, v) => { const w = H[6] * u + H[7] * v + H[8] || 1e-12; return [(H[0] * u + H[1] * v + H[2]) / w, (H[3] * u + H[4] * v + H[5]) / w]; };
  function hInv(H) {
    const [a, b, c, d, e, f2, g, h, i] = H;
    const A = e * i - f2 * h, B = -(d * i - f2 * g), C = d * h - e * g;
    const det = a * A + b * B + c * C || 1e-12;
    return [A / det, -(b * i - c * h) / det, (b * f2 - c * e) / det, B / det, (a * i - c * g) / det, -(a * f2 - c * d) / det, C / det, -(a * h - b * g) / det, (a * e - b * d) / det];
  }
  function quadValid(q) { // convex and same winding
    let sign = 0;
    for (let i = 0; i < 4; i++) {
      const [ax, ay] = q[i], [bx, by] = q[(i + 1) % 4], [cx, cy] = q[(i + 2) % 4];
      const cr = (bx - ax) * (cy - by) - (by - ay) * (cx - bx);
      if (Math.abs(cr) < 1e-6) return false;
      if (!sign) sign = Math.sign(cr); else if (Math.sign(cr) !== sign) return false;
    }
    return true;
  }

  /* ---------- mesh warp (Catmull-Rom tensor displacement field) ---------- */
  function newWarp(c = 3, r = 3) { return { c, r, d: new Array((c + 1) * (r + 1) * 2).fill(0) }; }
  const cr = (p0, p1, p2, p3, t) => 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
  function warpOffset(W, u, v) {
    const { c, r, d } = W;
    const gx = Math.min(Math.max(u, 0), 1) * c, gy = Math.min(Math.max(v, 0), 1) * r;
    const i = Math.min(Math.floor(gx), c - 1), j = Math.min(Math.floor(gy), r - 1);
    const tx = gx - i, ty = gy - j;
    const node = (ii, jj, k) => { ii = Math.max(0, Math.min(c, ii)); jj = Math.max(0, Math.min(r, jj)); return d[(jj * (c + 1) + ii) * 2 + k]; };
    const out = [0, 0];
    for (let k = 0; k < 2; k++) {
      const rows = [];
      for (let m = -1; m <= 2; m++) rows.push(cr(node(i - 1, j + m, k), node(i, j + m, k), node(i + 1, j + m, k), node(i + 2, j + m, k), tx));
      out[k] = cr(rows[0], rows[1], rows[2], rows[3], ty);
    }
    // outside the box: keep the edge displacement (continuous)
    return out;
  }
  function resampleWarp(W, c, r) {
    const N = newWarp(c, r);
    for (let j = 0; j <= r; j++) for (let i = 0; i <= c; i++) {
      const [dx, dy] = W ? warpOffset(W, i / c, j / r) : [0, 0];
      N.d[(j * (c + 1) + i) * 2] = dx; N.d[(j * (c + 1) + i) * 2 + 1] = dy;
    }
    return N;
  }
  const warpIsZero = W => !W || W.d.every(v => Math.abs(v) < 1e-6);
  const perspIsZero = P => !P || P.every(v => Math.abs(v) < 1e-6);
  const isDeformed = it => !warpIsZero(it.warp) || !perspIsZero(it.persp);
  // presets: functions of (u, v, amount) -> [du, dv]
  const WARP_PRESETS = {
    arc: { fn: (u, v, a) => [0, -a * 0.35 * (1 - Math.pow(2 * u - 1, 2))] },
    bulge: { fn: (u, v, a) => { const x = u - .5, y = v - .5, k = a * 0.5 * Math.max(0, 1 - 4 * (x * x + y * y)); return [x * k, y * k]; } },
    pinch: { fn: (u, v, a) => { const x = u - .5, y = v - .5, k = -a * 0.45 * Math.max(0, 1 - 4 * (x * x + y * y)); return [x * k, y * k]; } },
    wave: { fn: (u, v, a) => [0, a * 0.12 * Math.sin(u * Math.PI * 2)] },
    flag: { fn: (u, v, a) => [0, a * 0.1 * Math.sin(u * Math.PI * 2) * u] },
    squeezeH: { fn: (u, v, a) => [(u - .5) * a * 0.6 * (v - .5) * 2, 0] },
    squeezeV: { fn: (u, v, a) => [0, (v - .5) * a * 0.6 * (u - .5) * 2] },
    twist: { fn: (u, v, a) => { const x = u - .5, y = v - .5, r = Math.hypot(x, y), t = a * 1.2 * Math.max(0, .7 - r); const c = Math.cos(t), s = Math.sin(t); return [x * c - y * s - x, x * s + y * c - y]; } },
  };
  function warpFromPreset(key, amount, c = 4, r = 4) {
    const W = newWarp(c, r), fn = WARP_PRESETS[key].fn;
    for (let j = 0; j <= r; j++) for (let i = 0; i <= c; i++) { const [dx, dy] = fn(i / c, j / r, amount); W.d[(j * (c + 1) + i) * 2] = dx; W.d[(j * (c + 1) + i) * 2 + 1] = dy; }
    return W;
  }
  const PERSP_PRESETS = {
    left: { p: a => [0, a * .18, 0, 0, 0, 0, 0, -a * .18] },
    right: { p: a => [0, 0, 0, a * .18, 0, -a * .18, 0, 0] },
    back: { p: a => [a * .2, 0, -a * .2, 0, 0, 0, 0, 0] },
    front: { p: a => [0, 0, 0, 0, a * .2, 0, -a * .2, 0] },
    floor: { p: a => [a * .3, a * .25, -a * .3, a * .25, 0, 0, 0, 0] },
  };
  // horizontal / vertical perspective sliders (-1..1)
  function perspFromHV(h, v) {
    const p = [0, 0, 0, 0, 0, 0, 0, 0];
    // h>0: right side further away (shorter); h<0: left side
    if (h > 0) { p[3] += h * .2; p[5] -= h * .2; } else { p[1] += -h * .2; p[7] -= -h * .2; }
    if (v > 0) { p[0] += v * .2; p[2] -= v * .2; } else { p[6] += -v * .2; p[4] -= -v * .2; }
    return p;
  }

  /* ---------- geometry preparation ---------- */
  const GEOM = new Set(['path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon']);
  const cache = new Map();
  function shapeToD(el) {
    const n = el.tagName.toLowerCase(), g = a => parseFloat(el.getAttribute(a)) || 0;
    if (n === 'path') return el.getAttribute('d') || '';
    if (n === 'circle' || n === 'ellipse') {
      const cx = g('cx'), cy = g('cy'), rx = n === 'circle' ? g('r') : g('rx'), ry = n === 'circle' ? g('r') : g('ry');
      if (!rx || !ry) return '';
      return `M${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}Z`;
    }
    if (n === 'rect') {
      const x = g('x'), y = g('y'), w = g('width'), h = g('height');
      let rx = el.hasAttribute('rx') ? g('rx') : g('ry'), ry = el.hasAttribute('ry') ? g('ry') : rx;
      rx = Math.min(rx, w / 2); ry = Math.min(ry, h / 2);
      if (!w || !h) return '';
      if (!rx || !ry) return `M${x} ${y}H${x + w}V${y + h}H${x}Z`;
      return `M${x + rx} ${y}H${x + w - rx}A${rx} ${ry} 0 0 1 ${x + w} ${y + ry}V${y + h - ry}A${rx} ${ry} 0 0 1 ${x + w - rx} ${y + h}H${x + rx}A${rx} ${ry} 0 0 1 ${x} ${y + h - ry}V${y + ry}A${rx} ${ry} 0 0 1 ${x + rx} ${y}Z`;
    }
    if (n === 'line') return `M${g('x1')} ${g('y1')}L${g('x2')} ${g('y2')}`;
    const pts = (el.getAttribute('points') || '').trim().split(/[\s,]+/).map(Number);
    if (pts.length < 4) return '';
    let d = `M${pts[0]} ${pts[1]}`; for (let i = 2; i + 1 < pts.length; i += 2) d += `L${pts[i]} ${pts[i + 1]}`;
    return n === 'polygon' ? d + 'Z' : d;
  }
  function ctmOf(el, root) {
    let M = [1, 0, 0, 1, 0, 0];
    for (let n = el; n && n !== root; n = n.parentNode) {
      if (n.tagName && n.tagName.toLowerCase() === 'svg' && n !== el) {
        // nested <svg x y width height viewBox preserveAspectRatio="none"> viewport mapping
        const g = a => parseFloat(n.getAttribute(a)) || 0, vb = (n.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number);
        let V = T(g('x'), g('y'));
        if (vb.length === 4 && vb[2] && vb[3]) V = mul(V, mul(S(g('width') / vb[2], g('height') / vb[3]), T(-vb[0], -vb[1])));
        M = mul(V, M);
      }
      if (n.transform && n.transform.baseVal && n.transform.baseVal.numberOfItems) {
        const m = n.transform.baseVal.consolidate().matrix; M = mul([m.a, m.b, m.c, m.d, m.e, m.f], M);
      }
    }
    return M;
  }
  // split one cubic into n pieces (de Casteljau)
  function splitCubic(p, n, out) {
    let cur = p;
    for (let k = n; k > 1; k--) {
      const t = 1 / k, [x0, y0, x1, y1, x2, y2, x3, y3] = cur, L = (a, b) => a + (b - a) * t;
      const ax = L(x0, x1), ay = L(y0, y1), bx = L(x1, x2), by = L(y1, y2), cx = L(x2, x3), cy = L(y2, y3);
      const dx = L(ax, bx), dy = L(ay, by), ex = L(bx, cx), ey = L(by, cy), fx = L(dx, ex), fy = L(dy, ey);
      out.push(ax, ay, dx, dy, fx, fy);
      cur = [fx, fy, ex, ey, cx, cy, x3, y3];
    }
    out.push(cur[2], cur[3], cur[4], cur[5], cur[6], cur[7]);
  }
  function prepare(vbStr, markup, opt = {}) {
    const split = opt.split !== false;
    const key = (split ? 's' : 'n') + vbStr + '|' + markup.length + '|' + markup.slice(0, 200) + markup.slice(-200);
    if (cache.has(key)) return cache.get(key);
    const vb = vbStr.split(/[\s,]+/).map(Number), size = Math.max(vb[2], vb[3]);
    const m = document.createElementNS(NS, 'svg');
    m.setAttribute('viewBox', vbStr); m.setAttribute('width', vb[2]); m.setAttribute('height', vb[3]);
    m.setAttribute('style', 'position:absolute;left:-99999px;top:0;visibility:hidden;pointer-events:none');
    m.innerHTML = markup; document.body.appendChild(m);
    const shapes = []; const warnings = new Set();
    const els = [...m.querySelectorAll('*')];
    for (const el of els) {
      const n = el.tagName.toLowerCase();
      if (n === 'text' || n === 'image' || n === 'foreignobject') warnings.add('text/image');
      if (n === 'use') warnings.add('use');
      if (!GEOM.has(n)) continue;
      if (el.closest('clipPath[clipPathUnits="objectBoundingBox"],mask[maskContentUnits="objectBoundingBox"]')) continue;
      const d = shapeToD(el); if (!d) continue;
      const M = ctmOf(el, m);
      let sp;
      try { sp = SvgPath(d).matrix(M).abs().unarc().unshort(); } catch (e) { continue; }
      const subs = []; let cur = null, sx = 0, sy = 0, px = 0, py = 0;
      sp.iterate((s) => {
        const c = s[0];
        if (c === 'M') { cur = { a: [s[1], s[2]], z: false }; subs.push(cur); px = sx = s[1]; py = sy = s[2]; return; }
        if (!cur) { cur = { a: [px, py], z: false }; subs.push(cur); }
        let seg;
        if (c === 'L') seg = [px, py, px + (s[1] - px) / 3, py + (s[2] - py) / 3, px + 2 * (s[1] - px) / 3, py + 2 * (s[2] - py) / 3, s[1], s[2]];
        else if (c === 'H') seg = [px, py, px + (s[1] - px) / 3, py, px + 2 * (s[1] - px) / 3, py, s[1], py];
        else if (c === 'V') seg = [px, py, px, py + (s[1] - py) / 3, px, py + 2 * (s[1] - py) / 3, px, s[1]];
        else if (c === 'C') seg = [px, py, s[1], s[2], s[3], s[4], s[5], s[6]];
        else if (c === 'Q') seg = [px, py, px + 2 / 3 * (s[1] - px), py + 2 / 3 * (s[2] - py), s[3] + 2 / 3 * (s[1] - s[3]), s[4] + 2 / 3 * (s[2] - s[4]), s[3], s[4]];
        else if (c === 'Z') { if (Math.hypot(px - sx, py - sy) > 1e-6) seg = [px, py, px + (sx - px) / 3, py + (sy - py) / 3, px + 2 * (sx - px) / 3, py + 2 * (sy - py) / 3, sx, sy]; cur.z = true; }
        if (seg) {
          const len = Math.hypot(seg[2] - seg[0], seg[3] - seg[1]) + Math.hypot(seg[4] - seg[2], seg[5] - seg[3]) + Math.hypot(seg[6] - seg[4], seg[7] - seg[5]);
          const nSplit = split ? Math.max(1, Math.min(8, Math.ceil(len / (size * 0.07)))) : 1;
          splitCubic(seg, nSplit, cur.a);
          px = seg[6]; py = seg[7];
        }
        if (c === 'Z') { px = sx; py = sy; cur = null; }
      });
      const det = Math.abs(M[0] * M[3] - M[1] * M[2]);
      const p = document.createElementNS(NS, 'path');
      for (const a of el.attributes) if (!['d', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'width', 'height', 'x1', 'y1', 'x2', 'y2', 'points', 'transform'].includes(a.name)) p.setAttribute(a.name, a.value);
      const cs = getComputedStyle(el);
      if (cs.stroke && cs.stroke !== 'none' && det && Math.abs(det - 1) > 1e-6) p.setAttribute('stroke-width', f((parseFloat(cs.strokeWidth) || 1) * Math.sqrt(det) * 1000) / 1000);
      p.setAttribute('data-dk', shapes.length);
      el.replaceWith(p);
      shapes.push(subs);
    }
    m.querySelectorAll('[transform]').forEach(e => { if (e.tagName.toLowerCase() !== 'use') e.removeAttribute('transform'); });
    // flatten nested <svg> viewports (their mapping is now baked into the paths)
    [...m.querySelectorAll('svg')].reverse().forEach(sv => { const g = document.createElementNS(NS, 'g'); for (const a of sv.attributes) if (!['x', 'y', 'width', 'height', 'viewBox', 'preserveAspectRatio', 'overflow'].includes(a.name)) g.setAttribute(a.name, a.value); while (sv.firstChild) g.appendChild(sv.firstChild); sv.replaceWith(g); });
    const tpl = m.innerHTML.replace(/\sxmlns(:\w+)?="[^"]*"/g, '');
    m.remove();
    const out = { vb, tpl, shapes, warnings: [...warnings] };
    if (cache.size > 300) cache.clear();
    cache.set(key, out);
    return out;
  }
  // build the deformed markup for an item
  const n2 = v => (Math.round(v * 100) / 100).toString();
  function deform(prep, it) {
    const [vx, vy, vw, vh] = prep.vb;
    const W = warpIsZero(it.warp) ? null : it.warp;
    const H = perspIsZero(it.persp) ? null : sq2q(quad(it));
    const map = (x, y) => {
      let u = (x - vx) / vw, v = (y - vy) / vh;
      if (W) { const [du, dv] = warpOffset(W, u, v); u += du; v += dv; }
      if (H) [u, v] = hApply(H, u, v);
      return [vx + u * vw, vy + v * vh];
    };
    const ds = prep.shapes.map(subs => {
      let d = '';
      for (const s of subs) {
        const a = s.a; if (a.length < 2) continue;
        let [x, y] = map(a[0], a[1]); d += 'M' + n2(x) + ' ' + n2(y);
        for (let i = 2; i + 5 < a.length + 0; i += 6) {
          const p1 = map(a[i], a[i + 1]), p2 = map(a[i + 2], a[i + 3]), p3 = map(a[i + 4], a[i + 5]);
          d += 'C' + n2(p1[0]) + ' ' + n2(p1[1]) + ' ' + n2(p2[0]) + ' ' + n2(p2[1]) + ' ' + n2(p3[0]) + ' ' + n2(p3[1]);
        }
        if (s.z) d += 'Z';
      }
      return d || 'M0 0';
    });
    return prep.tpl.replace(/data-dk="(\d+)"/g, (m, i) => `d="${ds[+i]}"`);
  }
  // map a normalized (u,v) rest point through warp+persp (for overlays)
  function mapUV(it, u, v) {
    if (!warpIsZero(it.warp)) { const [du, dv] = warpOffset(it.warp, u, v); u += du; v += dv; }
    if (!perspIsZero(it.persp)) [u, v] = hApply(sq2q(quad(it)), u, v);
    return [u, v];
  }
  // world -> normalized box coords (pre-flip local), inverse of the item matrix
  function worldToUV(it, wx, wy) { const [lx, ly] = ap(inv(matrix(it)), wx, wy); return [lx / it.w + .5, ly / it.h + .5]; }
  function uvToWorld(it, u, v) { return ap(matrix(it), (u - .5) * it.w, (v - .5) * it.h); }
  /* ---------- unit matrices & decomposition (exact re-parenting) ---------- */
  // maps the unit box [-.5,.5]^2 of the item into its parent space
  const unitMatrix = it => mul(boxMatrix(it), S((it.fx || 1) * it.w, (it.fy || 1) * it.h));
  // write a unit matrix back into item params (rot, skewX, size, flip); skewY folds into the others
  function setFromUnit(it, M) {
    const [a, b, c, d, e, f2] = M;
    let sx = Math.hypot(a, b);
    const rot = Math.atan2(b, a) * 180 / Math.PI;
    const r = -rot * D2R, cs = Math.cos(r), sn = Math.sin(r);
    const c2 = cs * c - sn * d, d2 = sn * c + cs * d; // second column rotated back
    let sy = d2, skx = Math.atan2(c2, Math.abs(d2) < 1e-12 ? 1e-12 : d2 * Math.sign(d2)) * 180 / Math.PI;
    if (sy < 0) { skx = Math.atan(c2 / sy) * 180 / Math.PI; }
    else skx = Math.atan(c2 / (sy || 1e-12)) * 180 / Math.PI;
    // keep the item's pivot where it was (pivot is box-relative so nothing to do)
    it.x = e; it.y = f2; it.rot = Math.abs(rot) < 1e-9 ? 0 : rot; it.skx = Math.abs(skx) < 1e-9 ? 0 : skx; it.sky = 0;
    it.w = Math.max(1e-3, sx); it.h = Math.max(1e-3, Math.abs(sy)); it.fx = 1; it.fy = sy < 0 ? -1 : 1;
  }
  // geometry stored on editable shapes: {tpl, shapes:[[{a:[x0,y0,c1x,c1y,c2x,c2y,x,y,...], z}]]}
  function geoD(subs) {
    let d = '';
    for (const s of subs) {
      const a = s.a; if (a.length < 2) continue;
      d += 'M' + n2(a[0]) + ' ' + n2(a[1]);
      for (let i = 2; i + 5 < a.length; i += 6) d += 'C' + n2(a[i]) + ' ' + n2(a[i + 1]) + ' ' + n2(a[i + 2]) + ' ' + n2(a[i + 3]) + ' ' + n2(a[i + 4]) + ' ' + n2(a[i + 5]);
      if (s.z) d += 'Z';
    }
    return d || 'M0 0';
  }
  const geoMarkup = g => g.tpl.replace(/data-dk="(\d+)"/g, (m, i) => `d="${geoD(g.shapes[+i] || [])}"`);
  function geoFrom(vbStr, markup) {
    const p = prepare(vbStr, markup, { split: false });
    return { tpl: p.tpl, shapes: JSON.parse(JSON.stringify(p.shapes)) };
  }
  return {
    unitMatrix, setFromUnit, geoD, geoMarkup, geoFrom, S, T,
    mul, ap, inv, linear, matrix, boxMatrix, svgTransform, corners, visualPoints, pivotWorld, pivotLocal, placeLocalAt,
    rotateAroundPivot, scaleAroundPivot, skewAroundPivot,
    quad, sq2q, hApply, hInv, quadValid, newWarp, warpOffset, resampleWarp, warpIsZero, perspIsZero, isDeformed,
    WARP_PRESETS, warpFromPreset, PERSP_PRESETS, perspFromHV, prepare, deform, mapUV, worldToUV, uvToWorld
  };
})();
