/* ===== BRUSH: settings, built-in brushes, the user's own brushes =====
   FIELDS is the single list of numeric settings: [default, min, max, step, unit]. A preset stores only what differs from the
   defaults, so it stays small and old files keep working when settings are added. The same list validates imports.
   File format: { format: 'emoji-maker-brushes', version: 1, brushes: [{id, name, cat, eng, …settings}], assets: {id: {as: 'tip'|'grain', png}} } */
const BRUSH = (() => {
  const P = [0, 0, 100, 1, '%'], A = [0, -100, 100, 1, ''];
  const F = {
    size: [24, 1, 400, .5, 'px'], hard: [90, 0, 100, 1, '%'], sup: [100, 0, 100, 1, '%'], asp: [100, 5, 100, 1, '%'], ang: [0, -180, 180, 1, '°'],
    sp: [8, 1, 300, 1, '%'], spJ: P, count: [1, 1, 60, 1, ''], part: [0, 0, 60, .5, '%'], scat: [0, 0, 300, 1, '%'], rotJ: P, sizeJ: P, opJ: P, rough: P,
    stream: P, stab: P, smooth: [80, 0, 100, 1, '%'], corner: [50, 0, 100, 1, '%'], pSm: [40, 0, 100, 1, '%'], tIn: P, tOut: P, tMin: P, tOp: P,
    gScale: [100, 10, 800, 1, '%'], gDepth: [70, 0, 100, 1, '%'], gCon: [40, 0, 100, 1, '%'], gBri: A, gRot: [0, -180, 180, 1, '°'], gMove: [100, 0, 100, 1, '%'], gOffX: P, gOffY: P, gJit: P, gVar: P,
    op: [100, 1, 100, 1, '%'], flow: [100, 1, 100, 1, '%'], wet: P, rim: A, cut: P, air: P,
    cH: P, cS: P, cL: P, sH: P, sS: P, sL: P, mPull: P, mDil: P, mLoad: P,
    bN: [44, 6, 140, 1, ''], bW: [40, 10, 100, 1, '%'], bSplit: [50, 0, 100, 1, '%'], bVar: [12, 0, 100, 1, '%'], bDry: P,
    sStr: [80, 5, 100, 1, '%'], sMix: P, pMin: [8, 0, 100, 1, '%'], simp: [45, 0, 100, 1, '%'],
    // classic brush: flatness, smoothing after drawing, pressure → width, tilt
    fFlat: [0, 0, 95, 1, '%'], fSm: [50, 0, 100, 1, ''], fMin: [10, 1, 100, 1, '%'], fMax: [100, 10, 300, 1, '%'], fSen: [50, 0, 100, 1, ''], fThr: [0, 0, 90, 1, '%'], fTiltS: [60, 0, 100, 1, '%']
  };
  const TARGETS = ['size', 'op', 'flow', 'sp', 'scat', 'rot', 'grain', 'col'], SOURCES = ['p', 'v', 't', 'w', 'r'];
  TARGETS.forEach(t => SOURCES.forEach(s => F[t + '_' + s] = A));
  const ENUM = { rotBy: ['fixed', 'dir', 'tilt', 'twist', 'random'], gMode: ['paper', 'brush'], gBlend: ['height', 'multiply', 'subtract'], blend: RASTER.MODES, cap: ['round', 'flat'], eng: ['r', 'v', 's'], fShp: ['round', 'oval', 'square', 'flat', 'ellipse'], mode: ['normal', 'fills', 'behind', 'selection', 'inside'] };
  const BOOL = { build: true, catchUp: true, simP: false, tipCol: false, erase: false, fl: false, fPr: true, fTilt: false, zs: true, mrg: false };
  const CATS = ['sketch', 'ink', 'paint', 'texture', 'air', 'fx', 'erase', 'smudge', 'mine'];
  const DEF = Object.assign({ tip: 'round', grain: 'none', curve: [.33, .33, .67, .67], eng: 'r', rotBy: 'fixed', gMode: 'paper', gBlend: 'height', blend: 'normal', cap: 'round', fShp: 'round', mode: 'normal' }, BOOL); Object.keys(F).forEach(k => DEF[k] = F[k][0]);

  /* ---- built-in brushes ---- [id, category, English, Thai, settings] */
  const pencil = { grain: 'paper', size_p: 45, op_p: 60, grain_p: 85, size_t: 70, op_t: -45, sp: 6, stream: 12, smooth: 80 };
  const LIST = [
    ['graphite', 'sketch', 'Graphite Pencil', 'ดินสอกราไฟต์', { ...pencil, size: 7, hard: 62, gScale: 62, gDepth: 92, gCon: 45, flow: 62, op: 92, opJ: 10 }],
    ['hardpencil', 'sketch', 'Hard Pencil', 'ดินสอไส้แข็ง', { ...pencil, size: 3.5, hard: 82, gScale: 45, gDepth: 70, gCon: 30, flow: 42, op: 70, op_p: 75, size_p: 22, size_t: 30 }],
    ['softpencil', 'sketch', 'Soft Pencil', 'ดินสอไส้นุ่ม', { ...pencil, size: 13, hard: 38, gScale: 85, gDepth: 96, gCon: 60, flow: 78, size_p: 55, rough: 18, build: true }],
    ['mechpencil', 'sketch', 'Mechanical Pencil', 'ดินสอกด', { ...pencil, size: 2.6, hard: 92, gScale: 40, gDepth: 48, gCon: 25, flow: 80, op: 88, size_p: 6, size_t: 0, op_t: 0, op_p: 45, stream: 22 }],
    ['roughpencil', 'sketch', 'Rough Sketch', 'ดินสอร่างหยาบ', { ...pencil, size: 9, tip: 'dots', gScale: 90, gDepth: 80, gCon: 70, sp: 14, rotBy: 'random', scat: 9, flow: 58, sizeJ: 22, opJ: 30, op_p: 40, stream: 4 }],
    ['charcoal', 'sketch', 'Charcoal Pencil', 'ดินสอถ่าน', { size: 24, tip: 'charcoal', grain: 'grit', gScale: 130, gDepth: 88, gCon: 62, sp: 7, rotBy: 'random', flow: 40, size_p: 40, op_p: 35, grain_p: 75, size_t: 60 }],
    ['chalk', 'sketch', 'Chalk', 'ชอล์ก', { size: 30, tip: 'chalkbar', grain: 'chalk', gScale: 150, gDepth: 100, gCon: 78, sp: 6, rotBy: 'dir', rotJ: 3, flow: 46, grain_p: 70, size_p: 20, asp: 74, op: 95 }],
    ['sketchtex', 'sketch', 'Textured Sketch', 'แปรงร่างมีลาย', { size: 18, hard: 50, asp: 42, ang: 40, grain: 'fiber', gScale: 120, gDepth: 90, gCon: 66, sp: 5, flow: 50, size_p: 50, grain_p: 80, rough: 30 }],

    ['classicflash', 'ink', 'Classic Flash Brush', 'พู่กัน Flash คลาสสิก', { eng: 'v', fl: true, size: 16, stream: 0, stab: 4, smooth: 90, corner: 55, pSm: 45 }],
    ['monoline', 'ink', 'Monoline', 'เส้นเท่ากัน', { eng: 'v', size: 8, stream: 30, stab: 25, simp: 45 }],
    ['technical', 'ink', 'Technical Pen', 'ปากกาเขียนแบบ', { eng: 'v', size: 4, stream: 18, stab: 10, corner: 90, simp: 25, cap: 'flat' }],
    ['fineliner', 'ink', 'Fineliner', 'ปากกาหัวเข็ม', { eng: 'v', size: 3, stream: 22, stab: 12, size_p: 22, size_v: -14, simp: 35, pMin: 40 }],
    ['inkpen', 'ink', 'Ink Pen', 'ปากกาหมึก', { eng: 'v', size: 11, stream: 34, stab: 18, size_p: 88, tIn: 24, tOut: 34, tMin: 4, pMin: 6, simP: true, simp: 35 }],
    ['calligraphy', 'ink', 'Calligraphy Pen', 'ปากกาตัดลายมือ', { eng: 'v', size: 20, asp: 16, ang: -42, stream: 36, stab: 20, size_p: 18, pMin: 40, corner: 70, cap: 'flat' }],
    ['pressurepen', 'ink', 'Pressure Pen', 'ปากกาไวแรงกด', { eng: 'v', size: 18, stream: 26, stab: 14, size_p: 100, pMin: 2, curve: [.45, .12, .7, .6], tIn: 10, tOut: 14 }],
    ['round', 'ink', 'Round Brush', 'แปรงกลม', { size: 22, hard: 78, sp: 5, size_p: 70, op_p: 0, stream: 14, simP: true, pMin: 14 }],
    ['hardround', 'ink', 'Hard Round', 'แปรงกลมขอบคม', { size: 24, hard: 100, sp: 4, stream: 14 }],
    ['softround', 'ink', 'Soft Round', 'แปรงกลมขอบนุ่ม', { size: 44, hard: 0, sp: 6, flow: 34, op_p: 60 }],
    ['drybrushpen', 'ink', 'Dry Ink Brush', 'พู่กันหมึกแห้ง', { size: 26, hard: 88, sp: 3, size_p: 85, pMin: 6, grain: 'streak', gMode: 'brush', gMove: 96, gScale: 120, gDepth: 96, gCon: 88, grain_p: 62, grain_v: -40, rough: 14, tIn: 12, tOut: 26, stream: 28, simP: true }],

    ['paint', 'paint', 'Standard Paint', 'แปรงทาสี', { size: 38, hard: 58, sp: 4, flow: 62, size_p: 45, op_p: 25, grain: 'canvas', gScale: 150, gDepth: 46, gCon: 34, mPull: 25, smooth: 80 }],
    ['flat', 'paint', 'Flat Brush', 'แปรงแบน', { size: 46, tip: 'square', asp: 26, hard: 88, rotBy: 'dir', ang: 90, sp: 4, flow: 80, grain: 'streak', gMode: 'brush', gMove: 92, gScale: 150, gDepth: 42, gCon: 45, op_p: 30, mPull: 18, corner: 20 }],
    ['roundpaint', 'paint', 'Round Paint', 'พู่กันกลม', { size: 34, tip: 'bristle', bN: 58, bW: 62, bSplit: 34, bVar: 10, sp: 5, size_p: 62, pMin: 18, flow: 74, mPull: 20, tIn: 8, tOut: 18, simP: true }],
    ['textured', 'paint', 'Textured Paint', 'สีเนื้อหยาบ', { size: 52, tip: 'sponge', sp: 9, rotBy: 'random', flow: 58, grain: 'canvas', gScale: 190, gDepth: 62, gCon: 62, op_p: 35, cL: 8, sizeJ: 16 }],
    ['bristle', 'paint', 'Bristle Brush', 'แปรงขนหยาบ', { size: 56, tip: 'bristle', asp: 34, ang: 90, rotBy: 'dir', bN: 64, bW: 30, bSplit: 78, bVar: 30, flow: 82, corner: 20 }],
    ['acrylic', 'paint', 'Acrylic', 'สีอะคริลิก', { size: 48, tip: 'bristle', asp: 46, ang: 90, rotBy: 'dir', bN: 104, bW: 66, bSplit: 40, bVar: 22, flow: 96, grain: 'canvas', gScale: 140, gDepth: 22, gCon: 30, mPull: 42, rim: 0 }],
    ['watercolor', 'paint', 'Watercolour', 'สีน้ำ', { size: 60, hard: 34, sp: 5, build: false, op: 82, wet: 84, rough: 40, grain: 'clouds', gScale: 300, gDepth: 40, gCon: 20, gBlend: 'multiply', op_p: 22, size_p: 40, mPull: 38, mDil: 10, blend: 'multiply' }],
    ['dry', 'paint', 'Dry Brush', 'แปรงแห้ง', { size: 54, tip: 'bristle', asp: 30, ang: 90, rotBy: 'dir', bN: 84, bW: 26, bSplit: 100, bVar: 18, bDry: 62, flow: 90, grain: 'chalk', gScale: 120, gDepth: 96, gCon: 82, grain_p: 40 }],

    ['noise', 'texture', 'Noise Texture', 'ลายนอยส์', { size: 70, hard: 30, sp: 10, flow: 60, grain: 'grit', gScale: 220, gDepth: 100, gCon: 96, gBri: -24 }],
    ['clouds', 'texture', 'Clouds', 'ก้อนเมฆ', { size: 84, tip: 'puff', sp: 16, rotBy: 'random', scat: 22, sizeJ: 40, flow: 26, opJ: 40 }],
    ['spongetex', 'texture', 'Sponge', 'ฟองน้ำ', { size: 70, tip: 'sponge', sp: 32, rotBy: 'random', flow: 74, opJ: 34, sizeJ: 26, scat: 10 }],
    ['linen', 'texture', 'Linen Fill', 'ลายผ้า', { size: 80, hard: 74, sp: 6, flow: 60, grain: 'canvas', gScale: 150, gDepth: 96, gCon: 60, build: false, gBlend: 'multiply' }],
    ['stucco', 'texture', 'Speckle', 'จุดกระ', { size: 76, hard: 40, sp: 12, flow: 100, grain: 'speckle', gScale: 170, gDepth: 100, gCon: 88, gBri: 14, gVar: 40 }],

    ['softair', 'air', 'Soft Airbrush', 'แอร์บรัชนุ่ม', { size: 110, hard: 0, sp: 6, flow: 8, op_p: 0, flow_p: 85, air: 40 }],
    ['hardair', 'air', 'Hard Airbrush', 'แอร์บรัชคม', { size: 60, hard: 62, sp: 5, flow: 16, flow_p: 80, air: 40 }],
    ['spray', 'air', 'Spray Paint', 'สเปรย์', { size: 84, part: 3.5, count: 34, sp: 9, hard: 40, flow: 62, sizeJ: 70, opJ: 40, air: 55, flow_p: 60 }],
    ['particles', 'air', 'Particle Spray', 'สเปรย์อนุภาค', { size: 130, part: 6, count: 7, sp: 14, hard: 92, flow: 92, sizeJ: 88, opJ: 50, cH: 6, cL: 26, air: 30 }],

    ['scatter', 'fx', 'Scatter', 'โปรยกระจาย', { size: 20, hard: 96, sp: 70, scat: 210, count: 2, sizeJ: 70, opJ: 30, cH: 8, cL: 22 }],
    ['stamp', 'fx', 'Texture Stamp', 'ปั๊มลาย', { size: 90, tip: 'splat', sp: 120, rotBy: 'random', sizeJ: 30, flow: 96, spJ: 40 }],
    ['pattern', 'fx', 'Pattern Line', 'เส้นลวดลาย', { size: 26, tip: 'heart', sp: 112, rotBy: 'dir', flow: 100, stream: 40, stab: 30 }],
    ['deco', 'fx', 'Star Dust', 'ละอองดาว', { size: 34, tip: 'star', sp: 74, scat: 110, rotBy: 'random', sizeJ: 72, cH: 10, cL: 24, opJ: 20 }],
    ['sparkles', 'fx', 'Sparkles', 'ประกายวิบวับ', { size: 40, tip: 'sparkle', sp: 60, scat: 130, sizeJ: 80, opJ: 40, cL: 30, count: 2 }],
    ['petals', 'fx', 'Petals', 'กลีบดอกไม้', { size: 30, tip: 'leaf', sp: 58, scat: 120, rotBy: 'random', sizeJ: 50, cH: 9, cS: 20, cL: 24 }],
    ['bubbles', 'fx', 'Bubbles', 'ฟองสบู่', { size: 44, tip: 'ring', sp: 62, scat: 120, sizeJ: 82, opJ: 46, flow: 90 }],
    ['neon', 'fx', 'Glow', 'เรืองแสง', { size: 40, hard: 6, sp: 4, flow: 36, blend: 'add', rim: 0, op_p: 40, stream: 30 }],

    ['eraser', 'erase', 'Hard Eraser', 'ยางลบขอบคม', { erase: true, size: 34, hard: 100, sp: 4 }],
    ['softeraser', 'erase', 'Soft Eraser', 'ยางลบขอบนุ่ม', { erase: true, size: 70, hard: 0, sp: 6, flow: 34, op_p: 50 }],
    ['texeraser', 'erase', 'Textured Eraser', 'ยางลบมีลาย', { erase: true, size: 46, tip: 'charcoal', rotBy: 'random', sp: 9, flow: 46, grain: 'paper', gScale: 130, gDepth: 86, gCon: 66, grain_p: 70 }],

    ['smudge', 'smudge', 'Finger Smudge', 'เกลี่ยนิ้ว', { eng: 's', size: 40, hard: 30, sp: 5, sStr: 78, op_p: 40 }],
    ['smudgehard', 'smudge', 'Paper Stump', 'แท่งเกลี่ย', { eng: 's', size: 26, hard: 84, sp: 4, sStr: 88, grain: 'paper', gDepth: 34, gScale: 120 }],
    ['smudgewet', 'smudge', 'Wet Mixer', 'พู่กันผสมสี', { eng: 's', size: 48, hard: 46, sp: 5, sStr: 80, sMix: 3 }]
  ];
  const built = new Map(LIST.map(([id, cat, en, th, o]) => [id, Object.freeze(Object.assign({}, DEF, o, { id, cat, en, th, built: true }))]));

  /* ---- the user's own brushes (database key of their own, never touched by built-in data) ---- */
  let mine = [], assets = {}; const subs = new Set(), emit = w => subs.forEach(f => f(w));
  const S = Object.assign({ brush: 'graphite', erase: 'eraser', smudge: 'smudge', color: '#1e1a2c', fav: [], recent: [], tweak: {}, finger: 'auto', res: 1024, penSeen: false, lastTool: 'brush' }, U.store.get('em.brush', {}));
  const saveState = U.debounce(() => U.store.set('em.brush', S), 250);
  const saveMine = () => { DB.set('brushes', mine); DB.set('brushAssets', assets); };
  async function init() {
    mine = DB.get('brushes', []).map(b => clean(b)).filter(Boolean); assets = DB.get('brushAssets', {}) || {};
    for (const id in assets) { try { TIPS.define(id, await TIPS.fromPicture(assets[id].png, assets[id].as)); } catch (e) { delete assets[id]; } }
    ['brush', 'erase', 'smudge'].forEach(k => { if (!base(S[k])) S[k] = { brush: 'graphite', erase: 'eraser', smudge: 'smudge' }[k]; }); emit('assets');
  }
  const base = id => built.get(id) || mine.find(b => b.id === id) || null;
  // a brush as it is used now: the preset plus the changes made to it
  const get = id => { const b = base(id); return b ? Object.assign({}, b, S.tweak[id]) : null; };
  const name = b => b.name || (I18N.lang === 'th' ? b.th : b.en) || b.en || '';
  const list = cat => cat === 'fav' ? S.fav.map(base).filter(Boolean) : cat === 'recent' ? S.recent.map(base).filter(Boolean) : cat === 'mine' ? mine.slice() : [...built.values(), ...mine].filter(b => b.cat === cat);
  const all = () => [...built.values(), ...mine];
  const roleOf = b => b.eng === 's' ? 'smudge' : b.erase ? 'erase' : 'brush';
  function use(id) { const b = base(id); if (!b) return; S[roleOf(b)] = id; S.recent = [id, ...S.recent.filter(x => x !== id)].slice(0, 16); saveState(); emit('use'); }
  function set(id, patch) { const b = base(id); if (!b) return; const t = Object.assign({}, S.tweak[id], patch); for (const k in t) if (JSON.stringify(t[k]) === JSON.stringify(b[k])) delete t[k]; if (Object.keys(t).length) S.tweak[id] = t; else delete S.tweak[id]; saveState(); emit('set'); }
  const reset = id => { delete S.tweak[id]; saveState(); emit('set'); };
  const changed = id => !!S.tweak[id];

  /* ---- check everything that comes from outside ---- */
  function clean(b) {
    if (!b || typeof b !== 'object') return null; const o = { id: /^[\w-]{1,40}$/.test(b.id || '') && !built.has(b.id) ? b.id : 'b' + U.uid(), name: String(b.name || b.en || 'Brush').replace(/[\u0000-\u001f<>]/g, '').slice(0, 60), cat: CATS.includes(b.cat) && b.cat !== 'mine' ? b.cat : 'fx' };
    for (const k in F) { const v = +b[k]; if (b[k] != null && Number.isFinite(v)) { const c = U.clamp(v, F[k][1], F[k][2]); o[k] = c; } else o[k] = DEF[k]; }
    for (const k in ENUM) o[k] = ENUM[k].includes(b[k]) ? b[k] : DEF[k]; for (const k in BOOL) o[k] = typeof b[k] === 'boolean' ? b[k] : DEF[k];
    o.curve = Array.isArray(b.curve) && b.curve.length === 4 && b.curve.every(Number.isFinite) ? b.curve.map(v => U.clamp(v, 0, 1)) : DEF.curve.slice();
    const src = (v, l) => typeof v === 'string' && (l.includes(v) || /^x[\w-]{1,40}$/.test(v)); o.tip = src(b.tip, TIPS.LIST) ? b.tip : 'round'; o.grain = b.grain === 'none' || src(b.grain, TIPS.GRAINS) ? b.grain : 'none'; return o;
  }
  const slim = b => { const o = { id: b.id, name: name(b), cat: b.cat }; for (const k in DEF) if (JSON.stringify(b[k]) !== JSON.stringify(DEF[k])) o[k] = b[k]; return o; };
  function add(b, nm) { const c = clean(Object.assign({}, b, { id: 'b' + U.uid(), name: nm || name(b) })); mine.unshift(c); saveMine(); emit('list'); return c.id; }
  function save(id) { const i = mine.findIndex(b => b.id === id); if (i < 0) return false; mine[i] = clean(Object.assign({}, mine[i], S.tweak[id])); delete S.tweak[id]; saveState(); saveMine(); emit('list'); return true; }
  function rename(id, n) { const b = mine.find(x => x.id === id); if (!b) return; b.name = String(n).replace(/[<>]/g, '').slice(0, 60) || b.name; saveMine(); emit('list'); }
  function remove(id) { mine = mine.filter(b => b.id !== id); delete S.tweak[id]; S.fav = S.fav.filter(x => x !== id); S.recent = S.recent.filter(x => x !== id); ['brush', 'erase', 'smudge'].forEach(k => { if (S[k] === id) S[k] = { brush: 'graphite', erase: 'eraser', smudge: 'smudge' }[k]; }); sweep(); saveState(); saveMine(); emit('list'); }
  // pictures no brush uses any more are dropped
  function sweep() { const used = new Set([...mine, ...Object.values(S.tweak)].flatMap(b => [b.tip, b.grain])); Object.keys(assets).forEach(id => { if (!used.has(id)) { delete assets[id]; TIPS.forget(id); } }); }
  const fav = id => { S.fav = S.fav.includes(id) ? S.fav.filter(x => x !== id) : [id, ...S.fav]; saveState(); emit('list'); };
  async function addAsset(url, as) { const a = await TIPS.fromPicture(url, as), id = 'x' + U.uid(); TIPS.define(id, a); assets[id] = { as, png: a.png }; DB.set('brushAssets', assets); emit('assets'); return id; }
  const customs = as => Object.keys(assets).filter(id => assets[id].as === as);
  function toFile(ids) { const bs = ids.map(get).filter(Boolean), as = {}; bs.forEach(b => [b.tip, b.grain].forEach(id => { if (assets[id]) as[id] = assets[id]; })); return JSON.stringify({ format: 'emoji-maker-brushes', version: 1, brushes: bs.map(slim), assets: as }); }
  async function fromFile(text) {
    if (text.length > 2.4e7) throw new Error(T('br.tooBig')); let d; try { d = JSON.parse(text); } catch (e) { throw new Error(T('br.badFile')); }
    if (!d || d.format !== 'emoji-maker-brushes' || !Array.isArray(d.brushes)) throw new Error(T('br.badFile')); if (d.version > 1) throw new Error(T('br.newer'));
    const map = {}; for (const [id, a] of Object.entries(d.assets || {}).slice(0, 60)) { if (!a || !['tip', 'grain'].includes(a.as) || typeof a.png !== 'string' || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(a.png) || a.png.length > 4e6) continue; try { map[id] = await addAsset(a.png, a.as); } catch (e) { } }
    const ids = d.brushes.slice(0, 200).map(b => { const c = clean(Object.assign({}, b, { id: '' })); if (!c) return null; if (map[b.tip]) c.tip = map[b.tip]; else if (/^x/.test(c.tip)) c.tip = 'round'; if (map[b.grain]) c.grain = map[b.grain]; else if (/^x/.test(c.grain)) c.grain = 'none'; mine.unshift(c); return c.id; }).filter(Boolean);
    if (!ids.length) throw new Error(T('br.badFile')); saveMine(); emit('list'); return ids;
  }
  return { F, ENUM, BOOL, DEF, CATS, TARGETS, SOURCES, S, init, base, get, name, list, all, use, set, reset, changed, add, save, rename, remove, fav, addAsset, customs, toFile, fromFile, clean, roleOf, saveState, on: f => subs.add(f), isMine: id => mine.some(b => b.id === id), bytes: () => JSON.stringify(assets).length };
})();
