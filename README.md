# Griddlemaps

A web app for making grid-based D&D battle maps (1 square = 5 ft), with an auto-build mode that turns a
dungeon map screenshot into a grid map, Minecraft-style 5 ft levels, and a 3D view for exploring and
editing the map.

Live at https://isthisagrilledcheese.com

## Develop

```sh
npm install
npm run dev      # http://localhost:5173
npm run lint
npm run format
```

The app is plain ES modules with no build step, so it needs to be served over HTTP (opening `index.html`
from disk won't load the modules). Pushing to `main` deploys to GitHub Pages.

## Layout

- `index.html`, `styles.css`, `src/main.js`: page, styles and entry point.
- `src/map`, `src/render`, `src/autobuild`: map logic, canvas drawing and screenshot recognition (no DOM).
- `src/app`, `src/ui`: editor state, undo, storage and the user interface.
- `src/view3d`: the 3D view (three.js, vendored in `vendor/three`, loaded only when the 3D view opens):
  `scene-builder.js` turns the levels into meshes, `viewer.js` shows and edits them.
- `eval/`: reference screenshot, hand-made ground truth, and a Python version of the auto-build algorithm.
- `tests/`: Playwright browser tests (`python tests/browser_test.py`, `features_test.py`, `download_test.py`,
  `templates_test.py`, `changelog_test.py`, `view3d_test.py`, `levels_test.py`).

See `CLAUDE.md` for details, including the rules that keep saved maps loading.
