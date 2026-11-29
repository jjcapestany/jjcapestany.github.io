/**
 * Levels: the map is a stack of 5 ft levels, like blocks in Minecraft. Every square of every level is
 *   ROCK     a solid 5 ft block,
 *   AIR      open space with no floor of its own (you see, and fall, down to the level below),
 *   other    open space whose floor is that terrain (the top of the block below, or a thin slab when
 *            there is nothing under it).
 * Below level 0 is solid ground. Above the top level is rock ("indoors": the ceiling) or open sky
 * ("outdoors"), set per map.
 *
 * The world starts as rock that you carve: painting a floor opens up `roomHeight` levels of space
 * above it (within the levels that exist), so rooms get ceilings and walls without drawing them;
 * erasing fills that space back in. Edits only change the level being edited (plus that headroom),
 * and levels are only ever added by the user (addLevel).
 *
 * Storage: the level being edited lives in the map's top-level `cells`/`obj`, so the single-grid
 * editing code works on it unchanged; the other levels sit in `map.levels[i]` ({ cells, obj }) and
 * the current slot holds `{}`. `switchLevel` swaps them. Always go through layerOf()/cellAt().
 *
 * The 2D editor shows one level as a cutaway (levelView): floors on this level, lower floors seen
 * through open air (sunken, with cliff ticks), and ledges lower than the room height (raised).
 */
import { ROCK, AIR, FLOOR } from "../data/terrain.js";
import { ROOM_NUMBER } from "../data/objects.js";

export const FEET_PER_LEVEL = 5;
export const MAX_LEVELS = 16;
/** Room heights offered, in levels (5 ft each). */
export const ROOM_HEIGHTS = [1, 2, 3, 4, 6, 8];
export const DEFAULT_ROOM_HEIGHT = 2;
export const TOPS = ["indoors", "outdoors"];
/** Largest number of squares across all levels (keeps saves and undo snapshots small enough). */
export const MAX_BLOCKS = 600000;

export const levelCount = (map) => map.levels.length;
export const isFloorTerrain = (terrain) => terrain !== ROCK && terrain !== AIR;
const key = (x, y) => `${x},${y}`;
const inside = (map, x, y) => x >= 0 && y >= 0 && x < map.w && y < map.h;

/** A level's data ({ cells, obj }): the map itself for the current level, else the stored layer. */
export const layerOf = (map, z) => (z === map.level ? map : map.levels[z]);

export const blankLayer = (width, height, fill = ROCK) => ({
  cells: new Array(width * height).fill(fill),
  obj: {},
});

/** What is above the top level: rock (a ceiling) indoors, open sky outdoors. */
const aboveTop = (map) => (map.top === "outdoors" ? AIR : ROCK);

/** The square at (x, y) on level z. Outside the map is rock; below level 0 is solid ground. */
export function cellAt(map, x, y, z) {
  if (!inside(map, x, y) || z < 0) return ROCK;
  if (z >= map.levels.length) return aboveTop(map);
  return layerOf(map, z).cells[y * map.w + x];
}

/** Sets one square on a level (no carving). Rock squares can't hold objects. */
export function setCell(map, x, y, z, terrain) {
  if (!inside(map, x, y) || z < 0 || z >= map.levels.length) return;
  const layer = layerOf(map, z);
  layer.cells[y * map.w + x] = terrain;
  if (terrain === ROCK) delete layer.obj[key(x, y)];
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

/**
 * Makes sure level z exists, adding levels of solid rock above or below as needed (the world is
 * rock you carve; the indoors/outdoors setting only covers what is beyond the top level). Adding below shifts every index up: returns how far, so callers can adjust.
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

export const maxLevelsFor = (map) =>
  Math.max(1, Math.min(MAX_LEVELS, Math.floor(MAX_BLOCKS / (map.w * map.h))));

/** Adds a level on top of the stack (or under the bottom) and switches to it. */
export function addLevel(map, below = false) {
  if (map.levels.length >= maxLevelsFor(map)) return false;
  if (below) {
    ensureLevel(map, -1);
    switchLevel(map, 0);
  } else {
    ensureLevel(map, map.levels.length);
    switchLevel(map, map.levels.length - 1);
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
    for (const k in layer.obj) {
      const [x, y] = k.split(",").map(Number);
      if (x < w && y < h) next.obj[k] = layer.obj[k];
    }
    return next;
  });
}

/* ---------- carving ---------- */

/**
 * Opens up the room height above a floor at (x, y, z): rock becomes open air, up to any floor above
 * or the top level (it never adds levels).
 */
export function carveAbove(map, x, y, z) {
  for (let k = 1; k < map.roomHeight && z + k < map.levels.length; k++) {
    const above = cellAt(map, x, y, z + k);
    if (isFloorTerrain(above)) return;
    if (above === ROCK) setCell(map, x, y, z + k, AIR);
  }
}

