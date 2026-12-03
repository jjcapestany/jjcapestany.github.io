# Griddlemaps

A static web app for making grid-based D&D battle maps, including tracing them from dungeon map screenshots.
Keep it generic: no references to specific games or their dungeons in the UI, data or docs.
Plain ES modules, no build step, no runtime dependencies besides Google Fonts and three.js, which is vendored
(`vendor/three/three.module.min.js`, r170, mapped to `"three"` by the import map in `index.html`). 1 square = 5 ft.
Deployed to GitHub Pages (isthisagrilledcheese.com) by `.github/workflows/static.yml` on every push to `main`.
The deploy appends `?v=<commit>` to every relative module import, `main.js`, `styles.css` and the three.js import
map entry, because Pages caches .js for hours and a deploy otherwise mixes old and new modules. Keep imports as
plain relative `"./x.js"` strings (static or `import("./x.js")`) so the stamp step catches them; it fails the
deploy if any are missed.

Logo: a toast slice with grid-line grill marks. `favicon.svg` is the icon (also `favicon-32.png`, `apple-touch-icon.png`);
`logo.svg` / `logo-dark.svg` add the name "Griddlemaps" below it, `logo-wide.svg` / `logo-wide-dark.svg` to its right;
`wordmark.svg` is the name alone (the header masks it with a theme colour). All set in Chakra Petch Bold (OFL) and converted to
outlines so it needs no font. The map file format keeps `format: "griddle-map"` (files depend on it).

It was first built in a Claude chat as a single-file claude.ai artifact, then split into modules here.

## Releasing (push to main)
Pushing to `main` deploys the site, and every push to main is a release with patch notes. **Whenever the user asks
to push to main, before pushing:**
1. Look at what changed since the last push (`git fetch`, then `git log origin/main..HEAD` and any uncommitted
   work) and draft short patch notes from it, written for people using the app.
2. Ask the user what this version's notes should say and how to write them: show the draft, and ask about the
   version number (the last one is `CHANGELOG[0].version`; the first release is 1.0), a title if any, what to
   leave out, and the tone/detail (plain lines, or sections like New / Changed / Fixed). Wait for the answer.
3. Add the entry at the top of `CHANGELOG` in `src/data/changelog.js` (`{ version, date, title?, notes }`, date
   = today, notes = strings or `{ heading, items }`), commit it with the release, then push.
The Patch notes button (`src/ui/changelog.js`) sits at the bottom of the tool rail, shows the latest version and
a dot until this browser has opened its notes.

## Working on it
- `npm install` once, then `npm run dev` and open http://localhost:5173. ES modules don't load from `file://`,
  so opening `index.html` directly shows a blank editor.
- `npm run lint` (ESLint) and `npm run format` (Prettier, width 110) before committing.
- Browser tests (Python + Playwright, they start their own local server):
  `python tests/browser_test.py` (auto-build accuracy), `python tests/features_test.py [shots_dir]`
  (auto style, tinted floors, Tidy edges + undo, Height tool, object previews), `python tests/download_test.py`
  (Save/Export, map file round trip), `python tests/templates_test.py [shots_dir]` (Templates dialog), `python tests/changelog_test.py [shots_dir]`
  (Patch notes), `python tests/view3d_test.py [shots_dir]` (3D view: every terrain/object renders, editing, walking;
  software WebGL), `python tests/levels_test.py [shots_dir]` (levels: carving, edits on the current level only,
  no automatic levels, Height tool, open air, 2D darkening, liquids sinking into basins, grates, level
  switching, opening a multi-level map file, export; 3D stairs walking, doors/pillars fitting the ceiling, indoors/outdoors).
  Setup: `pip install playwright numpy pillow scipy && playwright install chromium`.

## Compatibility rules (saved maps and autosaves depend on these)
- Release 1.0 fixed the map file format at **version 1** (`src/map/map-file.js`, documented at its top:
  `format: "griddle-map"`, `version`, title/width/height/style/top/roomHeight/ground/level, `levels: [{cells, objects}]`
  with run-length cells like `"0*450 1*12 38"` and objects as `[x, y, type, turns|number|text]`, `notes`).
  Optional since 1.2: `below` (`"sky"`/`"water"`/`"lava"`, left out for rock) and stairs/ramps' trailing `{"up"}`.
  Files from development builds before 1.0 are deliberately not read. Every later version must open 1.0 files:
  add new features as optional fields (or a trailing `{...}` on an object entry) whose absence means 1.0
  behaviour; readers ignore what they don't know. Bump `version` only if old readers would misread a file, and
  keep reading every older version. Opening a newer file loads what it can and says so. The autosave (`dmm.map`)
  is the same file text.
