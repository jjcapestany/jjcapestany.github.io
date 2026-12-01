/**
 * The saved map file (Save / Open, and the browser autosave). Format version 1 is the 1.0 release.
 *
 *   {
 *     "format": "griddle-map", "version": 1,
 *     "title": "Untitled dungeon", "width": 40, "height": 30,
 *     "style": "stone",          key into MAP_STYLES
 *     "top": "indoors",          what is above the top level: "indoors" (rock) or "outdoors" (sky)
 *     "below": "sky",            optional (since 1.2): what is below level 0: "sky", "water" or
 *                                "lava"; left out for "rock", the 1.0 behaviour (solid ground)
 *     "roomHeight": 2,           levels of open space carved above a painted floor (ROOM_HEIGHTS)
 *     "ground": 0,               index of the ground level (heights are shown relative to it)
 *     "level": 0,                index of the level being edited
 *     "levels": [                bottom first, every level stored the same way
 *       { "cells": "0*450 1*12 38 0*102",
 *         "objects": [[3, 4, "door", 1], [5, 6, "num", 2], [7, 8, "text", "Gate"], [9, 9, "chest"]] }
 *     ],
 *     "notes": { "2": "Guard room" }    room key text by room number, shared by all levels
 *   }
 *
 * cells: the level's w*h terrain indexes (TERRAINS) row by row, run-length encoded as space-separated
 * "terrain*count" tokens ("terrain" alone when count is 1). objects: [x, y, type, value], where value is
 * the quarter turns clockwise (0-3, left out when 0) for objects, the number for "num", the text for "text".
 * Stairs and ramps add a trailing { "up": "n" | "e" | "s" | "w" }, the side their top is on (since 1.2;
 * without it the reader guesses as 1.0 did, from the turns and the floors around them). Their turns
 * value is written so that 1.0 readers, which only know the turns, still walk them along the same axis.
 *
 * Compatibility (files saved by 1.0 must open in every later version):
 * - Readers ignore fields and trailing object entries they don't know, so new features add optional fields
 *   (or a trailing {...} on an object entry) whose absence means the 1.0 behaviour. That needs no new version.
 * - Bump `version` only for a change older readers would misread, and keep reading every older version here.
 * - Everything loaded is untrusted: it is all validated, and anything invalid falls back to a default.
 */
import { MAP_SIZE, MAX_TITLE_LENGTH, MAX_LABEL_LENGTH, MAX_NOTE_LENGTH } from "../constants.js";
import { TERRAINS, ROCK, WATER } from "../data/terrain.js";
import { MAP_STYLES, DEFAULT_STYLE } from "../data/map-styles.js";
import { OBJECT_LABELS, ROOM_NUMBER, TEXT_LABEL, CLIMBING_OBJECTS } from "../data/objects.js";
import { createBlankMap, DEFAULT_TITLE } from "./model.js";
import { cellKey, parseCellKey } from "./squares.js";
import {
  ROOM_HEIGHTS,
  TOPS,
  BELOWS,
  belowOf,
  MAX_LEVELS,
  blankLayer,
  maxLevelsFor,
  layerOf,
  levelCount,
} from "./levels.js";
import { levelView } from "./level-view.js";
import { guessUp, standsVertically, upOf } from "./orientation.js";

/** How the `up` side of stairs and ramps is written: north, east, south, west. */
const UP_SIDES = ["n", "e", "s", "w"];

export const FILE_FORMAT = "griddle-map";
export const FILE_VERSION = 1;

/* ---------- writing ---------- */

function encodeCells(cells) {
  const runs = [];
  for (let i = 0; i < cells.length; ) {
    const terrain = cells[i];
    let end = i + 1;
    while (end < cells.length && cells[end] === terrain) end++;
    runs.push(end - i > 1 ? `${terrain}*${end - i}` : `${terrain}`);
    i = end;
  }
  return runs.join(" ");
}

/** `view()` gives the level's view, needed only for stairs and ramps. */
function encodeObjects(obj, view) {
  const entries = [];
  for (const key in obj) {
    const { x, y } = parseCellKey(key);
    const item = obj[key];
    if (CLIMBING_OBJECTS.has(item.t)) {
      const up = upOf(view(), x, y, item);
      // 1.0 readers turn the guessed axis by the turns: an odd turn when the guess is the other axis.
      const turns = standsVertically(view(), x, y, item.t) === (up % 2 === 1) ? 0 : 1;
      entries.push([x, y, item.t, turns, { up: UP_SIDES[up] }]);
    } else if (item.t === ROOM_NUMBER) entries.push([x, y, ROOM_NUMBER, item.n]);
    else if (item.t === TEXT_LABEL) entries.push([x, y, TEXT_LABEL, item.text]);
    else entries.push(item.r ? [x, y, item.t, item.r] : [x, y, item.t]);
  }
  return entries.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
}

/** The map as a file object (see the top of this file). */
export function mapToFile(map) {
  const levels = [];
  for (let z = 0; z < levelCount(map); z++) {
    const layer = layerOf(map, z);
    const level = { cells: encodeCells(layer.cells) };
    let view = null;
    const objects = encodeObjects(layer.obj, () => (view ??= levelView(map, z)));
    if (objects.length) level.objects = objects;
    levels.push(level);
  }
  const file = {
    format: FILE_FORMAT,
    version: FILE_VERSION,
    title: map.title,
    width: map.w,
    height: map.h,
    style: map.style,
    top: map.top,
    roomHeight: map.roomHeight,
    ground: map.base,
    level: map.level,
    levels,
  };
  if (belowOf(map) !== "rock") file.below = belowOf(map);
  if (Object.keys(map.notes).length) file.notes = map.notes;
  return file;
}

