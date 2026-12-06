/* ===== Localization: one dictionary per language, English is the default ===== */
const I18N = (() => {
  const D = { en: {}, th: {} };
  let lang = 'en';
  try { lang = JSON.parse(localStorage.getItem('em.lang')) || 'en'; } catch (e) { }
  if (!['en', 'th'].includes(lang)) lang = 'en';
  const listeners = new Set();
  function T(key, p) {
    let s = D[lang][key]; if (s == null) s = D.en[key]; if (s == null) { console.warn('i18n missing', key); s = key; }
    if (p) s = s.replace(/\{(\w+)\}/g, (m, k) => p[k] != null ? p[k] : m);
    return s;
  }
  // static markup: data-t (text), data-t-tip, data-t-aria, data-t-ph
  function apply(root = document) {
    root.querySelectorAll('[data-t]').forEach(el => { el.textContent = T(el.dataset.t); });
    root.querySelectorAll('[data-t-tip]').forEach(el => { el.dataset.tip = T(el.dataset.tTip); });
    root.querySelectorAll('[data-t-aria]').forEach(el => { el.setAttribute('aria-label', T(el.dataset.tAria)); });
    root.querySelectorAll('[data-t-ph]').forEach(el => { el.setAttribute('placeholder', T(el.dataset.tPh)); });
    document.documentElement.lang = lang;
  }
  function setLang(l) {
    if (!D[l] || l === lang) return;
    lang = l; try { localStorage.setItem('em.lang', JSON.stringify(l)); } catch (e) { }
    apply(); listeners.forEach(f => f(l));
  }
  function add(l, dict) { Object.assign(D[l], dict); }
  return { T, apply, setLang, add, get lang() { return lang; }, on: f => listeners.add(f), keys: () => ({ en: Object.keys(D.en), th: Object.keys(D.th) }) };
})();
const T = I18N.T;
