# Dungeon Map Maker

A single-file web app (`index.html`, no build step, no dependencies besides Google Fonts) for making
grid-based D&D battle maps, mainly by recreating World of Warcraft dungeons. Open `index.html` in a
browser to run it. 1 square = 5 ft.

It was first built in a Claude chat and published as a claude.ai artifact; this folder is the handoff.

## Features (current state)
- Tools: Paint (P), Room rectangle (R), Corridor L-shape (L), Fill (F), Erase (E), Object stamp (O),
  Room number (N), Text label (T), Pan (H), Move screenshot (I). Brush 1–3. Undo/redo, pinch/wheel zoom.
- Walls are not painted: they are drawn automatically wherever a non-rock cell meets rock.
- Objects: door, secret door, bars, stairs, coffin, table (auto-orient to the corridor; click again to turn),
  pillar, statue, chest, trap, altar, boss, monster, portal, brazier, crate, barrel, tree, boulder, lever. Right-click removes.
  (Rubble and webs are terrain, not objects.)
- Tidy edges (`tidy()`): removes one-square bumps off wall faces (a square whose only neighbour has 3+ open neighbours,
  so 1-wide corridor ends survive), fills dents (rock with 3+ open neighbours, majority terrain), clears specks <3.
  Squares with objects are never touched. On the RFC test it changes 49 squares and nudges agreement 95.52% → 95.45%.
- Room key panel: numbered rooms get a notes textarea.
- Save/Open JSON, Export PNG, autosave to localStorage (`dmm.map`, screenshot in `dmm.refi`/`dmm.refm`).
- **Auto-build from screenshot** (the main feature): upload a WoW dungeon map, it becomes a grid map.
- 38 terrain types (one hidden), 19 map styles.

## Code layout (all in index.html, one `<script>` block wrapped in `{ }`)
- `TT` terrain table: `{n name, g group, d pattern, f fill [colour, print], m marks [colour, print], h D&D note, hide}`.
  **Cell values are indexes into TT and must never be reordered** (saved maps store them). Add new terrain at the end.
  `Rapids` (index 24) is `hide:1`: removed from the palette, and `clean()` converts it to Water (2) on load.
- `drawCell` draws terrain; `t>5` uses the `switch(T.d)` pattern kinds. `mo` = print (ink) style → monochrome.
- `STY` map styles (`rock,out,rgrid,hatch,floor,grid,wall,ink,water,wave,lava,lava2,pit,danger,gold`, optional
  `dark:1` for dark floors, `glow` for glowing walls). `STYN` names, `STYT` WoW dungeon tooltips, `STG` picker groups.
- `drawMap` → rock, hatch, terrain, floor grid (clipped), walls, objects, labels. `render()` adds the live overlay.
- State `S = {title,w,h,style,cells[],obj{"x,y":{t,r|n|text}},notes{n:text}}`; `push()` snapshots for undo.
- `clean()` sanitises any loaded JSON (treat loaded data as untrusted).
- Export/save (`offer()`) use the claude.ai artifact `downloads` capability (`claude.use('downloads')`) when present.
  Outside claude.ai (`dl` is null) they download directly via a Blob URL + `<a download>`; the old dialogs
  (image to right-click save / JSON to copy) remain only as a last-resort fallback.

## Auto-build algorithm (`A` object, `startAuto/rebuild/classify/classifyParch`)
Modes: **WoW map** (`parch`, auto-selected when the image median looks like parchment), Brightness (Otsu
threshold, border-based invert guess), Colour (click a floor spot, RGB distance).
Image is resampled to 4×4 pixels per cell. WoW-map mode, tuned on Ragefire Chasm vs the user's hand-made map:
- Background = image medians of g/r, b/r, luminance (parchment dominates).
- Pixel floor score `max((g/r-bg)/.10, (b/r-bg)/.16, (L/bgL-1)/.35) * sens` (sens default .8).
- Strong cells: ≥45% pixels score>1. Weak: ≥40% score>.45 and not dark. Hysteresis: weak components kept only if
  they contain a strong cell. "Main area only": drop floor components <20% of the largest (removes title banners).
- Rim: one 4-neighbour growth step into cells with ≥30% pixels score>.3.
- Dark (lava/recess) cells: ≥40% pixels with g/r < bg - dV (dV=.12 default), 40<L<1.15·bgL; kept only within
  2 cells of floor; converted to the "Dark areas are" terrain (default Lava).
- Cleanup: specks < minr removed, enclosed rock holes <6 cells filled.
- Tinted floors (`tintFloors`, opt-in, off by default): per-cell g/r and b/r vs the median of floor cells; blue
  (db>.10, db>dg+.05), green (dg>.10, dg>db+.02), pink (dg<-.07, db>-.14), patches ≥6 squares become the chosen terrain.
  Off by default because WoW tints are often just subzone highlights (the RFC truth map treats them as floor).
- Auto style (`pickStyle`, on by default): dungeon-name keywords (`DUNG`) in the screenshot filename or map title win;
  otherwise the dominant special terrain (`TSTY`, ≥3% of open squares); otherwise the pre-build style. Picking a style
  by hand during auto-build turns it off; unticking restores the pre-build style.
Score on the test case: **95.5% cell agreement** (old brightness method: 37.7%); 391/394 mismatches lie on edges.

## Evaluation
- `eval/rfc.webp` = Ragefire Chasm screenshot, `eval/truth.json` = user's hand-made 114×76 map (0 rock, 1 floor, 3 lava).
- `eval/algo6.py` = Python reference of the WoW-map algorithm; `eval/algo.py:score()` gives accuracy + per-class recall/precision;
  `eval/viz.py` overlays errors on the screenshot.
- `tests/browser_test.py` runs the real page in headless Chromium and scores it. Run it after touching the algorithm.
- `tests/features_test.py` checks auto style, tinted floors, Tidy edges + undo; pass a folder to also save object previews.
- When the user supplies another screenshot + hand-made map, add it to eval/ and check params don't overfit one map.

## How the user plays
Exported PNGs go into D&D Beyond's VTT, which has no grid of its own: the map's grid lines are the play grid and the
user scales the image by hand. Fog of war, tokens and measuring are handled there, so don't build them here.

## Ideas not done yet
- More dungeon names in `DUNG`; a second screenshot + hand-made map in eval/ to check tuning isn't RFC-specific.
