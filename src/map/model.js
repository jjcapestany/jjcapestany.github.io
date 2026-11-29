/**
 * The map data model, as the editor holds it (the saved file format is in map-file.js):
 *   title      string
 *   w, h       size in squares
 *   style      key into MAP_STYLES
 *   levels     the stack of 5 ft levels, bottom first: [{ cells, obj }] (see src/map/levels.js); the
 *              slot of the level being edited is {} and its data is in cells/obj below
 *   level      index of the level being edited
 *   cells      w*h terrain indexes of that level, row by row (0 = rock, AIR = no floor)
 *   obj        that level's objects: { "x,y": { t: objectKey, r: quarterTurns } | { t: "num", n } | { t: "text", text } }
 *   base       index of the ground level (heights are shown relative to it)
 *   roomHeight levels of open space carved above a painted floor (ROOM_HEIGHTS)
 *   top        what is above the top level: "indoors" (rock ceiling) or "outdoors" (sky)
 *   notes      { roomNumber: text }, shared by all levels
 *
 * serializeMap/deserializeMap copy this state as-is for undo; they are not the file format.
 */
import { ROCK } from "../data/terrain.js";
import { DEFAULT_STYLE } from "../data/map-styles.js";
import { DEFAULT_ROOM_HEIGHT, blankLayer, maxLevelsFor, resizeStoredLevels } from "./levels.js";

export const DEFAULT_TITLE = "Untitled dungeon";

/** A map of solid rock: a ground level and one level of headroom above it. */
export function createBlankMap(width, height) {
  return {
    title: DEFAULT_TITLE,
    w: width,
    h: height,
    style: DEFAULT_STYLE,
    levels: [{}, blankLayer(width, height)],
    level: 0,
    cells: new Array(width * height).fill(ROCK),
    obj: {},
    base: 0,
    roomHeight: DEFAULT_ROOM_HEIGHT,
    top: "indoors",
    notes: {},
  };
}

export const cellKey = (x, y) => `${x},${y}`;

export function parseCellKey(key) {
  const [x, y] = key.split(",").map(Number);
  return { x, y };
}

export const inBounds = (map, x, y) => x >= 0 && y >= 0 && x < map.w && y < map.h;

/** Terrain at a square of the current level (or of a flat level view); outside the map is rock. */
export const terrainAt = (map, x, y) => (inBounds(map, x, y) ? map.cells[y * map.w + x] : ROCK);

export const isOpen = (map, x, y) => terrainAt(map, x, y) !== ROCK;

/** Rise of an open square in a flat level view (see levelView); 0 for rock and outside. */
export const elevationAt = (map, x, y) => (map.elev && isOpen(map, x, y) ? map.elev[y * map.w + x] : 0);

/** Sets terrain on the current level without carving (use paintSquare for edits). */
export function setTerrain(map, x, y, terrain) {
  if (!inBounds(map, x, y)) return;
  map.cells[y * map.w + x] = terrain;
  if (terrain === ROCK) delete map.obj[cellKey(x, y)];
}

export const serializeMap = (map) => JSON.stringify(map);
export const deserializeMap = (json) => JSON.parse(json);

/** Returns a copy of the map resized to width x height (every level), keeping the top-left corner. */
export function resizeMap(map, width, height) {
  const cells = new Array(width * height).fill(ROCK);
  for (let y = 0; y < Math.min(height, map.h); y++) {
    for (let x = 0; x < Math.min(width, map.w); x++) cells[y * width + x] = terrainAt(map, x, y);
  }
  const obj = {};
  for (const key in map.obj) {
    const { x, y } = parseCellKey(key);
    if (x < width && y < height) obj[key] = map.obj[key];
  }
  const resized = { ...map, w: width, h: height, cells, obj, levels: [...map.levels] };
  resizeStoredLevels(resized, map.w, map.h);
  // Bigger maps allow fewer levels; drop the top ones that no longer fit.
  while (resized.levels.length > maxLevelsFor(resized) && resized.level < resized.levels.length - 1)
    resized.levels.pop();
  return resized;
}

/** A safe file name (without extension) from the map title. */
export const mapFileName = (map) => (map.title.replace(/[^\w\- ]+/g, "").trim() || "dungeon").slice(0, 60);
