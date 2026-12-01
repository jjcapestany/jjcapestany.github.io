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
 *   below      what is below level 0: "rock", "sky", "water" or "lava" (BELOWS; missing = "rock")
 *   notes      { roomNumber: text }, shared by all levels
 *
 * serializeMap/deserializeMap copy this state as-is for undo; they are not the file format.
 * Reading squares of the current level: squares.js. Levels: levels.js.
 */
import { ROCK } from "../data/terrain.js";
import { DEFAULT_STYLE } from "../data/map-styles.js";
import { parseCellKey, terrainAt } from "./squares.js";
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
    below: "rock",
    notes: {},
  };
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
