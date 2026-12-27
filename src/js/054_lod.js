/* ===== Low-detail stand-in for zooming and panning =====
   Redrawing a full SVG (gradients, grid, shadows, handles) at every zoom step is what makes iPads stutter.
   While idle the artboard is painted once into a bitmap; during a gesture the SVG is hidden and only that bitmap is
   moved by the GPU. The sharp SVG comes back when the gesture ends. The bitmap leaves out the fine grid and the handles. */
const LOD = (() => {
  const coarse = matchMedia('(pointer:coarse)').matches, MAX = coarse ? 1280 : 1600;
  let cv = null, box = null, res = 1, fresh = false, on = false, timer = 0, job = 0, hideT = 0;
  function init(after) {
    cv = document.createElement('canvas'); cv.id = 'lod'; cv.setAttribute('aria-hidden', 'true'); after.after(cv);
    DOC.on(w => { if (w !== 'sel') stale(); }); I18N.on(() => { }); schedule(600);
  }
  function stale() { fresh = false; job++; schedule(380); }
  function schedule(ms) { clearTimeout(timer); timer = setTimeout(build, ms); }
  function area() {
    const vis = DOC.items.filter(i => !i.hide), a = vis.length ? DOC.aabb(vis) : { x0: 0, y0: 0, x1: DOC.W, y1: DOC.H }, P = 6, L = 640;
    const x0 = Math.max(-L, Math.min(0, a.x0) - P), y0 = Math.max(-L, Math.min(0, a.y0) - P), x1 = Math.min(DOC.W + L, Math.max(DOC.W, a.x1) + P), y1 = Math.min(DOC.H + L, Math.max(DOC.H, a.y1) + P);
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  async function build() {
    if (!cv) return; if (on || ED.interacting() || document.hidden) return schedule(300);
    const my = ++job, b = area(), s = Math.min(MAX / Math.max(b.w, b.h), 3), W = Math.round(b.w * s), H = Math.round(b.h * s);
    const mixed = DOC.items.some(PAINT.has), svg = mixed ? '' : `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${b.x} ${b.y} ${b.w} ${b.h}" width="${W}" height="${H}">${DOC.items.map(i => R.full(i, 'lod')).join('')}</svg>`;
    let url = null, img = null;
    try {
      if (mixed) { img = document.createElement('canvas'); img.width = W; img.height = H; await PAINT.paintTo(img.getContext('2d'), DOC.items, [s, 0, 0, s, -b.x * s, -b.y * s], W, H); }
      else { url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })); img = new Image(); await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = url; }); }
      if (my !== job || on) return;
      cv.width = W; cv.height = H; const c = cv.getContext('2d');
      c.setTransform(s, 0, 0, s, -b.x * s, -b.y * s);
      const o = ED.opts; c.fillStyle = o.bg === 'dark' ? '#2b2838' : '#fff'; c.fillRect(0, 0, DOC.W, DOC.H);
      if (o.bg !== 'white' && o.bg !== 'dark') { c.fillStyle = '#eef0f5'; for (let y = 0; y < DOC.H; y += 8) for (let x = (y / 8 % 2) * 8; x < DOC.W; x += 16) c.fillRect(x, y, 8, 8); }
      c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(img, 0, 0, W, H); c.setTransform(s, 0, 0, s, -b.x * s, -b.y * s);
      const line = getComputedStyle(document.documentElement).getPropertyValue('--sel').trim() || '#2456e6';
      if (o.grid) { c.globalAlpha = .2; c.strokeStyle = line; c.lineWidth = 1; c.beginPath(); for (let k = o.gridSize * 4; k < DOC.W; k += o.gridSize * 4) { c.moveTo(k, 0); c.lineTo(k, DOC.H); c.moveTo(0, k); c.lineTo(DOC.W, k); } c.stroke(); }
      c.globalAlpha = .45; c.strokeStyle = line; c.lineWidth = 1.2; c.strokeRect(0, 0, DOC.W, DOC.H); c.globalAlpha = 1;
      box = b; res = s; fresh = true;
    } catch (e) { fresh = false; } finally { if (url) URL.revokeObjectURL(url); else if (img && img.getContext) img.width = img.height = 0; }
  }
  // sharp enough for this zoom? (a plain pan at a very high zoom keeps the real SVG, which only slides)
  const usable = (z, zooming) => fresh && (zooming || z * Math.min(devicePixelRatio || 1, 2) / res < 2.2);
  function move(vp) { cv.style.transform = `translate3d(${vp.tx + box.x * vp.z}px,${vp.ty + box.y * vp.z}px,0) scale(${vp.z / res})`; }
  function show(vp) { cancelAnimationFrame(hideT); on = true; move(vp); cv.classList.add('on'); }
  // keep covering for two frames, so the SVG is painted before the bitmap goes away
  function hide() { if (!on) return; on = false; hideT = requestAnimationFrame(() => { hideT = requestAnimationFrame(() => { cv.classList.remove('on'); if (!fresh) schedule(200); }); }); }
  return { init, stale, usable, show, move, hide, build, get on() { return on; }, get fresh() { return fresh; }, get res() { return res; } };
})();
