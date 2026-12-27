# SVG Emoji Maker

Single-file web app for building custom emoji from open-source SVG parts (Twemoji, Noto, and others) — layers, node editing, warp/perspective, vector pen with smoothing, export to SVG/PNG. English + Thai UI. Output is one self-contained `dist/index.html`.

## Build (one source, two targets)
```
python3 build.py         # main  -> dist/index.html        (artifact / web, everything)
python3 build.py sekai   # Sekai -> dist-sekai/index.html  (no browser storage, smaller asset set, no music)
python3 build.py all     # both — run this after every change so the two never drift
```
Targets are defined in `TARGETS` in `build.py`. Both use the same `src/` and `data/`; a target only picks the platform layer
(`src/platform/web.js` or `src/platform/sekai.js`), which data blocks are embedded, and which asset categories ship.
The Sekai target also minifies the app JS (terser — run `npm install` once), gzip-compresses the asset library data
(decoded in the page with DecompressionStream), disables Paper.js's unused URL loader, and checks the 1.5 MB limit and the APIs Sekai forbids, and exits non-zero if either fails.
No dependencies beyond Python 3. `dist/index.html` is committed so it can be uploaded to Sekai / hosted as-is.

## Layout
| Path | What |
|---|---|
| `src/index.html`, `src/style.css` | page shell + styles (`/*CSS*/`, `<!--DATA-->`, `/*JS*/` are replaced at build) |
| `src/js/*.js` | app modules, concatenated in filename order (i18n dictionaries `004_*`, ink pipeline `052_ink.js`, cursors `055_cursor.js`, music `058_music.js`, ripple `066_ripple.js`, editor `05_editor.js`, UI `07_ui.js`, IO/boot `09_io.js`) |
| `data/` | asset index, per-category chunks, duplicate-detection data |
| `cursors/` | cursor SVG sources + generated `cursors.json` |
| `music/my_heart.mp3` | background music: Different Heaven & EH!DE – My Heart [NCS Release] (embedded as base64; delete the file to build without music) |
| `vendor/` | svgpath (MIT), Paper.js (MIT) |
| `tools/` | scripts that generated `data/` and `cursors/` (they were run from a different working directory; adjust paths before re-running) |
| `tests/` | Playwright/Chrome checks (`python3 tests/qa9.py` etc.; need `playwright` and Chrome at `/usr/bin/google-chrome`; run `python3 build.py` first) |

## Updating on Sekai
Edit `src/`, run `python3 build.py all`, upload `dist-sekai/index.html` (only once the build reports it is within the limit).

## Notes
- Music: "My Heart" by Different Heaven & EH!DE, released by NoCopyrightSounds (NCS). NCS's free-use terms are written for creators on YouTube/Twitch; they do not clearly cover shipping the track inside an app. Check https://ncs.io/usage-policy or ask NCS before publishing publicly (e.g. on Sekai). Credit is in the in-app Credits dialog.
- Not tested on real iPad / Apple Pencil / phones; tested in desktop Chrome with emulated touch and pen.
- Asset credits and licenses are in the in-app Credits dialog.

## 2.0 interface

| File | What it does |
| --- | --- |
| `src/themes.css` | One token block per theme (colours, corners, card style, display font). Add a theme: copy a block, add its id and bounce to `THEME.list` in `src/js/057_theme.js`, add `th.<id>` to both dictionaries |
| `src/ui.css` | Layout, starter tray, theme picker, phone navigation, motion styles |
| `src/js/056_motion.js` | The spring used everywhere: JS springs, the CSS easing `--ease`, sliding highlights, list and part animations |
| `src/js/053_keys.js` | Shortcuts: reading keys (any keyboard layout), writing them per device, the shortcut list |
| `src/js/054_lod.js` | While zooming, a bitmap of the artboard replaces the SVG; the SVG returns when the gesture ends |
| `src/js/069_sheet.js` | Draggable phone sheets (closed / half / full) |
| `src/js/075_starter.js` | Templates, random face, empty-artboard tray |
| `src/js/076_safe.js` | Automatic versions, crash guard, version history |
| `src/js/077_command.js` | Command search (Ctrl/Cmd K) |

The version before the redesign is on the branch `backup/v1-before-redesign`.

### Why the Sekai build is not an iframe

Sekai's upload check refuses any HTML with an `<iframe>`, and its guide forbids loading game code from a CDN instead,
so the app itself has to be inside the uploaded file (limit 1.5 MB).

### GitHub Pages

The root `index.html` opens `dist/`. Turn it on under Settings, Pages, "Deploy from a branch", `main`, `/ (root)`.

### Saving a picture inside Sekai

Sekai has no download. The save page offers, in this order: a full-screen picture to press and hold, copy image, a
public link made with Sekai's `upload_image` bridge, and (last, with a warning) replacing the app with the picture file.
`tests/qa14.py` runs the Sekai build in a mock host with the style Sekai adds to uploads (`tests/sekai_injected.html`).
The upload link has only been tested against that mock.