- A map cell stores an index into `TERRAINS` (`src/data/terrain.js`): never reorder or remove entries, only append.
  Rapids (24) is `hidden`: not in the palette, `readMapFile` turns it into Water.
  3D recipes (`src/view3d/terrain-recipes.js` RECIPES) are keyed by terrain *name*: renaming a terrain means renaming its recipe.
- Palette sections are display-only lists, free to regroup: `TERRAIN_GROUPS` (`src/data/terrain.js`, by terrain name;
  an unlisted terrain shows under "Other") and `MAP_STYLE_GROUPS` (`src/data/map-styles.js`, by style key).
- Every map style (`src/data/map-styles.js`) has a 3D look in
  `src/view3d/style-looks.js` (keyed by style key): floor painter + colours (plain Floor and the base of Rubble/Web/
  Crystal; Tiles/Cobbles use its colours), rock walls (masonry for built places, rock, or foliage where the map's
  "rock" is thick woods), rock tops (roofs, canopy, snow) and optional ceilings. A new style should get a look.
- Map style keys and object keys are stored in files. localStorage keys `dmm.map`, `dmm.refi`, `dmm.refm`, `dmm.notes` (last patch notes version opened)
  (`src/app/storage.js`).
- The editor's in-memory map (`src/map/model.js`: `w,h,cells,obj,base`, current level in `cells`/`obj`) is not the
  file format; `serializeMap` copies it for undo only. Save, Open and autosave go through `writeMapFile` /
  `readMapFile`, which treats loaded JSON as untrusted and validates everything.

## Levels (`src/map/levels.js`, `level-view.js`, `carving.js`, `src/ui/levels-panel.js`) — this replaced the old per-square elevation
- Minecraft-style: the map is a stack of 5 ft levels (max 16, and w·h·levels ≤ 600k). Every square of every level
  is ROCK (solid block), AIR (Open air, terrain 38: no floor, drops to the level below) or a floor terrain. Below
  level 0 is the map's `below` (`BELOWS`, `belowOf`; Map settings "Below the bottom"): `"rock"` (solid ground, the
  default and every 1.0 map: open air on level 0 is plain floor), `"sky"` (nothing), or `"water"`/`"lava"` (a
  surface far below). Above the top is rock (`top: "indoors"`, a ceiling) or sky (`"outdoors"`). A level added below is rock; one added on top is all open air (`addLevel`;
  the user wants it that way: you stand on the rock tops and build up).
- The user's rules: **edits only change the level being edited** (2D and 3D), and **levels are only created when the
  user adds them** (Add level on top / below). Nothing else may call `ensureLevel`.
- The world is rock you carve: `paintSquare` paints the square *on the current level*. Floor on rock digs it out
  plus up to `roomHeight` levels of open air above, within the existing levels (`carveAbove`); floor on open air
  makes a floor on this level (a bridge or filled-in drop); rock fills the square and refills its headroom
  (`refillAbove`). Every editing path (brush, shapes, fill, tidy, auto-build, 3D) uses it. Fill floods the
  current level's own squares of the same terrain.
