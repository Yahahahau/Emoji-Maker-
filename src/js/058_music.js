/* ===== Background music: embedded track, loop, first-gesture start, remembered on/off + volume ===== */
const MUSIC = (() => {
  const prefs = Object.assign({ on: true, vol: 35 }, U.store.get('em.music', {}));
  let audio = null, ctx = null, gain = null, ready = false, wantPlay = false, playing = false, blocked = false, fade = 0, level = 0;
  const listeners = new Set();
  const emit = () => listeners.forEach(f => f());
  const save = () => U.store.set('em.music', prefs);
  const target = () => (prefs.vol / 100) * (prefs.vol / 100); // gentle curve: low settings stay quiet

  function load() {
    if (audio) return true;
    const el = document.getElementById('music-data'); if (!el) return false;
    try {
      const bin = atob(el.textContent.trim()), u8 = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      audio = new Audio(URL.createObjectURL(new Blob([u8], { type: el.dataset.mime || 'audio/mpeg' })));
      audio.loop = true; audio.preload = 'auto'; audio.volume = 0;
      // iOS/iPadOS ignore HTMLMediaElement.volume — route through a gain node there
      audio.volume = 0.5;
      if (audio.volume !== 0.5) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) { ctx = new AC(); gain = ctx.createGain(); gain.gain.value = 0; ctx.createMediaElementSource(audio).connect(gain); gain.connect(ctx.destination); }
      }
      setLevel(0);
      audio.addEventListener('pause', () => { if (!fade) { playing = false; emit(); } });
      audio.addEventListener('playing', () => { playing = true; blocked = false; emit(); });
      ready = true; return true;
    } catch (e) { audio = null; return false; }
  }
  function setLevel(v) { level = v; if (!audio) return; if (gain) gain.gain.value = v; else audio.volume = Math.min(1, Math.max(0, v)); }
  function ramp(to, ms, done) {
    cancelAnimationFrame(fade); const from = level, t0 = performance.now();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('reduce')) ms = 0;
    if (!ms) { fade = 0; setLevel(to); done && done(); return; }
    const step = now => { const k = Math.min(1, (now - t0) / ms); setLevel(from + (to - from) * k); if (k < 1) fade = requestAnimationFrame(step); else { fade = 0; done && done(); } };
    fade = requestAnimationFrame(step);
  }
  async function start() {
    if (!load()) return false;
    try { if (ctx && ctx.state !== 'running') await ctx.resume(); await audio.play(); }
    catch (e) { blocked = true; playing = false; emit(); return false; }
    playing = true; blocked = false; ramp(target(), 500); emit(); return true;
  }
  function stop() {
    if (!audio) { playing = false; emit(); return; }
    ramp(0, 250, () => { audio.pause(); playing = false; emit(); });
  }
  function setOn(on, userInitiated) {
    prefs.on = !!on; save(); wantPlay = prefs.on;
    if (prefs.on) start(); else stop();
    emit();
  }
  const toggle = () => setOn(!playing, true);
  function setVol(v) { prefs.vol = Math.min(100, Math.max(0, Math.round(v))); save(); if (playing && !fade) setLevel(target()); else if (playing) ramp(target(), 80); emit(); }

  function paintBtn() {
    const b = document.getElementById('bMusic'); if (!b) return;
    const on = playing;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
    const label = T(on ? 'music.mute' : (prefs.on && blocked ? 'music.blocked' : 'music.play'));
    b.setAttribute('aria-label', label); b.dataset.tip = label;
    const ic = on ? 'music' : 'musicOff';
    if (b.dataset.icon !== ic) { b.dataset.icon = ic; b.innerHTML = icon(ic); }
  }
  function init() {
    if (!document.getElementById('music-data')) { const b = document.getElementById('bMusic'); if (b) b.remove(); return; }
    const b = document.getElementById('bMusic');
    if (b) b.addEventListener('click', e => { e.stopPropagation(); toggle(); });
    on(paintBtn); I18N.on(paintBtn); paintBtn();
    // browsers allow sound only after a user gesture: start on the first one if music is on
    if (prefs.on) {
      blocked = true; wantPlay = true; paintBtn();
      const first = e => {
        if (e.target && e.target.closest && e.target.closest('#bMusic')) return; // the button itself decides
        if (!prefs.on || playing) return cleanup();
        start().then(ok => { if (ok) cleanup(); });
      };
      const cleanup = () => { ['pointerdown', 'keydown', 'touchend'].forEach(t => removeEventListener(t, first, true)); };
      ['pointerdown', 'keydown', 'touchend'].forEach(t => addEventListener(t, first, true));
    }
    // pause while the tab is hidden, resume when it comes back
    document.addEventListener('visibilitychange', () => {
      if (!audio) return;
      if (document.visibilityState === 'hidden') { if (playing) { audio.pause(); wantPlay = true; } }
      else if (prefs.on && wantPlay && !playing) start();
    });
  }
  function on(f) { listeners.add(f); }
  return { init, toggle, setOn, setVol, prefs, on, get playing() { return playing; }, get blocked() { return blocked; }, get loaded() { return ready; }, get el() { return audio; } };
})();
