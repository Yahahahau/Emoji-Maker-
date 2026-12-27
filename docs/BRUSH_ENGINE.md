# Brush engine (3.0)

Everything lives in the existing editor. A paint layer is an ordinary item (`kind: 'paint'`), so it moves, groups, hides, locks, fades, undoes, saves and exports with vector items.

## Files
| File | Job |
|---|---|
| `src/js/0521_tips.js` | tips and seamless grains, made in code; pictures as tips/grains |
| `src/js/0522_stroke.js` | input samples -> filtered, evenly spaced points -> dynamics -> dabs, bristles, wet mixing |
| `src/js/0523_raster.js` | pixel surface: dabs, coverage, 13 blend modes, erasing, smudge |
| `src/js/0524_presets.js` | setting list, 49 built-in brushes, own brushes, file format |
| `src/js/0525_paint.js` | paint layers, 128 px tiles, undo, input rules, vector strokes, vector eraser, PNG/SVG, storage |
| `src/js/0526_preview.js`, `078_studio.js`, `src/brush.css`, `004_zzzz_dict_v3.js` | previews, library, bar, Brush Studio, English/Thai |
| changed | `03_doc`, `04_render`, `05_editor`, `052_ink`, `054_lod`, `07_ui`, `09_io`, `045_inspect`, `046_*`, `build.py` |

## Two backends
- **Vector** (Monoline, Technical, Fineliner, Ink, Calligraphy, Pressure): one real SVG outline with variable width; samples are kept, so width, colour and smoothing can be changed later and points edited.
- **Raster** (everything else): typed arrays on the CPU, shown through Canvas 2D. Only changed rows are composited. WebGL2/WebGPU are not used: there was no GPU here to measure a benefit on, and reading pixels back for undo and smudge would cost more.
- Nothing vector is ever turned into pixels. *Vector only* in the SVG export leaves paint layers out and says so.

## Techniques
Even arc-length spacing, One-Euro-style noise filter, StreamLine (pull), stabilisation (average), taper, height-based grain (paper-fixed or brush-moving), flow per dab and opacity per stroke, per-hair bristles with ink running out, wet edge curve, pickup of layer colour, smudge that carries real pixels in a moving buffer, W3C blend formulas, undo by immutable versions sharing unchanged tiles. No new runtime library. perfect-freehand (MIT) was evaluated and not needed.

## Classic Flash Brush (3.1)
One vector preset in Inking. Files: `0525_a_sweep.js` (geometry), `0525_b_region.js` (painting modes), `tests/qa18.py`.

- **Geometry.** The stroke is the exact area a flat tip (round, oval, square, flat, elliptical; any angle and flatness) passes over. Each path step enters its swept area into a fine distance grid; the zero line is followed and fitted with Béziers. Result: one closed filled path, loops merged, holes kept. Checked against thousands of stamped tips for 5 tips × 3 paths × 3 sizes.
- **Three separate stages.** Raw movement (kept with the stroke), light stabilising while drawing (`stab`, 4 by default), smoothing after drawing (0-100, 50 by default).
- **Pressure** changes the width in the geometry: on/off, minimum, maximum, sensitivity, curve, threshold, smoothing. Mouse and finger always use the set size.
- **Tilt** turns the tip towards the pen, with adjustable strength. **Shift** keeps a line straight.
- **Modes** (also for the other vector brushes): *Normal*; *Fills* cuts visible line art out of the new shape; *Behind* goes under everything touched; *Selection* keeps the part over selected shapes; *Inside* keeps the part in the fill under the first point, or only empty space when started there. The cut is a boolean operation on the path (paper.js, already in the app), not a mask, and is applied again when the stroke is re-made.
- **Merge drawing** joins touching strokes of one colour. The movement data of merged strokes is dropped.
- **Zoom.** Size grows with zoom, or stays the same on screen. Available for every brush.

Differences from Flash: objects stay separate instead of cutting into each other on one layer. Line art means SVG strokes, pen strokes and the other inking brushes; classic strokes count as fills. *Inside* and *Selection* work on vector shapes, not on paint layers, and treat strongly see-through shades as part of the fill below. Lock Fill is not included. This follows documented behaviour; it was not compared with a running copy of Flash.

Sources: Adobe Animate help (custom brushes; draw simple lines and shapes), Flash 8 Cookbook 1.19 for the modes. The Flash CS6 PDF could be read only in part, and not its brush chapter.

## What needs what
| | Works | Note |
|---|---|---|
| Mouse / finger | drawing; speed and random dynamics | no pressure is invented; "speed as pressure" is a labelled option |
| Pen pressure, tilt, barrel roll | when the browser reports them | the Studio shows what this device has really sent |
| Coalesced / predicted events | when available | predicted points are shown, never kept |

Tested only in desktop Chrome with synthetic mouse, touch and pen events. **Not tested on a real iPad, Apple Pencil, Android phone, Safari or Firefox.**

## Measured (desktop Chrome, no GPU, 1024 px layer; average drawing time per frame)
| Brush | normal CPU | CPU 4x slower |
|---|---|---|
| Graphite 7 px | 0.5 ms | 1.8 ms |
| Charcoal 24 px | 1.7 ms | 5.8 ms |
| Watercolour 60 px | 6.6 ms | 13 ms |
| Bristle 56 px | 5.5 ms | 12.7 ms |
| Soft airbrush 110 px | 6.7 ms | 12.1 ms |
| Hard round 300 px | 7.6 ms (worst 25) | 14 ms (worst 91) |
| Hard round 300 px, 2048 layer | 14 ms (worst 72) | 21 ms (worst 129) |

400 strokes: heap steady at 76 MB, undo about 47 MB. Undo tiles are capped at about 220 MB (90 MB on touch devices).

## Limits
- Very large brushes on 2048 px layers can drop frames on slow devices.
- The eraser on vectors always has a clean edge, and does not follow a later warp.
- A paint layer cannot be the cutter of a clip, take part in shape combining, or be warped. Inside a *mask* group it shows unmasked while being painted.
- The Sekai version has no storage: keep work with a project file (JSON), which contains the paint.
- PNG storage rounds the hidden colour of nearly transparent pixels; the visible difference is at most 1.5/255.

## Brush files
`{ "format": "emoji-maker-brushes", "version": 1, "brushes": [{ id, name, cat, eng, ...settings that differ }], "assets": { id: { as: "tip"|"grain", png } } }`. Unknown settings are dropped and numbers are clamped.

## Tests
`tests/qa17.py [dist|dist-sekai]`: 80/80 and 76/76. `tests/perf_brush.py` makes the table above. qa4 to qa16 pass. `tests/qa18.py`: 46/46 on both builds.
