# SVG Emoji Maker

Single-file web app for building custom emoji from open-source SVG parts (Noto Emoji and Twemoji) — layers, node editing, warp/perspective, vector pen with smoothing, export to SVG/PNG. English + Thai UI. Output is one self-contained `dist/index.html`.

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
| `tools/` | scripts that generated `data/` and `cursors/` (`build_assets.py` made the first library; `noto/` made the current one) |
| `tests/` | Playwright/Chrome checks (`python3 tests/qa9.py` etc.; need `playwright` and Chrome at `/usr/bin/google-chrome`; run `python3 build.py` first) |

## Updating on Sekai
Edit `src/`, run `python3 build.py all`, upload `dist-sekai/index.html` (only once the build reports it is within the limit).

## Notes
- Music: "My Heart" by Different Heaven & EH!DE, released by NoCopyrightSounds (NCS). NCS's free-use terms are written for creators on YouTube/Twitch; they do not clearly cover shipping the track inside an app. Check https://ncs.io/usage-policy or ask NCS before publishing publicly (e.g. on Sekai). Credit is in the in-app Credits dialog.
- Not tested on real iPad / Apple Pencil / phones; tested in desktop Chrome with emulated touch and pen.
- Asset credits and licenses are in the in-app Credits dialog.

## 3.0 brushes
49 brushes, paint layers next to vector shapes, Brush Studio, own brushes. How it works, numbers and limits: [docs/BRUSH_ENGINE.md](docs/BRUSH_ENGINE.md).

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

## 2.3 drawings and pieces

- **Noto Emoji, Unicode 18** (every emoji except flags and skin tones, 1,657 drawings) is the main set; Twemoji stays as the second source. Ids: `na-<code points>` and `tw-<code points>`.
- **Face parts** `np-<kind>-<code points>` (286) were assigned layer by layer by eye (`tools/noto/overrides.py`). A part is one whole thing: a head with its shading, ears and whiskers; eyes with highlights; a mouth with teeth and tongue; both tears or both hands together.
- Every part keeps its place in one 128×128 face space. Emoji that draw a smaller or shifted face are normalised first (`dedupe.py`), so parts from different faces fit each other.
- Older Noto drawings and Twemoji parts that mixed two things are hidden (`legacy` category) but still load, so projects made with earlier versions look the same.

| File | What it does |
| --- | --- |
| `src/js/074_face.js` | Where things sit on a face: natural places, worn things (crown, bow…), swapping, making room, one-tap face colour |
| `src/js/046_units.js` | "Separate": 2 to 7 whole pieces. "Separate every shape" is the older detailed split in `046_extract.js` |
| `src/js/075_starter.js` | The 12 presets and the random face, built only from the parts above |
| `tools/noto/` | `extract.py` → `opt.mjs parts` → `dedupe.py` → `units.py` → `build_data.py`, then `tools/dedup_build.py`. Work folder: `NOTO_WORK` (default `/tmp/noto`) with the official SVGs in `svg/` and emojibase in `eb/` |

### Interface icons (2.4)

`data/icons.json`, made by `tools/icons_build.py`: 75 from [Solar Icons, Bold Duotone](https://www.svgrepo.com/collection/solar-bold-duotone-icons/) by 480 Design (CC BY 4.0) and 23 drawn for this app in the same style. Keep to this one collection; draw what it lacks in `OWN`. Icons from [SVG Repo](https://www.svgrepo.com).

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
