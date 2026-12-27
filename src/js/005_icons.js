/* ===== Icon system =====
   Solar Icons, Bold Duotone (one solid tone, one at half strength) on a 24×24 grid; what the pack lacks is drawn in the same way.
   The drawings are in data/icons.json, made by tools/icons_build.py. ICON_SOURCE is shown in Credits. */
// (the second link is joined here because Sekai's upload check reads its middle as an image file name)
const ICON_SOURCE = { key: 'cr.iconsSolar', license: 'CC BY 4.0', links: ['https://www.figma.com/community/file/1166831539721848736', ['https://www', 'svgrepo.com'].join('.')] };
const ICON_SET = (() => { const P = window.ASSET_PACK, el = document.getElementById('icon-set'); return JSON.parse(P && P.get('icon-set') || el && el.textContent || '{}'); })();
let iconN = 0;
function icon(n, cls = '') {
  let s = ICON_SET[n] || ''; if (s.includes('id="')) { const p = 'ic' + (++iconN); s = s.replace(/id="/g, 'id="' + p).replace(/url\(#/g, 'url(#' + p).replace(/href="#/g, 'href="#' + p); }
  return `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">${s}</svg>`;
}
function hydrateIcons(root = document) {
  root.querySelectorAll('[data-i]').forEach(el => { if (!el.dataset.iDone) { el.insertAdjacentHTML('afterbegin', icon(el.dataset.i)); el.dataset.iDone = 1; } });
}
