# SVG Emoji Maker

Single-file web app for building custom emoji from open-source SVG parts (Twemoji, Noto, and others) — layers, node editing, warp/perspective, vector pen with smoothing, export to SVG/PNG. English + Thai UI. Output is one self-contained `dist/index.html`.

## Build
```
python3 build.py        # -> dist/index.html (~7.3 MB)
```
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
Edit `src/`, run `python3 build.py`, upload `dist/index.html`.

## Notes
- Music: "My Heart" by Different Heaven & EH!DE, released by NoCopyrightSounds (NCS). NCS's free-use terms are written for creators on YouTube/Twitch; they do not clearly cover shipping the track inside an app. Check https://ncs.io/usage-policy or ask NCS before publishing publicly (e.g. on Sekai). Credit is in the in-app Credits dialog.
- Not tested on real iPad / Apple Pencil / phones; tested in desktop Chrome with emulated touch and pen.
- Asset credits and licenses are in the in-app Credits dialog.
