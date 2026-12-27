/* ===== TIPS and GRAINS: what a brush is made of =====
   A tip is a greyscale mask (optionally with its own colours), kept at several sizes so small stamps stay smooth.
   A grain is a seamless 256×256 height map. Both are drawn by code on first use and then cached; nothing is downloaded.
   Round and square tips are not images: the painter computes them exactly for every size. */
const TIPS = (() => {
  const N = 256, cache = new Map(), custom = new Map();
  const rng = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  /* ---- seamless value noise ---- */
  function noise(per, seed) {
    const r = rng(seed), g = new Float32Array(per * per); for (let i = 0; i < g.length; i++) g[i] = r();
    return (x, y) => {
      const xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
      const m = (a, b) => ((a % b) + b) % b, x0 = m(xi, per), x1 = m(xi + 1, per), y0 = m(yi, per) * per, y1 = m(yi + 1, per) * per;
      return (g[y0 + x0] * (1 - fx) + g[y0 + x1] * fx) * (1 - fy) + (g[y1 + x0] * (1 - fx) + g[y1 + x1] * fx) * fy;
    };
  }
  const fbm = (base, oct, seed, gain = .5) => { const L = []; for (let i = 0; i < oct; i++) L.push([noise(base << i, seed + i * 31), base << i, Math.pow(gain, i)]); const T = L.reduce((s, l) => s + l[2], 0); return (u, v) => { let s = 0; for (const [n, p, a] of L) s += n(u * p, v * p) * a; return s / T; }; };
  // stretch to the full 0–255 range so that depth and contrast mean the same for every grain
  function level(f) { const o = new Float32Array(N * N); let a = 1e9, b = -1e9; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const v = o[y * N + x] = f(x / N, y / N); if (v < a) a = v; if (v > b) b = v; } const q = new Uint8Array(N * N), k = 255 / (b - a || 1); for (let i = 0; i < q.length; i++) q[i] = (o[i] - a) * k; return q; }
  // even histogram: every height is equally common, so pressure fills the paper steadily
  function even(q) { const h = new Uint32Array(256); q.forEach(v => h[v]++); const m = new Uint8Array(256); let c = 0; for (let i = 0; i < 256; i++) { c += h[i]; m[i] = c / q.length * 255; } return q.map(v => m[v]); }

  const GRAIN = {
    paper: () => { const a = fbm(16, 4, 11, .62), b = fbm(64, 2, 5, .6); return even(level((u, v) => a(u, v) * .55 + b(u, v) * .45)); },
    grit: () => { const a = noise(128, 3), b = noise(64, 9), c = noise(256, 21); return even(level((u, v) => a(u * 128, v * 128) * .5 + b(u * 64, v * 64) * .25 + c(u * 256, v * 256) * .25)); },
    canvas: () => { const n = fbm(8, 4, 7), S = Math.sin, P = Math.PI * 2, K = 32; return level((u, v) => { const o = (Math.floor(u * K) + Math.floor(v * K)) % 2; const w = o ? Math.abs(S(u * K * P / 2)) * .8 + Math.abs(S(v * K * P / 2)) * .2 : Math.abs(S(v * K * P / 2)) * .8 + Math.abs(S(u * K * P / 2)) * .2; return w * .75 + n(u, v) * .45; }); },
    chalk: () => { const a = fbm(12, 5, 17, .66), b = noise(128, 4); return even(level((u, v) => Math.pow(a(u, v), 1.4) * .8 + b(u * 128, v * 128) * .28)); },
    streak: () => { const a = noise(96, 13), b = noise(32, 14), c = fbm(8, 3, 15); return even(level((u, v) => a(u * 3 % 96, v * 96) * .5 + b(u * 2 % 32, v * 32) * .35 + c(u, v) * .25)); },
    clouds: () => { const a = fbm(3, 5, 23, .55); return even(level((u, v) => a(u, v))); },
    speckle: () => { const r = rng(41), o = new Float32Array(N * N); for (let i = 0; i < 900; i++) { const cx = r() * N, cy = r() * N, R = .6 + r() * r() * 5, H = .5 + r() * .5; for (let y = -7; y <= 7; y++) for (let x = -7; x <= 7; x++) { const d = Math.hypot(x, y); if (d < R + 1) { const k = ((Math.round(cy + y) + N) % N) * N + (Math.round(cx + x) + N) % N; o[k] = Math.max(o[k], H * Math.min(1, R + 1 - d)); } } } return level((u, v) => o[(v * N | 0) * N + (u * N | 0)]); },
    fiber: () => { const r = rng(77), o = new Float32Array(N * N), n = fbm(32, 3, 8); for (let i = 0; i < 260; i++) { let x = r() * N, y = r() * N, a = r() * 6.283; const L = 20 + r() * 60, H = .3 + r() * .5; for (let k = 0; k < L; k++) { x += Math.cos(a); y += Math.sin(a); a += (r() - .5) * .25; const q = ((y | 0) + N * 4) % N * N + ((x | 0) + N * 4) % N; o[q] = Math.max(o[q], H); } } return even(level((u, v) => o[(v * N | 0) * N + (u * N | 0)] * .5 + n(u, v))); }
  };
  const grain = id => { const k = 'g:' + id; if (!cache.has(k)) { const c = custom.get(id); cache.set(k, c && c.grain ? c.grain : (GRAIN[id] || GRAIN.paper)()); } return cache.get(k); };

  /* ---- tips ---- */
  const path = (d, vb = 100) => c => { const s = N / vb; c.setTransform(s, 0, 0, s, 0, 0); c.fill(new Path2D(d)); };
  const DRAW = {
    star: path('M50 4 63 36 97 39 71 61 79 95 50 77 21 95 29 61 3 39 37 36z'),
    heart: path('M50 92C14 66 4 48 6 32 8 14 30 6 44 18c3 2 5 5 6 8 1-3 3-6 6-8 14-12 36-4 38 14 2 16-8 34-44 60z'),
    sparkle: path('M50 2C54 34 66 46 98 50 66 54 54 66 50 98 46 66 34 54 2 50 34 46 46 34 50 2z'),
    leaf: path('M4 50C20 14 62 8 96 50 62 92 20 86 4 50zM10 49.200h70v1.600H10z'),
    drop: path('M50 4c18 26 32 42 32 60a32 32 0 0 1-64 0C18 46 32 30 50 4z'),
    flower: path('M50 50C30 30 36 4 50 4s20 26 0 46C70 30 96 36 96 50s-26 20-46 0c20 20 14 46 0 46S30 70 50 50C30 70 4 64 4 50s26-20 46 0z'),
    ring: c => { c.setTransform(N / 100, 0, 0, N / 100, 0, 0); c.lineWidth = 13; c.beginPath(); c.arc(50, 50, 40, 0, 7); c.stroke(); },
    puff: c => { const r = rng(5); for (let i = 0; i < 46; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 78, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, R = 18 + r() * 34, g = c.createRadialGradient(x, y, 0, x, y, R); g.addColorStop(0, 'rgba(255,255,255,.34)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, N, N); } },
    splat: c => { const r = rng(12); c.beginPath(); for (let i = 0; i < 70; i++) { const a = r() * 6.283, d = Math.pow(r(), .7) * 118, R = (1 - d / 135) * (3 + r() * 26) + 1.2; const x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d; c.moveTo(x + R, y); c.arc(x, y, R, 0, 7); } c.fill(); },
    dots: c => { const r = rng(31); c.beginPath(); for (let i = 0; i < 95; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 120, R = 2 + r() * 6, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d; c.moveTo(x + R, y); c.arc(x, y, R, 0, 7); } c.fill(); }
  };
  // tips whose edge and body are broken up by noise
  const FIELD = {
    charcoal: () => { const n = fbm(8, 5, 51, .62), e = fbm(4, 3, 52); return (u, v) => { const d = Math.hypot(u - .5, v - .5) * 2; const k = .92 - d + (e(u, v) - .5) * .7; return Math.min(1, Math.max(0, k * 5)) * Math.min(1, Math.max(0, (n(u, v) - .3) * 3.2)); }; },
    chalkbar: () => { const n = fbm(16, 4, 61, .6); return (u, v) => { const x = Math.abs(u - .5) * 2, y = Math.abs(v - .5) * 2, k = Math.min(.97 - x, .97 - y) + (n(u, v) - .55) * .3; return Math.min(1, Math.max(0, k * 7)) * Math.min(1, .35 + n(v, u) * 1.1); }; },
    sponge: () => { const n = fbm(10, 4, 71, .6); return (u, v) => { const d = Math.hypot(u - .5, v - .5) * 2; return Math.min(1, Math.max(0, (1 - d) * 4)) * Math.min(1, Math.max(0, (n(u, v) - .46) * 9)); }; }
  };
  const LIST = ['round', 'square', 'charcoal', 'chalkbar', 'sponge', 'bristle', 'puff', 'splat', 'dots', 'ring', 'star', 'heart', 'sparkle', 'flower', 'leaf', 'drop'];
  // half-size copies, down to 8 px
  function mips(a, rgb) {
    const out = [{ n: N, a, rgb }]; let p = out[0];
    while (p.n > 8) { const n = p.n >> 1, b = new Uint8Array(n * n), c = p.rgb ? new Uint8Array(n * n * 3) : null;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * 2) * p.n + x * 2, j = [i, i + 1, i + p.n, i + p.n + 1], w = j.map(q => p.a[q]), s = w[0] + w[1] + w[2] + w[3]; b[y * n + x] = s / 4;
        if (c) for (let k = 0; k < 3; k++) c[(y * n + x) * 3 + k] = s ? (p.rgb[j[0] * 3 + k] * w[0] + p.rgb[j[1] * 3 + k] * w[1] + p.rgb[j[2] * 3 + k] * w[2] + p.rgb[j[3] * 3 + k] * w[3]) / s : 0; }
      p = { n, a: b, rgb: c }; out.push(p); }
    return out;
  }
  function canvasMask(draw) {
    const cv = document.createElement('canvas'); cv.width = cv.height = N; const c = cv.getContext('2d', { willReadFrequently: true }); c.fillStyle = c.strokeStyle = '#fff'; draw(c);
    const d = c.getImageData(0, 0, N, N).data, a = new Uint8Array(N * N); for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3]; cv.width = cv.height = 0; return a;
  }
  function tip(id) {
    if (id === 'round' || id === 'square' || id === 'bristle') return null;
    const k = 't:' + id; if (cache.has(k)) return cache.get(k);
    const c = custom.get(id); let m = null;
    if (c && c.tip) m = mips(c.tip, c.rgb);
    else if (DRAW[id]) m = mips(canvasMask(DRAW[id]));
    else if (FIELD[id]) { const f = FIELD[id](), a = new Uint8Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) a[y * N + x] = f(x / N, y / N) * 255; m = mips(a); }
    cache.set(k, m); return m;
  }
  /* ---- imported pictures (PNG, JPG, SVG): fitted into the 256 square; transparent pictures use their alpha, opaque ones their darkness ---- */
  async function fromPicture(url, as) {
    const im = new Image(); await new Promise((ok, no) => { im.onload = ok; im.onerror = () => no(new Error('image')); im.src = url; });
    const w0 = im.naturalWidth || N, h0 = im.naturalHeight || N; if (w0 * h0 > 4e7) throw new Error('big');
    const cv = document.createElement('canvas'); cv.width = cv.height = N; const c = cv.getContext('2d', { willReadFrequently: true }), k = as === 'grain' ? Math.max(N / w0, N / h0) : Math.min(N / w0, N / h0) * .98, w = w0 * k, h = h0 * k;
    c.imageSmoothingQuality = 'high'; c.drawImage(im, (N - w) / 2, (N - h) / 2, w, h);
    const d = c.getImageData(0, 0, N, N).data, a = new Uint8Array(N * N), g = new Uint8Array(N * N), rgb = new Uint8Array(N * N * 3); let clear = 0, hue = 0;
    for (let i = 0; i < a.length; i++) { const r = d[i * 4], q = d[i * 4 + 1], b = d[i * 4 + 2], al = d[i * 4 + 3]; a[i] = al; g[i] = (.299 * r + .587 * q + .114 * b) * al / 255 + (255 - al); rgb[i * 3] = r; rgb[i * 3 + 1] = q; rgb[i * 3 + 2] = b; if (al < 250) clear++; if (al > 40 && Math.max(r, q, b) - Math.min(r, q, b) > 40) hue++; }
    const inside = clear - Math.max(0, N * N - w * h) > N * N * .02; // the letterbox around a non-square picture does not count
    const png = cv.toDataURL('image/png'); cv.width = cv.height = 0;
    return as === 'grain' ? { grain: even(seam(g)), png, as } : { tip: inside ? a : g.map((v, i) => a[i] ? 255 - v : 0), rgb: hue > 200 ? rgb : null, png, as };
  }
  // the first pixels fade into a mirror of the last ones, so an imported texture tiles
  function seam(g) { const B = 40, o = new Uint8Array(g); for (let y = 0; y < N; y++) for (let x = 0; x < B; x++) { const t = x / B; o[y * N + x] = g[y * N + x] * t + g[y * N + N - 1 - x] * (1 - t); } const q = new Uint8Array(o); for (let y = 0; y < B; y++) for (let x = 0; x < N; x++) { const t = y / B; o[y * N + x] = q[y * N + x] * t + q[(N - 1 - y) * N + x] * (1 - t); } return o; }
  function define(id, asset) { custom.set(id, asset); cache.delete('t:' + id); cache.delete('g:' + id); }
  function forget(id) { custom.delete(id); cache.delete('t:' + id); cache.delete('g:' + id); }
  // small picture of a tip or grain for the pickers
  function thumb(id, as, px = 48) {
    const k = `u:${as}:${id}:${px}`; if (cache.has(k)) return cache.get(k);
    const cv = document.createElement('canvas'); cv.width = cv.height = px; const c = cv.getContext('2d'), im = c.createImageData(px, px), g = as === 'grain' ? grain(id) : null, m = g ? null : tip(id), M = m && m[1];
    for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) {
      const i = (y * px + x) * 4, u = (x + .5) / px, v = (y + .5) / px; let a;
      if (g) a = 255 - g[((y * 2) & 255) * N + ((x * 2) & 255)];
      else if (M) a = M.a[(v * M.n | 0) * M.n + (u * M.n | 0)];
      else if (id === 'bristle') { const r = (Math.sin(Math.floor(x / 4) * 12.9 + Math.floor(y / 4) * 78.2) * 43758.5) % 1; a = Math.hypot(u - .5, v - .5) < .46 && Math.hypot(x % 4 - 1.5, y % 4 - 1.5) < 1.7 ? 120 + Math.abs(r) * 135 : 0; }
      else a = Math.min(1, Math.max(0, ((id === 'square' ? .4 - Math.max(Math.abs(u - .5), Math.abs(v - .5)) : .44 - Math.hypot(u - .5, v - .5)) * px + .5))) * 255;
      im.data[i] = im.data[i + 1] = im.data[i + 2] = 0; im.data[i + 3] = a;
    }
    c.putImageData(im, 0, 0); const u = cv.toDataURL(); cv.width = cv.height = 0; cache.set(k, u); return u;
  }
  const bytes = () => { let n = 0; cache.forEach((v, k) => { if (typeof v === 'string') n += v.length; else if (v instanceof Uint8Array) n += v.length; else if (v) v.forEach(m => n += m.a.length + (m.rgb ? m.rgb.length : 0)); }); return n; };
  return { N, LIST, GRAINS: Object.keys(GRAIN), tip, grain, rng, define, forget, fromPicture, thumb, bytes, has: id => custom.has(id), asset: id => custom.get(id) };
})();
