/* ===== PREVIEW: a brush shown by really using it =====
   The sample stroke runs through the same input processing, painter and vector builder as a stroke on the artboard. */
const PREVIEW = (() => {
  // one wave with a tight turn, drawn light → firm → light, first slowly and then fast
  const wave = (w, h, n = 120) => { const o = [], pad = Math.min(w * .09, 34); let T = 0; for (let i = 0; i <= n; i++) { const t = i / n, x = pad + (w - 2 * pad) * t, y = h / 2 + Math.sin(t * Math.PI * 2.15 + .35) * h * .25 * (1 - t * .15), p = Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.02)), .8); T += 13 - 8 * t; o.push({ x, y, p: Math.max(.05, p), tl: .15 + .25 * t, az: .6, tw: 0, T }); } return o; };
  function setOf(B) { if (B.fl) return PAINT.setOf(B); return { smooth: B.smooth * .55, stab: B.stab * .6, simplify: B.simp * .7, corner: B.corner, precision: 100 - B.simp * .8 }; }
  /* o: { w, h (css px), color, scale (artboard units → css px), samples, pressure } → draws into canvas */
  function draw(cv, B, o) {
    const dpr = Math.min(2, window.devicePixelRatio || 1) * (o.q || 1), w = Math.max(8, Math.round(o.w * dpr)), h = Math.max(8, Math.round(o.h * dpr)); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } const c = cv.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, h);
    const fit = Math.min(1, o.h * (o.fill || .62) / Math.max(1, B.size * (o.scale || 1) * (1 + B.scat / 90))), k = (o.scale || 1) * dpr * fit, src = (o.samples || wave(o.w, o.h)).map(s => Object.assign({}, s, { x: s.x * dpr, y: s.y * dpr }));
    if (B.fl && o.trio) { // the library picture: an even stroke, one that follows pressure, and one with a flat tip
      const n = 3, cw = w / n; [{ fPr: false }, { fPr: true, fMin: 6 }, { fPr: false, fShp: 'flat', fFlat: 80, ang: -40 }].forEach((x, i) => { const S = 9 * dpr * (o.h / 56) * (i === 2 ? 1.5 : 1), b = INK.build(wave(cw / dpr, o.h).map(s => [s.x * dpr, s.y * dpr, s.p, 0, 0]), { set: setOf(B), u: dpr, width: S, color: o.color, pressure: true, brush: Object.assign({}, B, { fTilt: false, rotBy: 'fixed', fShp: 'round', fFlat: 0 }, x) }); c.fillStyle = o.color; c.globalAlpha = B.op / 100; c.setTransform(1, 0, 0, 1, cw * i, 0); c.fill(new Path2D(b.d()), 'evenodd'); }); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; return { mode: 'v' };
    }
    if (B.eng === 'v') { const b = INK.build(src.map((s, i) => [s.x, s.y, s.p, i ? Math.min(1, Math.hypot(s.x - src[i - 1].x, s.y - src[i - 1].y) / dpr / Math.max(1, s.T - src[i - 1].T) / 3.2) : 0, s.tl]), { set: setOf(B), u: dpr, width: B.size * k, color: o.color, pressure: o.pressure !== false, brush: Object.assign({}, B, { size: B.size * k }) }); c.globalAlpha = B.op / 100; c.fillStyle = o.color; c.fill(new Path2D(b.d())); c.globalAlpha = 1; return { mode: 'v' }; }
    const S = RASTER.Surface(w, h), sm = B.eng === 's' || B.erase || B.blend !== 'normal';
    if (sm) { // these brushes need something underneath to work on
      const rgb = STROKE.rgbOf(o.color), add = B.blend !== 'normal' && !B.erase && B.eng !== 's'; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const j = (y * w + x) * 4, u = x / w; if (add) { if (u > .52 && u < .8 && y > h * .16 && y < h * .84) { S.L[j] = 255; S.L[j + 1] = 210; S.L[j + 2] = 92; S.L[j + 3] = 255; } } else if (B.erase) { if (y > h * .1 && y < h * .9) { S.L[j] = rgb[0]; S.L[j + 1] = rgb[1]; S.L[j + 2] = rgb[2]; S.L[j + 3] = 210; } } else { const q = Math.floor(u * 9) % 3, C = [[255, 111, 145], [255, 201, 60], [77, 171, 247]][q]; if (y > h * .12 && y < h * .88) { S.L[j] = C[0]; S.L[j + 1] = C[1]; S.L[j + 2] = C[2]; S.L[j + 3] = 255; } } } S.V.set(S.L); S.mark(0, 0, w, h);
    }
    run(S, B, src, { k, u: dpr, color: o.color, pen: o.pressure !== false, seed: 7 }); c.putImageData(S.img, 0, 0); return S;
  }
  // a whole stroke at once
  function run(S, B, samples, o) {
    const pr = STROKE.Proc(B, o.u, { pressure: o.pen }), pa = STROKE.Painter(S, B, { color: o.color, k: o.k, seed: o.seed, pen: o.pen });
    samples.forEach(s => pr.push(s)); pr.finish(); pa.end(pr.pts); if (B.eng !== 's') S.composite({ op: B.op / 100, mode: B.blend, erase: B.erase, col: pa.base, multi: pa.multi, edge: RASTER.edgeTable(B.wet, B.rim, B.cut) }); return pa;
  }
  /* small pictures for the library, a few per frame so opening it never stalls */
  const cache = new Map(), jobs = []; let on = false;
  const key = (B, w, h, col) => B.id + '|' + w + 'x' + h + '|' + col + '|' + JSON.stringify(BRUSH.S.tweak[B.id] || 0) + (B.built ? '' : B.name + B.size + B.tip + B.grain);
  function thumb(B, w, h, col, cb) { const k = key(B, w, h, col); if (cache.has(k)) return cb(cache.get(k)); jobs.push([k, B, w, h, col, cb]); if (!on) { on = true; requestAnimationFrame(step); } }
  function step() { const t = performance.now(); while (jobs.length && performance.now() - t < 9) { const [k, B, w, h, col, cb] = jobs.shift(); if (!cache.has(k)) { const cv = document.createElement('canvas'); draw(cv, B, { w, h, color: col, scale: 1.15, trio: w > 130 }); cache.set(k, cv.toDataURL()); cv.width = cv.height = 0; if (cache.size > 220) cache.delete(cache.keys().next().value); } cb(cache.get(k)); } if (jobs.length) requestAnimationFrame(step); else on = false; }
  return { draw, run, wave, thumb, setOf, cancel: () => { jobs.length = 0; } };
})();