/** The map as the text of a .json file. */
export const writeMapFile = (map) => JSON.stringify(mapToFile(map));

/* ---------- reading ---------- */

/** A known, visible terrain index (retired hidden terrain becomes water), else rock. */
function cleanTerrain(value) {
  const terrain = Number(value);
  if (!Number.isInteger(terrain) || terrain < 0 || terrain >= TERRAINS.length) return ROCK;
  return TERRAINS[terrain].hidden ? WATER : terrain;
}

/** Decodes run-length cells; null unless they cover exactly `size` squares. */
function decodeCells(text, size) {
  if (typeof text !== "string") return null;
  const cells = new Array(size);
  let filled = 0;
  for (const token of text.split(" ")) {
    if (!token) continue;
    const match = /^(\d+)(?:\*(\d+))?$/.exec(token);
    if (!match) return null;
    const count = match[2] === undefined ? 1 : Number(match[2]);
    if (count < 1 || filled + count > size) return null;
    cells.fill(cleanTerrain(match[1]), filled, filled + count);
    filled += count;
  }
  return filled === size ? cells : null;
}

const isSquare = (value, limit) => Number.isInteger(value) && value >= 0 && value < limit;

/** Decodes object entries, keeping known types on the map only (one per square, the first wins). */
function decodeObjects(entries, width, height) {
  const obj = {};
  if (!Array.isArray(entries)) return obj;
  for (const entry of entries) {
    if (!Array.isArray(entry)) continue;
    const [x, y, type, value, extra] = entry;
    if (!isSquare(x, width) || !isSquare(y, height)) continue;
    const key = cellKey(x, y);
    if (obj[key]) continue;
    if (type === ROOM_NUMBER) {
      const number = Number(value);
      if (Number.isInteger(number) && number > 0) obj[key] = { t: ROOM_NUMBER, n: number };
    } else if (type === TEXT_LABEL) {
      const text = typeof value === "string" ? value.slice(0, MAX_LABEL_LENGTH) : "";
      if (text) obj[key] = { t: TEXT_LABEL, text };
    } else if (typeof type === "string" && Object.hasOwn(OBJECT_LABELS, type)) {
      obj[key] = { t: type, r: Number.isInteger(value) ? value & 3 : 0 };
      const up = UP_SIDES.indexOf(extra?.up);
      if (CLIMBING_OBJECTS.has(type) && up >= 0) obj[key].up = up;
    }
  }
  return obj;
}

const clampIndex = (value, count) => (Number.isInteger(value) ? Math.max(0, Math.min(count - 1, value)) : 0);

/** Gives stairs and ramps saved without an `up` side the one 1.0 showed for them, so it stays put. */
function settleClimbing(map) {
  for (let z = 0; z < levelCount(map); z++) {
    const { obj } = layerOf(map, z);
    let view = null;
    for (const key in obj) {
      const item = obj[key];
      if (!CLIMBING_OBJECTS.has(item.t) || Number.isInteger(item.up)) continue;
      const { x, y } = parseCellKey(key);
      view ??= levelView(map, z);
      item.up = guessUp(view, x, y, item.t, item.r);
    }
  }
}

/**
 * Reads a parsed map file (untrusted) into a map for the editor, or returns null if it isn't one.
 * Unknown objects are dropped, text is length-limited, and invalid levels become solid rock.
 */
export function readMapFile(data) {
  if (!data || typeof data !== "object" || data.format !== FILE_FORMAT) return null;
  if (!Number.isInteger(data.version) || data.version < 1) return null;
  const { width, height } = data;
  const validSize = (n) => Number.isInteger(n) && n >= MAP_SIZE.min && n <= MAP_SIZE.max;
  if (!validSize(width) || !validSize(height)) return null;
  if (!Array.isArray(data.levels) || data.levels.length === 0) return null;
  const size = width * height;

  const map = createBlankMap(width, height);
  if (typeof data.title === "string" && data.title) map.title = data.title.slice(0, MAX_TITLE_LENGTH);
  else map.title = DEFAULT_TITLE;
  if (Object.hasOwn(MAP_STYLES, data.style)) map.style = data.style;
  else map.style = DEFAULT_STYLE;
  if (TOPS.includes(data.top)) map.top = data.top;
  if (BELOWS.includes(data.below)) map.below = data.below;
  if (ROOM_HEIGHTS.includes(data.roomHeight)) map.roomHeight = data.roomHeight;

  const count = Math.min(MAX_LEVELS, maxLevelsFor(map), data.levels.length);
  const layers = data.levels.slice(0, count).map((level) => {
    const cells = level && decodeCells(level.cells, size);
    return cells ? { cells, obj: decodeObjects(level.objects, width, height) } : blankLayer(width, height);
  });
  map.level = clampIndex(data.level, count);
  map.base = clampIndex(data.ground, count);
  map.cells = layers[map.level].cells;
  map.obj = layers[map.level].obj;
  layers[map.level] = {};
  map.levels = layers;
  settleClimbing(map);

  if (data.notes && typeof data.notes === "object") {
    for (const room in data.notes) {
      const note = data.notes[room];
      if (/^\d+$/.test(room) && typeof note === "string") map.notes[room] = note.slice(0, MAX_NOTE_LENGTH);
    }
  }
  return map;
}

/** Whether a parsed file was saved by a newer version of the app (it may hold things this one drops). */
export const isNewerFile = (data) => Number.isInteger(data?.version) && data.version > FILE_VERSION;
