/**
 * Addressing the squares of one flat w×h grid: the level being edited (the map's own `cells`/`obj`)
 * or a level view (levelView in level-view.js), which has the same shape plus `elev`.
 * Squares are stored row by row; objects are keyed by "x,y".
 */
import { ROCK } from "../data/terrain.js";

export const cellKey = (x, y) => `${x},${y}`;

export function parseCellKey(key) {
  const [x, y] = key.split(",").map(Number);
  return { x, y };
}

export const inBounds = (grid, x, y) => x >= 0 && y >= 0 && x < grid.w && y < grid.h;

/** Terrain at a square; outside the grid is rock. */
export const terrainAt = (grid, x, y) => (inBounds(grid, x, y) ? grid.cells[y * grid.w + x] : ROCK);

export const isOpen = (grid, x, y) => terrainAt(grid, x, y) !== ROCK;

/** Rise of an open square in a level view, in levels; 0 for rock, outside, or a grid without `elev`. */
export const elevationAt = (grid, x, y) => (grid.elev && isOpen(grid, x, y) ? grid.elev[y * grid.w + x] : 0);
