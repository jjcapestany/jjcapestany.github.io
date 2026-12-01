/**
 * What a level looks like from above: the 2D editor shows one level as a cutaway at room height.
 * Floors on this level, lower floors seen through open air (sunken, drawn with cliff ticks), and
 * ledges lower than the room height (raised). Anything taller is wall.
 *
 * levelView() returns that as a flat map in the old single-grid shape (cells, elev, obj), so the
 * 2D renderer (src/render/) and object orientation (orientation.js) work on it unchanged.
 */
import { ROCK, AIR, FLOOR, LAVA } from "../data/terrain.js";
import { cellKey, inBounds } from "./squares.js";
import { FEET_PER_LEVEL, belowOf, cellAt, isFloorTerrain, layerOf, levelCount } from "./levels.js";

/** Deep water: what a map over water shows at the bottom. */
const DEEP_WATER = 6;
/** The terrain shown at the bottom of open air for each `below` (sky shows nothing). */
const BOTTOM_TERRAIN = { rock: FLOOR, water: DEEP_WATER, lava: LAVA };

/**
 * What is seen at the bottom of open air on level 0, from level z. Over rock it is plain floor (the
 * top of the ground). Otherwise it is `beyond` the map, not a floor of it: a water or lava surface
 * far below, or empty sky (terrain ROCK, `sky`: drawn as background, nothing to stand on).
 */
function bottomSurface(map, z) {
  const below = belowOf(map);
  if (below === "rock") return { terrain: FLOOR, level: 0, rise: -z };
  if (below === "sky") return { terrain: ROCK, level: 0, rise: 0, beyond: true, sky: true };
  return { terrain: BOTTOM_TERRAIN[below], level: 0, rise: -z, beyond: true };
}

/**
 * The surface seen at (x, y) from level z, looking down from the room height:
 *   { terrain, level, rise }  rise = surface level - z (negative: a drop; positive: a ledge)
 * terrain is ROCK for walls. Open air over rock reads as plain floor (the top of the rock).
 * `beyond: true` marks what is below the map (see bottomSurface): seen, but not a floor to edit.
 */
export function surfaceAt(map, x, y, z) {
  const here = cellAt(map, x, y, z);
  if (isFloorTerrain(here)) return { terrain: here, level: z, rise: 0 };
  if (here === AIR) return surfaceBelow(map, x, y, z);
  if (!inBounds(map, x, y)) return { terrain: ROCK, level: z, rise: 0 };
  return ledgeOn(map, x, y, z);
}

/** Looking down through open air at (x, y, z): the first floor, the top of the rock, or the bottom. */
function surfaceBelow(map, x, y, z) {
  for (let k = 1; ; k++) {
    if (z - k < 0) return bottomSurface(map, z);
    const below = cellAt(map, x, y, z - k);
    if (below === AIR) continue;
    if (below === ROCK) return { terrain: FLOOR, level: z - k + 1, rise: 1 - k };
    return { terrain: below, level: z - k, rise: -k };
  }
}

/** Rock at (x, y, z): a ledge if a floor sits on it within the room height, else wall. */
function ledgeOn(map, x, y, z) {
  for (let k = 1; k < map.roomHeight && z + k < map.levels.length; k++) {
    const above = cellAt(map, x, y, z + k);
    if (above === ROCK) continue;
    return { terrain: isFloorTerrain(above) ? above : FLOOR, level: z + k, rise: k };
  }
  return { terrain: ROCK, level: z, rise: 0 };
}

/** Whether a surface is a floor of the map (something you can stand on, edit or raise). */
export const isGround = (surface) => surface.terrain !== ROCK && !surface.beyond;

/** Whether (x, y) has something to stand on at the current level (a floor, or open air over rock). */
export const hasFloorHere = (map, x, y) => {
  const surface = surfaceAt(map, x, y, map.level);
  return isGround(surface) && surface.rise === 0;
};

/** Shows `surface` at square i of a flat view: its terrain, its rise, and the object on it. */
function showSurface(map, flat, x, y, surface) {
  const i = y * map.w + x;
  const key = cellKey(x, y);
  flat.cells[i] = surface.terrain;
  flat.elev[i] = surface.terrain === ROCK ? 0 : surface.rise;
  flat.sky[i] = surface.sky ? 1 : 0;
  delete flat.obj[key];
  const item = !surface.sky && layerOf(map, surface.level).obj[key];
  if (item) flat.obj[key] = item;
}

/**
 * Level z drawn as a flat map in the old single-grid shape: cells = the terrain seen, elev = its
 * rise in levels, obj = the objects on what is seen. The 2D renderer and object orientation work
 * on this unchanged (elevStep 5: one level is one block). sky = 1 where empty sky is seen (cells
 * hold ROCK there, so it walls floors in; the renderer paints it as background, not rock).
 */
export function levelView(map, z = map.level) {
  const n = map.w * map.h;
  const flat = {
    title: map.title,
    w: map.w,
    h: map.h,
    style: map.style,
    cells: new Array(n),
    elev: new Array(n),
    sky: new Uint8Array(n),
    elevStep: FEET_PER_LEVEL,
    obj: {},
    notes: map.notes,
    level: z,
  };
  for (let y = 0; y < map.h; y++) {
    for (let x = 0; x < map.w; x++) showSurface(map, flat, x, y, surfaceAt(map, x, y, z));
  }
  return flat;
}

/**
 * The highest floor in column (x, y) on any level, as a surface (or rock when there is none).
 * Open air over rock counts as a floor (the top of the rock); open air at the bottom shows what is
 * below the map only when `withBottom`.
 */
function topSurface(map, x, y, z, withBottom) {
  for (let k = levelCount(map) - 1; k >= 0; k--) {
    const cell = cellAt(map, x, y, k);
    if (isFloorTerrain(cell)) return { terrain: cell, level: k, rise: k - z };
    if (cell !== AIR) continue;
    if (k > 0 && cellAt(map, x, y, k - 1) === ROCK) return { terrain: FLOOR, level: k, rise: k - z };
    if (k === 0 && withBottom) return bottomSurface(map, z);
  }
  return { terrain: ROCK, level: z, rise: 0 };
}

/**
 * Every level at once, seen from level z (for "Whole map" exports): each square shows what level
 * z sees there (levelView). Where that is rock, or what is below the map (sky, water or lava), it
 * shows the highest floor in the column on any level instead, when there is one.
 * Same flat shape as levelView; elev is still the rise from level z, so cliffs read as usual.
 */
export function wholeMapView(map, z = map.level) {
  const flat = levelView(map, z);
  for (let y = 0; y < map.h; y++) {
    for (let x = 0; x < map.w; x++) {
      const seen = surfaceAt(map, x, y, z);
      if (seen.terrain !== ROCK && !seen.beyond) continue;
      const surface = topSurface(map, x, y, z, !seen.beyond);
      if (surface.terrain !== ROCK) showSurface(map, flat, x, y, surface);
    }
  }
  return flat;
}

/** The whole map seen from above (template pictures): the whole-map view from the highest level with a floor. */
export function overviewView(map) {
  let top = levelCount(map) - 1;
  while (top > 0 && !layerOf(map, top).cells.some(isFloorTerrain)) top--;
  return wholeMapView(map, top);
}
