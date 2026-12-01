/**
 * Levels: the map is a stack of 5 ft levels, like blocks in Minecraft. Every square of every level is
 *   ROCK     a solid 5 ft block,
 *   AIR      open space with no floor of its own (you see, and fall, down to the level below),
 *   other    open space whose floor is that terrain (the top of the block below, or a thin slab when
 *            there is nothing under it).
 * Below level 0 is the map's `below` (BELOWS): solid ground ("rock"), or nothing to stand on: empty
 * "sky", or a "water" or "lava" surface far below. Above the top level is rock ("indoors": the
 * ceiling) or open sky ("outdoors"). Both are set per map. Levels are only ever added by the user (addLevel).
 *
 * Storage: the level being edited lives in the map's top-level `cells`/`obj`, so the single-grid
 * editing code works on it unchanged; the other levels sit in `map.levels[i]` ({ cells, obj }) and
 * the current slot holds `{}`. `switchLevel` swaps them. Always go through layerOf()/cellAt().
 *
 * This module is the stack itself. Painting and the Height tool are in carving.js; how a level
 * looks from above (the 2D map) is in level-view.js.
 */
import { ROCK, AIR } from "../data/terrain.js";
import { ROOM_NUMBER } from "../data/objects.js";
import { cellKey, inBounds, parseCellKey } from "./squares.js";

export const FEET_PER_LEVEL = 5;
export const MAX_LEVELS = 16;
/** Room heights offered, in levels (5 ft each). */
export const ROOM_HEIGHTS = [1, 2, 3, 4, 6, 8];
export const DEFAULT_ROOM_HEIGHT = 2;
export const TOPS = ["indoors", "outdoors"];
/** What is below level 0: solid ground (the default, and every map before this setting), or open. */
export const BELOWS = ["rock", "sky", "water", "lava"];
/** The map's `below`, "rock" for maps (and undo snapshots) from before the setting. */
export const belowOf = (map) => (BELOWS.includes(map.below) ? map.below : "rock");
/** Largest number of squares across all levels (keeps saves and undo snapshots small enough). */
export const MAX_BLOCKS = 600000;

export const levelCount = (map) => map.levels.length;
export const isFloorTerrain = (terrain) => terrain !== ROCK && terrain !== AIR;

/** A level's data ({ cells, obj }): the map itself for the current level, else the stored layer. */
export const layerOf = (map, z) => (z === map.level ? map : map.levels[z]);

export const blankLayer = (width, height, fill = ROCK) => ({
  cells: new Array(width * height).fill(fill),
  obj: {},
});

/** What is above the top level: rock (a ceiling) indoors, open sky outdoors. */
const aboveTop = (map) => (map.top === "outdoors" ? AIR : ROCK);

/** The square at (x, y) on level z. Outside the map and below level 0 are rock (see belowOf for what is really under level 0). */
export function cellAt(map, x, y, z) {
  if (!inBounds(map, x, y) || z < 0) return ROCK;
  if (z >= map.levels.length) return aboveTop(map);
  return layerOf(map, z).cells[y * map.w + x];
}

/** Sets one square on a level (no carving). Rock squares can't hold objects. */
export function setCell(map, x, y, z, terrain) {
  if (!inBounds(map, x, y) || z < 0 || z >= map.levels.length) return;
  const layer = layerOf(map, z);
  layer.cells[y * map.w + x] = terrain;
  if (terrain === ROCK) delete layer.obj[cellKey(x, y)];
}

/** Height label of a level, e.g. "Ground", "+10 ft", "−5 ft". */
export function levelLabel(map, z = map.level) {
  const feet = (z - map.base) * FEET_PER_LEVEL;
  if (!feet) return "Ground";
  return `${feet > 0 ? "+" : "−"}${Math.abs(feet)} ft`;
}

/** "+5 ft" / "−10 ft" for a height difference in levels. */
export const formatRise = (levels) => `${levels > 0 ? "+" : "−"}${Math.abs(levels) * FEET_PER_LEVEL} ft`;

/* ---------- switching and adding levels ---------- */

function storeCurrent(map) {
  map.levels[map.level] = { cells: map.cells, obj: map.obj };
}

