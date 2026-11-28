/**
 * The map data model.
 *
 * A map is a plain JSON-serialisable object (this is also the saved file format):
 *   title    string
 *   w, h     size in squares
 *   style    key into MAP_STYLES
 *   cells    w*h terrain indexes, row by row (0 = rock)
 *   elev     w*h elevation levels, row by row (0 = ground; ELEVATION.min..max); only open squares use it
 *   elevStep feet per elevation level (5 or 10)
 *   obj      { "x,y": { t: objectKey, r: quarterTurns } | { t: "num", n } | { t: "text", text } }
 *   notes    { roomNumber: text }
 *   sample   true for the built-in example map
 *
 * The short property names are kept for compatibility with saved maps. Maps saved before elevation
 * existed have no elev/elevStep and load as flat ground.
 */
import { MAP_SIZE, MAX_TITLE_LENGTH, MAX_LABEL_LENGTH, MAX_NOTE_LENGTH, ELEVATION } from "../constants.js";
import { TERRAINS, ROCK, WATER } from "../data/terrain.js";
import { MAP_STYLES, DEFAULT_STYLE } from "../data/map-styles.js";
import { OBJECT_LABELS, ROOM_NUMBER, TEXT_LABEL } from "../data/objects.js";
import { userTurns } from "./orientation.js";

export const DEFAULT_TITLE = "Untitled dungeon";

export function createBlankMap(width, height) {
  return {
    title: DEFAULT_TITLE,
    w: width,
    h: height,
    style: DEFAULT_STYLE,
    cells: new Array(width * height).fill(ROCK),
    elev: new Array(width * height).fill(0),
    elevStep: ELEVATION.defaultStep,
    obj: {},
    notes: {},
  };
}

export const cellKey = (x, y) => `${x},${y}`;

export function parseCellKey(key) {
  const [x, y] = key.split(",").map(Number);
  return { x, y };
}

export const inBounds = (map, x, y) => x >= 0 && y >= 0 && x < map.w && y < map.h;

/** Terrain at a square; anything outside the map counts as rock. */
export const terrainAt = (map, x, y) => (inBounds(map, x, y) ? map.cells[y * map.w + x] : ROCK);

export const isOpen = (map, x, y) => terrainAt(map, x, y) !== ROCK;

/** Elevation level of an open square (0 for rock and outside the map). */
export const elevationAt = (map, x, y) => (isOpen(map, x, y) ? map.elev[y * map.w + x] : 0);

/** Sets terrain. Turning a square into rock also removes its object and elevation. */
export function setTerrain(map, x, y, terrain) {
  if (!inBounds(map, x, y)) return;
  map.cells[y * map.w + x] = terrain;
  if (terrain === ROCK) {
    delete map.obj[cellKey(x, y)];
    map.elev[y * map.w + x] = 0;
  }
}

/** Sets the elevation of an open square; rock squares stay at 0. */
export function setElevation(map, x, y, level) {
  if (isOpen(map, x, y)) map.elev[y * map.w + x] = level;
}

/** Elevation as text, e.g. "+10 ft" or "−20 ft". */
export function formatElevation(map, level) {
  const feet = Math.abs(level) * map.elevStep;
  return `${level > 0 ? "+" : "−"}${feet} ft`;
}

export const serializeMap = (map) => JSON.stringify(map);
export const deserializeMap = (json) => JSON.parse(json);

/** Returns a copy of the map resized to width x height, keeping the top-left corner. */
export function resizeMap(map, width, height) {
  const cells = new Array(width * height).fill(ROCK);
  const elev = new Array(width * height).fill(0);
  for (let y = 0; y < Math.min(height, map.h); y++) {
    for (let x = 0; x < Math.min(width, map.w); x++) {
      cells[y * width + x] = terrainAt(map, x, y);
      elev[y * width + x] = elevationAt(map, x, y);
    }
  }
  const obj = {};
  for (const key in map.obj) {
    const { x, y } = parseCellKey(key);
    if (x < width && y < height) obj[key] = map.obj[key];
  }
  return { ...map, w: width, h: height, cells, elev, obj };
}

/**
 * Validates data loaded from a file or storage (treat it as untrusted) and returns a clean map,
 * or null if it isn't a map. Unknown objects are dropped, text is length-limited, and retired
 * terrain (hidden entries) is converted to water.
 */
export function sanitizeMap(data) {
  if (!data || typeof data !== "object") return null;
  const width = data.w | 0;
  const height = data.h | 0;
  const validSize = (n) => n >= MAP_SIZE.min && n <= MAP_SIZE.max;
  if (!validSize(width) || !validSize(height)) return null;
  if (!Array.isArray(data.cells) || data.cells.length !== width * height) return null;

  const map = createBlankMap(width, height);
  map.title = String(data.title || DEFAULT_TITLE).slice(0, MAX_TITLE_LENGTH);
  map.style = Object.hasOwn(MAP_STYLES, data.style) ? data.style : DEFAULT_STYLE;
  map.cells = data.cells.map((value) => {
    const terrain = value | 0;
    if (terrain < 0 || terrain >= TERRAINS.length) return ROCK;
    return TERRAINS[terrain].hidden ? WATER : terrain;
  });
  if (Array.isArray(data.elev) && data.elev.length === width * height) {
    map.elev = data.elev.map((value, i) =>
      map.cells[i] === ROCK ? 0 : Math.max(ELEVATION.min, Math.min(ELEVATION.max, value | 0)),
    );
  }
  if (ELEVATION.steps.includes(data.elevStep)) map.elevStep = data.elevStep;

  if (data.obj && typeof data.obj === "object") {
    for (const key in data.obj) {
      const item = data.obj[key];
      if (!/^\d+,\d+$/.test(key) || !item) continue;
      if (item.t === ROOM_NUMBER) {
        const number = item.n | 0;
        if (number > 0) map.obj[key] = { t: ROOM_NUMBER, n: number };
      } else if (item.t === TEXT_LABEL) {
        const text = String(item.text || "").slice(0, MAX_LABEL_LENGTH);
        if (text) map.obj[key] = { t: TEXT_LABEL, text };
      } else if (Object.hasOwn(OBJECT_LABELS, item.t)) {
        map.obj[key] = { t: item.t, r: userTurns(item) };
      }
    }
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