/** Fills the open air above (x, y, z) back with rock, up to the room height or the first floor. */
export function refillAbove(map, x, y, z) {
  for (let k = 1; k < map.roomHeight && z + k < map.levels.length; k++) {
    if (cellAt(map, x, y, z + k) !== AIR) return;
    setCell(map, x, y, z + k, ROCK);
  }
}

/* ---------- what a level looks like from above ---------- */

/**
 * The surface seen at (x, y) from level z, looking down from the room height:
 *   { terrain, level, rise }  rise = surface level - z (negative: a drop; positive: a ledge)
 * terrain is ROCK for walls. Open air over rock reads as plain floor (the top of the rock).
 */
export function surfaceAt(map, x, y, z) {
  const here = cellAt(map, x, y, z);
  if (isFloorTerrain(here)) return { terrain: here, level: z, rise: 0 };
  if (here === AIR) {
    for (let k = 1; ; k++) {
      const below = cellAt(map, x, y, z - k);
      if (below === AIR) continue;
      if (below === ROCK) return { terrain: FLOOR, level: z - k + 1, rise: 1 - k };
      return { terrain: below, level: z - k, rise: -k };
    }
  }
  if (!inside(map, x, y)) return { terrain: ROCK, level: z, rise: 0 };
  // Rock: a ledge if a floor sits on it within the room height.
  for (let k = 1; k < map.roomHeight && z + k < map.levels.length; k++) {
    const above = cellAt(map, x, y, z + k);
    if (above === ROCK) continue;
    return { terrain: isFloorTerrain(above) ? above : FLOOR, level: z + k, rise: k };
  }
  return { terrain: ROCK, level: z, rise: 0 };
}

/** The level whose objects show at (x, y) when viewing level z: the surface's, or z on rock. */
export const objectLevelAt = (map, x, y, z) => surfaceAt(map, x, y, z).level;

/**
 * Level z drawn as a flat map in the old single-grid shape: cells = the terrain seen, elev = its
 * rise in levels, obj = the objects on what is seen. The 2D renderer and object orientation work
 * on this unchanged (elevStep 5: one level is one block).
 */
export function levelView(map, z = map.level) {
  const n = map.w * map.h;
  const cells = new Array(n);
  const elev = new Array(n);
  const obj = {};
  for (let y = 0; y < map.h; y++) {
    for (let x = 0; x < map.w; x++) {
      const i = y * map.w + x;
      const surface = surfaceAt(map, x, y, z);
      cells[i] = surface.terrain;
      elev[i] = surface.terrain === ROCK ? 0 : surface.rise;
      const item = layerOf(map, surface.level).obj[key(x, y)];
      if (item) obj[key(x, y)] = item;
    }
  }
  return {
    title: map.title,
    w: map.w,
    h: map.h,
    style: map.style,
    cells,
    elev,
    elevStep: FEET_PER_LEVEL,
    obj,
    notes: map.notes,
    level: z,
  };
}

/** The highest floor in column (x, y) on any level, as a surface (or rock when there is none). */
function topSurface(map, x, y, z) {
  for (let k = levelCount(map) - 1; k >= 0; k--) {
    const cell = cellAt(map, x, y, k);
    if (isFloorTerrain(cell)) return { terrain: cell, level: k, rise: k - z };
    if (cell === AIR && (k === 0 || cellAt(map, x, y, k - 1) === ROCK))
      return { terrain: FLOOR, level: k, rise: k - z };
  }
  return { terrain: ROCK, level: z, rise: 0 };
}

/**
 * Every level at once, seen from level z (for "Whole map" exports): each square shows what level
 * z sees there (levelView), or where that is rock, the highest floor in the column on any level.
 * Same flat shape as levelView; elev is still the rise from level z, so cliffs read as usual.
 */
export function wholeMapView(map, z = map.level) {
  const flat = levelView(map, z);
  for (let y = 0; y < map.h; y++) {
    for (let x = 0; x < map.w; x++) {
      const i = y * map.w + x;
      if (flat.cells[i] !== ROCK) continue;
      const surface = topSurface(map, x, y, z);
      if (surface.terrain === ROCK) continue;
      flat.cells[i] = surface.terrain;
      flat.elev[i] = surface.rise;
      const item = layerOf(map, surface.level).obj[key(x, y)];
      if (item) flat.obj[key(x, y)] = item;
    }
  }
  return flat;
}

/* ---------- editing the current level ---------- */

/**
 * Paints one square of the current level, Minecraft style. Only this level changes (plus the
 * headroom carved above a new room square, or refilled above an erased one):
 *  - a floor terrain on rock digs the square out; on open air it makes a floor here (a bridge or
 *    a filled-in drop); on a floor it repaints it,
 *  - rock fills the square,
 *  - open air removes this level's floor (or opens the rock), dropping to whatever is below.
 */