function loadLevel(map, z) {
  const layer = map.levels[z];
  map.cells = layer.cells;
  map.obj = layer.obj;
  map.levels[z] = {};
  map.level = z;
}

/** Makes level z the one being edited. */
export function switchLevel(map, z) {
  if (z === map.level || z < 0 || z >= map.levels.length) return false;
  storeCurrent(map);
  loadLevel(map, z);
  return true;
}

/** Most levels a map of this size can have (MAX_LEVELS, fewer for big maps: see MAX_BLOCKS). */
export const maxLevelsFor = (map) =>
  Math.max(1, Math.min(MAX_LEVELS, Math.floor(MAX_BLOCKS / (map.w * map.h))));

/**
 * Makes sure level z exists, adding levels of solid rock above or below as needed (the world is
 * rock you carve; the indoors/outdoors setting only covers what is beyond the top level).
 * Adding below shifts every index up: returns how far, so callers can adjust.
 * Only addLevel calls this: levels are never created as a side effect of an edit.
 */
export function ensureLevel(map, z) {
  if (z >= map.levels.length) {
    const add = Math.min(z, MAX_LEVELS - 1, maxLevelsFor(map) - 1) - map.levels.length + 1;
    for (let i = 0; i < add; i++) map.levels.push(blankLayer(map.w, map.h, ROCK));
    return 0;
  }
  if (z >= 0) return 0;
  const add = Math.min(-z, MAX_LEVELS - map.levels.length, maxLevelsFor(map) - map.levels.length);
  if (add <= 0) return 0;
  for (let i = 0; i < add; i++) map.levels.unshift(blankLayer(map.w, map.h, ROCK));
  map.level += add;
  map.base += add;
  return add;
}

/**
 * Adds a level on top of the stack (or under the bottom) and switches to it. A level under the
 * bottom is solid rock to carve. A level on top is all open air: you stand on the rock tops and look
 * down into the rooms below, and build up from there.
 */
export function addLevel(map, below = false) {
  if (map.levels.length >= maxLevelsFor(map)) return false;
  if (below) {
    ensureLevel(map, -1);
    switchLevel(map, 0);
  } else {
    const z = map.levels.length;
    ensureLevel(map, z);
    map.levels[z].cells.fill(AIR);
    switchLevel(map, z);
  }
  return true;
}

/** Deletes the current level; everything above it drops down by one level. */
export function removeLevel(map) {
  if (map.levels.length < 2) return false;
  const z = map.level;
  map.levels.splice(z, 1);
  if (z < map.base) map.base--;
  map.base = Math.max(0, Math.min(map.base, map.levels.length - 1));
  loadLevel(map, Math.min(z, map.levels.length - 1));
  return true;
}

/** Resizes the stored (not current) levels to the map's w x h, keeping the top-left corner. */
export function resizeStoredLevels(map, oldWidth, oldHeight) {
  const { w, h } = map;
  map.levels = map.levels.map((layer, z) => {
    if (z === map.level) return layer;
    const next = blankLayer(w, h, ROCK);
    for (let y = 0; y < Math.min(h, oldHeight); y++) {
      for (let x = 0; x < Math.min(w, oldWidth); x++) next.cells[y * w + x] = layer.cells[y * oldWidth + x];
    }
    for (const key in layer.obj) {
      const { x, y } = parseCellKey(key);
      if (x < w && y < h) next.obj[key] = layer.obj[key];
    }
    return next;
  });
}

/* ---------- counting across levels ---------- */

/** Room numbers placed on any level, sorted (rooms are numbered across the whole dungeon). */
export function roomNumbers(map) {
  const numbers = new Set();
  map.levels.forEach((_, z) => {
    for (const item of Object.values(layerOf(map, z).obj)) if (item.t === ROOM_NUMBER) numbers.add(item.n);
  });
  return [...numbers].sort((a, b) => a - b);
}

/** Squares of level z that are not rock: floors and open air (for the level list). */
export function openSquares(map, z) {
  return layerOf(map, z).cells.reduce((n, terrain) => n + (terrain !== ROCK), 0);
}

/** Squares of level z with a floor of their own (not rock, not open air). */
export function floorSquares(map, z) {
  return layerOf(map, z).cells.reduce((n, terrain) => n + isFloorTerrain(terrain), 0);
}
