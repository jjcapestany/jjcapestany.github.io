/**
 * The map data model.
 *
 * A map is a plain JSON-serialisable object (this is also the saved file format):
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
 *   sample     true for the built-in example map
 *
 * The short property names are kept for compatibility with saved maps. Maps saved before levels
 * (cells + per-square elev/elevStep) are converted to levels at their true heights when loaded.
 */
import { MAP_SIZE, MAX_TITLE_LENGTH, MAX_LABEL_LENGTH, MAX_NOTE_LENGTH } from "../constants.js";
import { TERRAINS, ROCK, WATER } from "../data/terrain.js";
import { MAP_STYLES, DEFAULT_STYLE } from "../data/map-styles.js";
import { OBJECT_LABELS, ROOM_NUMBER, TEXT_LABEL } from "../data/objects.js";
import { userTurns } from "./orientation.js";
import {
  ROOM_HEIGHTS,
  DEFAULT_ROOM_HEIGHT,
  TOPS,
  MAX_LEVELS,
  blankLayer,
  maxLevelsFor,
  resizeStoredLevels,
  levelsFromFlat,
} from "./levels.js";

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

/** Validates terrain indexes (retired hidden terrain becomes water). */
function cleanCells(cells) {
  return cells.map((value) => {
    const terrain = value | 0;
    if (terrain < 0 || terrain >= TERRAINS.length) return ROCK;
    return TERRAINS[terrain].hidden ? WATER : terrain;
  });
}

/** Validates objects: known types only, text length-limited. */
function cleanObjects(data, width, height) {
  const obj = {};
  if (!data || typeof data !== "object") return obj;
  for (const key in data) {
    const item = data[key];
    if (!/^\d+,\d+$/.test(key) || !item) continue;
    const { x, y } = parseCellKey(key);
    if (x >= width || y >= height) continue;
    if (item.t === ROOM_NUMBER) {
      const number = item.n | 0;
      if (number > 0) obj[key] = { t: ROOM_NUMBER, n: number };
    } else if (item.t === TEXT_LABEL) {
      const text = String(item.text || "").slice(0, MAX_LABEL_LENGTH);
      if (text) obj[key] = { t: TEXT_LABEL, text };
    } else if (Object.hasOwn(OBJECT_LABELS, item.t)) {
      obj[key] = { t: item.t, r: userTurns(item) };
    }
  }
  return obj;
}

/**
 * Validates data loaded from a file or storage (treat it as untrusted) and returns a clean map,
 * or null if it isn't a map. Unknown objects are dropped, text is length-limited, retired terrain
 * (hidden entries) is converted to water, and maps from before levels are converted.
 */
export function sanitizeMap(data) {
  if (!data || typeof data !== "object") return null;
  const width = data.w | 0;
  const height = data.h | 0;
  const validSize = (n) => n >= MAP_SIZE.min && n <= MAP_SIZE.max;
  if (!validSize(width) || !validSize(height)) return null;
  const size = width * height;
  if (!Array.isArray(data.cells) || data.cells.length !== size) return null;

  const map = createBlankMap(width, height);
  map.title = String(data.title || DEFAULT_TITLE).slice(0, MAX_TITLE_LENGTH);
  map.style = Object.hasOwn(MAP_STYLES, data.style) ? data.style : DEFAULT_STYLE;
  if (TOPS.includes(data.top)) map.top = data.top;

  const cells = cleanCells(data.cells);
  const obj = cleanObjects(data.obj, width, height);
  const limit = Math.min(MAX_LEVELS, maxLevelsFor(map));
  if (Array.isArray(data.levels) && data.levels.length > 0) {
    const count = Math.min(limit, data.levels.length);
    const current = Math.max(0, Math.min(count - 1, data.level | 0));
    map.levels = Array.from({ length: count }, (_, z) => {
      if (z === current) return {};
      const layer = data.levels[z];
      const valid = layer && Array.isArray(layer.cells) && layer.cells.length === size;
      return valid
        ? { cells: cleanCells(layer.cells), obj: cleanObjects(layer.obj, width, height) }
        : blankLayer(width, height);
    });
    map.level = current;
    map.cells = cells;
    map.obj = obj;
    map.base = Math.max(0, Math.min(count - 1, data.base | 0));
    if (ROOM_HEIGHTS.includes(data.roomHeight)) map.roomHeight = data.roomHeight;
  } else {
    // A map from before levels: elevation becomes stacked blocks at the true height.
    const elev = Array.isArray(data.elev) && data.elev.length === size ? data.elev : null;
    const step = data.elevStep === 5 ? 5 : 10;
    const clean = elev && elev.map((value) => Math.max(-2, Math.min(3, value | 0)));
    const { layers, base, roomHeight } = levelsFromFlat(cells, clean, step, width, height, obj);
    const kept = layers.slice(0, limit);
    map.base = Math.min(base, kept.length - 1);
    map.roomHeight = roomHeight;
    map.levels = kept;
    map.level = map.base;
    map.cells = kept[map.base].cells;
    map.obj = kept[map.base].obj;
    map.levels[map.base] = {};
  }

  if (data.notes && typeof data.notes === "object") {
    for (const room in data.notes) {
      if (/^\d+$/.test(room)) map.notes[room] = String(data.notes[room]).slice(0, MAX_NOTE_LENGTH);
    }
  }

  if (data.sample) map.sample = true;
  return map;
}

/** A safe file name (without extension) from the map title. */
export const mapFileName = (map) => (map.title.replace(/[^\w\- ]+/g, "").trim() || "dungeon").slice(0, 60);