- Storage: the current level's data is the top-level `cells`/`obj` (so single-grid code works); other levels are
  `levels[z] = {cells, obj}` and the current slot is `{}`. Use `layerOf`/`cellAt`, never `levels[z]` directly.
  `switchLevel` swaps. `ensureLevel` can add levels *below*, which shifts indexes and bumps `base` (the ground
  level's index; labels and 3D world heights are relative to it). Resizes must call `resizeStoredLevels`.
- 2D view of a level (`levelView` / `surfaceAt`): a cutaway at room height, returned as an old-style flat map
  (`cells` = terrain seen, `elev` = rise in levels, `obj` = objects on what is seen, `elevStep` 5), so
  `src/render/` and `orientation.js` work on it unchanged. Open air shows the floor below as sunken (any depth);
  rock with a floor on it less than `roomHeight` up shows as a raised ledge; taller is wall. Open air down to the
  bottom of the map shows what is below it (`bottomSurface`): plain floor over rock; over water/lava, deep water or
  lava, sunken; over sky, ROCK with `sky[i] = 1` (walls the floors in; `map-renderer.js` paints it in the style's
  `out` colour, no hatching). Water, lava and sky surfaces are `beyond: true`: seen but not a floor of the map, so
  `isGround` (Height tool, fill height, stamping, walker placement) skips them.
- Height tool (V, `setSurfaceRise`): moves a floor to −2..+2 levels from the current one (paint or fill), rock
  under it, open air over it; the floor or its destination must be on the current level. When the destination
  level doesn't exist it does nothing and the editor says to add one.
- Objects, room numbers and labels go on the current level only (`objectsAt` = `map.obj`); stamping an object
  where this level has no floor (rock, or a drop) makes a floor there first.
- Room numbers count across all levels; switching levels is not an undo step (snapshots include `level`).
- Page Up/Down switch levels. Export PNG (`src/ui/export-png.js`): when floors sit on more than one level it asks
  **Whole map** (`wholeMapView`: the current level's view, and where that is rock or what is below the map (sky, water or lava; not rock's bottom floor), the highest floor in the column
  on any level) or **Only this level** (the editor's `levelView`, neighbouring levels darkened), named "Title - level +10 ft.png" /
  "... only.png". Whole-map exports are not darkened (`renderMap(..., { shade: false })`).
  The editor (and "Only this level" exports) outline the current level's floors in yellow.

## Object rotation (`src/map/orientation.js`)
- Every object stores `r` = quarter turns clockwise (0-3). Stamping the same object again adds one (full circle
  after four); right-click removes.
- `AUTO_ORIENTED_OBJECTS` (doors, bars, coffin, table, secret) first line up with their corridor; user turns add on top.
- Stairs and Ramp (`CLIMBING_OBJECTS`) are like a chest: they store `up` (the side their top is on, 0-3 = N/E/S/W),
  start north, and each stamp turns them once. **Never auto-orient them** (the user wants full control); the
  file stores it as a trailing `{"up": "n"}` and 1.0 files get the side 1.0 showed (`guessUp`, on read only). Painters draw one base orientation (east-west);
  `drawObject` rotates the canvas. The secret door's "S" always stays upright.

## Cliffs and stairs in 2D (`src/render/elevation.js`)
- Drawn from the level view's `elev`: every floor not on the current level (drops and ledges alike) gets the
  same dark shade, over its terrain and objects, so the level being edited stands out (editor and "Only this level" exports, not "Whole map"; both also get the yellow current-level outline, `strokeLevelOutline`); cliff lines
  between open squares of different height with ticks on the low side (longer for bigger drops, capped at 4
  levels). No height numbers on the map (the user doesn't want
  them); the status bar shows the level and a square's rise.
- Stairs and Ramp (`CLIMBING_OBJECTS`) remove the cliff line across their walking direction and climb one level
  toward their `up` side. The ramp is a stairs-style square with an upright side-view wedge (rising toward
  the top on east/west ramps). Their 2D icons stay as they are (the user asked).
- The user exports to D&D Beyond's VTT, so heights must read from the PNG alone.

## Code layout
- `index.html` markup only; `styles.css`; `src/main.js` entry point wiring modules through events.
- `src/data/` tables: terrains, map styles, objects, terrain-to-style hints.
- `src/map/` pure map logic (no DOM): `squares.js` (square keys, bounds, terrain/height of one flat grid),
  `model.js` (create/undo copies/resize), `map-file.js` (the saved file format), `levels.js` (the level stack:
  `cellAt`, switch/add/remove, counts), `level-view.js` (what a level looks like from above: `surfaceAt`,
  `levelView`, `wholeMapView`), `carving.js` (`paintSquare`, headroom, the Height tool's `setSurfaceRise`),
  `editing.js` (brush, shapes, fill, objects, room numbers), `orientation.js`, `tidy.js`, `grid.js` (regions,
  growth, lines), `starter.js` (first-visit map and what New starts: one empty 10×8 room on 40×30; New doesn't ask about it while untouched).
  Dependencies only point down that list's layers: squares ← levels ← level-view ← carving ← editing.
- `src/render/` canvas drawing: `terrain.js` (one painter per pattern), `objects.js` (one painter per object),
  `elevation.js` (shading, cliffs, level outline), `map-renderer.js` (layers: rock, hatch, terrain, floor grid,
  walls, objects, labels), `canvas-utils.js`.
- `src/autobuild/` screenshot → map, no UI: `image-sampling.js`, `classify.js` (settings, picks the mode),
  `classify-parchment.js`, `classify-simple.js` (brightness and colour), `style-picker.js`, `trace-map.js` (puts
  the result on the map).
- `src/app/` shared state (`state.js`), undo (`history.js`), `events.js` ("map", "history", "tool"), `storage.js`.
- `src/ui/` DOM: `tools.js`, `canvas-view.js` (+ `map-image.js` cache, `status-bar.js`), `pointer.js`,
  `tool-actions.js` (what each tool does at a square, shared with 3D), `map-edits.js` (`applyEdit`, `replaceMap`,
  `bindUndoableText`: undoable whole-map changes), palettes, `style-picker.js`, room key, dialogs, `files.js`
  (+ `downloads.js`, `export-png.js`), map controls, levels panel, screenshot overlay, auto-build panel.
  Any manual edit calls `finishAutoBuild()` first (`applyEdit` and `replaceMap` do).
- Right panel follows the active tool, top to bottom: Build from a screenshot (only during an auto-build, which
  hides the tool options), Levels (list, add/delete, a room-height summary that opens Map settings), Screenshot
  (only when one is loaded), then tool options (`tool-panel.js`): heading, one-line hint, brush/Tidy edges row and
  the `data-tools` groups (terrain palette with search, Recent row and folding groups; Height settings; objects;
  room key with the Room number tool). Clicking a palette still switches tool. Per-map settings (size, room
  height, indoors/outdoors, style) are in the Map settings dialog (`map-settings.js`, static markup in
  `index.html` so the ids stay stable).
- Header: title + Map settings on the left; then groups split by thin dividers (dropped on narrow screens):
  Undo/Redo | New ▾ (`src/ui/header-menu.js`: Blank map `#new-map`, From a template… `#open-template`, From a
  screenshot… `#screenshot-input`), Open, Save map | Export PNG (the one primary button). The 2D | 3D switch
  (`#view-switch`) sits on the stage, bottom right next to zoom, and stays visible in both views.
  Tests must select a tool (its shortcut) before clicking its options, open Map settings before its controls,
  and click `#new-menu` before `#new-map` / `#open-template`.
- Templates (New ▾ → From a template…, `src/ui/templates.js`): ready-made maps listed in `src/data/templates.js`, each a map file
  wrapped as `export default {...};` in `src/data/templates/` (Prettier skips that folder), loaded only when the
  dialog opens. Listed by element: Molten Chasm (fire), Tideheart Sanctum (water), Stormreach Spire (air), The Shattered Core (earth) and Redmourn Abbey (heart) (all but Molten Chasm started from scripts; Molten Chasm is a lava lake sunk a level, ringed by cooled lava: a channel from the lake (bridged by cobbles where the shore path crosses) feeds the lava ring around the shrine's altar, cooled-lava stepping stones at lava level cross from the altar's point to the east shore, the south-west hall is a forge with a lava trough, and the way in is a cobbled road from the top edge with braziers (the user didn't like the portal that was there); The Shattered Core is a 7-level cave in the `mine` style built around the hollow and the heart (the parts the user liked): an entrance at +10 ft, a sinkhole whose ledge spirals down one level per quarter (the shaft bottom is −10 ft), a crystal-lined geode tube, the hollow (rock-pillar islands on the ground level joined by bridges over a chasm: the cavern floor 15 ft down is mostly Pit, with a shore and a chest where the ledges and ramps down its west and south walls come out), a standing-stones cave of 5–15 ft spires, and the heart: a crater sunk one level with four pillars, ringed by rock spines, stairs in from east and west; Redmourn was then edited by hand; Stormreach is wind-eroded islands over nothing (open air down to the bottom level) joined by curved, wind-bent bridges that swirl in toward a summit at +50 ft; Tideheart is two floors over water (`below: "water"`) around a two-storey atrium: a pool at the bottom, a wide stair spiralling up its wall one level per quarter turn (flights at the compass points, the higher landings are slabs the lower corridors pass under) to a gallery ring, and an arcade under the gallery; the user tried a lift there and didn't like it; the abyss is open air down to the sea along the north, with a balcony below and the throne terrace above jutting into it, and a four-flight stairwell loops back down; Redmourn is outdoors: a walled courtyard on the ground, a 30 ft nave on +5 ft, and a three-flight stair up to a sanctum and galleries on +20 ft); descriptions read as a short generic adventure hook. Templates have no monsters or bosses (the user places those); pick each template's size to fit its design; walkways and bridges at least 3 squares wide so they read as connected.
  The old example map The Drowned Vault is not a template: it is `tests/fixtures/drowned-vault.json`, a
  multi-level map for tests. Template pictures use `overviewView` (`level-view.js`): the whole-map view from the highest level with a floor. Picking one asks Save/Discard/Cancel like New (`askBeforeReplacing`) and is one undo step.
- Save/Export use claude.ai's `downloads` capability when present, else a Blob download, else a dialog (`src/ui/downloads.js`).
- 2D drawing is cached (`src/ui/map-image.js`): the current level's view (`currentView()`) is painted once into an offscreen image (power-of-two
  scale, max 8192 px a side / 32 Mpx) and frames just copy it plus overlays. The "map" event repaints it all;
  brush strokes mid-drag call `invalidateSquares` to repaint only what they touched. Anything that changes the map
  without emitting "map" must invalidate it too, or the 2D view goes stale. Zoomed in past the image limit,
  `drawMap(..., area)` draws only the visible squares.

## Auto-build algorithm (`src/autobuild/classify-parchment.js`)
Modes: **Parchment** (`parchment`, auto-selected when the image median looks like parchment), Brightness (Otsu
cutoff, border-based invert guess), Colour (click a floor spot, RGB distance).
Image is resampled to 4×4 pixels per square. Parchment mode, tuned on the reference screenshot vs the user's hand-made map (see Evaluation data):
- Background = image medians of g/r, b/r, luminance (parchment dominates).
- Pixel floor score `max((g/r-bg)/.10, (b/r-bg)/.16, (L/bgL-1)/.35) * floorSensitivity` (default .8).
- Strong squares: ≥45% pixels score>1. Weak: ≥40% score>.45 and not dark. Hysteresis: weak regions kept only if
  they contain a strong square. "Main area only": drop floor regions <20% of the largest (removes title banners).
- Rim: one 4-neighbour growth step into squares with ≥30% pixels score>.3.
- Dark (lava/recess) squares: ≥40% pixels with g/r < bg - margin, 40<L<1.15·bgL; kept only within 2 squares of
  floor; become the "Dark areas are" terrain (default Lava).
- Cleanup: specks < minRegion removed, enclosed rock holes <6 squares filled.
- Tinted floors (opt-in, off by default): per-square g/r and b/r vs the median of floor squares; blue
  (db>.10, db>dg+.05), green (dg>.10, dg>db+.02), pink (dg<-.07, db>-.14); patches ≥6 squares become the chosen
  terrain. Off by default because map tints are often just area highlights (the truth map treats them as floor).
- Auto style (`style-picker.js`, on by default): the dominant special terrain (≥3% of open squares); otherwise the
  pre-build style. Picking a style by
  hand during auto-build turns it off; unticking restores the pre-build style.
Score on the test case: **95.52% square agreement** (old brightness method: 37.7%); nearly all mismatches lie on edges.
Tidy edges on that result changes 49 squares and gives 95.45%.

## Evaluation data
- `eval/rfc.webp` = reference parchment-map screenshot, `eval/truth.json` = user's hand-made 114×76 map (0 rock, 1 floor, 3 lava).
- `eval/algo6.py` = Python reference of the parchment-mode algorithm; `eval/algo.py:score()` gives accuracy + per-class
  recall/precision; `eval/viz.py` overlays errors on the screenshot.
- When the user supplies another screenshot + hand-made map, add it to eval/ and check params don't overfit one map.

## 3D view (`src/view3d/`)
- The 2D | 3D switch on the stage (`src/ui/view-switch.js`) swaps it to a WebGL canvas; `viewer.js` and three.js
  are only imported on first open. It's for exploring and editing, not export.
- Look: "slightly realistic" on purpose (the 2D map is the cartoony one). Procedural tileable textures
  (`textures.js` on `noise.js`: flagstones, planks, liquids, lava...; colour + bump + glow maps, no image files), PBR
  materials per terrain (`terrain-recipes.js`) tinted by the map style (`materials.js`), shadowed key light, flickering point lights from braziers,
  portals, candles and lava pools (fixed pool of 12 to avoid shader recompiles), a torch in walk mode.
- Geometry (`scene-builder.js` runs the builders; `world.js` has the block queries and one record per floor):
  `rock-geometry.js`, `floor-geometry.js` (+ `climb.js` stairs/ramps), `grid-lines.js`, `scatter.js`, `webs.js`,
  `object-placement.js`, `glow-lights.js`, `walking.js` (`groundAt`). 1 unit = 1 square = 5 ft = one level, map y = world z, level z spans heights
  z..z+1 (the viewer shifts the group down by `base`, so ground is world 0). Rock squares are cubes with faces where
  they meet open space (walls in rock material, cut tops, ceilings underneath); floors sit on the cube below.
  Liquids sink like a pool (the user found build-up unintuitive): the surface sits `LIQUID_DROP` under the floor
  around them and the basin goes `depth` (recipe) into the rock below (deep water 0.92, water 0.5, shallow 0.15;
  over open space only as deep as the slab), with stone basin walls and no liquid sides, so a patch reads as one
  pool and different liquids meet flush; walkers wade on the bed. Pits sink into the cube below
  (recipe `sink`, limited by the rock under them) with hollow walls. Grates (`see`) are alpha-cut bars (the height
  map is the alpha map) over a hollow, or straight over the level below. Web squares are plain floor with
  see-through cobweb sheets filling the space above them, up to the ceiling or 10 ft (`webs.js`; clicks pass through). Other floors over open space are slabs;
  open air over rock is plain floor; below level 0 is bedrock (`below: "rock"`), nothing (sky: rock on level 0 gets
  undersides), or a water/lava surface `SEA_DEPTH` under level 0 reaching far past the map (`addSea`); indoors adds a
  roof over the top level. Quads merge per
  material and the scene rebuilds on every "map" event and during brush strokes. Stairs/ramps are one fixed model:
  steps/slope from their own floor up one level toward their `up` side, whatever is around them (`climb.js`). Objects are primitive models in
  `objects3d.js` (parts in `model-parts.js`), turned by `objectPose`, then fitted to their headroom
  (`fitObject` in `object-placement.js`): pillars and low bars reach
  the ceiling, doors and secret doors get wall above them up to the lower of the ceiling and the walls beside
  them, anything too tall shrinks.
- `groundAt(px, pz, feet)`: per square, the floors you could stand on and the solid spans; it returns the highest
  floor at most one level above your feet with `BODY_HEIGHT` of clearance (so you step up 5 ft, climb stairs,
  fall down drops, and can't walk through ceilings). Over water/lava you can drop onto and walk on its surface;
  over sky there is no ground, so you stop at the edge.
- The viewer (`viewer.js`: renderer, frame loop, 3D bar) shares state through `viewer-state.js`; cameras in
  `camera-rig.js`, lights in `lighting.js`, editing marks in `overlay3d.js`, animation in `scene-animation.js`.
- Cameras: Orbit (right-drag turn, middle-drag pan, wheel zoom, WASD move) and Walk (first person, WASD, Shift runs).
  "Cut away above" (orbit default) hides everything above the current level; "Show all" (walk default) shows every
  level and the roof. Changing level glides the orbit camera; in walk mode the editor's level follows the walker.
  Point lights go to lights on and next to the current level.
- Editing (`input3d.js`) reuses `brushStrokeFor` / `clickActionFor` / `removeObjectAt` from `src/ui/tool-actions.js`, with normal undo.
  Edits always go to the current level, whatever is clicked (walking onto another level makes it current).
  Room numbers, labels and screenshot moving stay 2D-only.

## How the user plays
Exported PNGs go into D&D Beyond's VTT, which has no grid of its own: the map's grid lines are the play grid and the
user scales the image by hand. Fog of war, tokens and measuring are handled there, so don't build them here.

## Ideas not done yet
- A second screenshot + hand-made map in eval/.