export function paintSquare(map, x, y, terrain) {
  if (!inside(map, x, y)) return;
  const z = map.level;
  const here = cellAt(map, x, y, z);
  if (here === terrain) return;
  if (terrain === ROCK) {
    setCell(map, x, y, z, ROCK);
    refillAbove(map, x, y, z);
    return;
  }
  if (terrain === AIR) delete layerOf(map, z).obj[key(x, y)];
  setCell(map, x, y, z, terrain);
  if (here === ROCK) carveAbove(map, x, y, z);
}

/** Whether (x, y) has something to stand on at the current level (a floor, or open air over rock). */
export const hasFloorHere = (map, x, y) => {
  const surface = surfaceAt(map, x, y, map.level);
  return surface.terrain !== ROCK && surface.rise === 0;
};

/**
 * Height tool: moves the floor seen at (x, y) to `rise` levels above (or below) the current level,
 * keeping its terrain and object. Either the floor or where it goes must be on the current level.
 * Raising fills the space under it with rock; lowering opens the levels above it. Walls are left
 * alone, and it never adds levels. Returns "moved", "same" or "no-level" (the target doesn't exist).
 */
export function setSurfaceRise(map, x, y, rise) {
  if (!inside(map, x, y)) return "same";
  const z = map.level;
  const surface = surfaceAt(map, x, y, z);
  if (surface.terrain === ROCK || surface.rise === rise) return "same";
  if (surface.rise !== 0 && rise !== 0) return "same";
  const from = surface.level;
  const target = z + rise;
  if (target < 0 || target >= map.levels.length) return "no-level";
  const terrain = surface.terrain;
  const item = layerOf(map, from).obj[key(x, y)];
  delete layerOf(map, from).obj[key(x, y)];
  // Solid from the lower of the old floor and the new one, up to just under the new floor.
  for (let level = Math.min(from, target); level < target; level++) setCell(map, x, y, level, ROCK);
  setCell(map, x, y, target, terrain);
  for (let level = target + 1; level <= Math.max(z, from); level++) setCell(map, x, y, level, AIR);
  carveAbove(map, x, y, target);
  if (item) layerOf(map, target).obj[key(x, y)] = item;
  return "moved";
}

/* ---------- rooms across levels ---------- */

/** Room numbers placed on any level, sorted (rooms are numbered across the whole dungeon). */
export function roomNumbers(map) {
  const numbers = new Set();
  map.levels.forEach((_, z) => {
    for (const item of Object.values(layerOf(map, z).obj)) if (item.t === ROOM_NUMBER) numbers.add(item.n);
  });
  return [...numbers].sort((a, b) => a - b);
}

/** Open squares on a level that have a floor (for the level list). */
/** Squares of level z that are not rock: floors and open air. */
export function openSquares(map, z) {
  return layerOf(map, z).cells.reduce((n, terrain) => n + (terrain !== ROCK), 0);
}

export function floorSquares(map, z) {
  return layerOf(map, z).cells.reduce((n, terrain) => n + isFloorTerrain(terrain), 0);
}

/* ---------- old maps ---------- */

/**
 * Turns a map saved before levels (one grid with per-square elevation in elevStep-ft steps) into
 * levels at the true heights: each open square's floor sits on rock at its height, with open air
 * above it up to a shared ceiling. The room height grows so raised areas still show on the ground.
 */
export function levelsFromFlat(cells, elev, elevStep, w, h, obj) {
  const perLevel = elevStep === 10 ? 2 : 1;
  const rises = cells.map((terrain, i) => (terrain === ROCK ? 0 : (elev?.[i] | 0) * perLevel));
  const lowest = Math.min(0, ...rises);
  const highest = Math.max(0, ...rises);
  const roomHeight = ROOM_HEIGHTS.find((height) => height > highest) ?? ROOM_HEIGHTS.at(-1);
  const base = -lowest;
  const count = Math.max(2, Math.min(MAX_LEVELS, base + highest + Math.max(roomHeight, DEFAULT_ROOM_HEIGHT)));
  const layers = Array.from({ length: count }, () => blankLayer(w, h, ROCK));
  cells.forEach((terrain, i) => {
    if (terrain === ROCK) return;
    const floor = Math.min(count - 1, base + rises[i]);
    layers[floor].cells[i] = terrain;
    for (let z = floor + 1; z < count; z++) layers[z].cells[i] = AIR;
  });
  for (const k in obj) {
    const [x, y] = k.split(",").map(Number);
    const i = y * w + x;
    const level = i < cells.length && cells[i] !== ROCK ? Math.min(count - 1, base + rises[i]) : base;
    layers[level].obj[k] = obj[k];
  }
  return { layers, base, roomHeight };
}
