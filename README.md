# Dungeon Map Maker

A single-file web app for making grid-based D&D battle maps (1 square = 5 ft), with an auto-build mode
that turns a World of Warcraft dungeon map screenshot into a grid map.

Open `index.html` in a browser. No build step, no dependencies. See `CLAUDE.md` for how the code is laid out.

- `eval/`: reference screenshot, hand-made ground truth, and a Python version of the auto-build algorithm.
- `tests/browser_test.py`: runs the page in headless Chromium and scores auto-build against the ground truth.
