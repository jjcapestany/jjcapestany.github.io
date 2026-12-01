/**
 * Map editing operations on the level being edited. Each one mutates the map it is given; callers
 * handle undo and redraw. Only the current level changes (see paintSquare in carving.js: painting
 * floor into rock also opens the room's headroom above it).
 */
import { FLOOR, ROCK } from "../data/terrain.js";
import { ROOM_NUMBER, CLIMBING_OBJECTS } from "../data/objects.js";
import { cellKey, inBounds } from "./squares.js";
import { nextTurn, upOf } from "./orientation.js";
import { lineCells } from "./grid.js";
import { cellAt, roomNumbers } from "./levels.js";
import { surfaceAt, hasFloorHere, levelView } from "./level-view.js";
import { paintSquare, setSurfaceRise } from "./carving.js";

/** Most squares one fill changes (keeps a click on a huge open area responsive). */
const MAX_FILL = 60000;

/** Offset that centres an odd brush (1 or 3) on the cursor and puts an even one down-right of it. */
const brushOffset = (size) => -Math.floor((size - 1) / 2);

/** Squares covered by a square brush of `size` centred on `at`. */
export function brushCells(at, size) {
  const offset = brushOffset(size);
  const cells = [];
  for (let dy = offset; dy < offset + size; dy++) {
    for (let dx = offset; dx < offset + size; dx++) cells.push([at.x + dx, at.y + dy]);
  }
  return cells;
}

export function paintBrush(map, at, size, terrain) {
  for (const [x, y] of brushCells(at, size)) paintSquare(map, x, y, terrain);
}

/** Paints terrain on a list of squares (rooms, corridors). */
export function paintCells(map, cells, terrain) {
  for (const [x, y] of cells) paintSquare(map, x, y, terrain);
}

/** The 4-connected squares reachable from `at` for which `belongs(x, y)` is true (up to MAX_FILL). */
function floodArea(map, at, belongs) {
  const area = [];
  const seen = new Set();
  const stack = [[at.x, at.y]];
  while (stack.length && area.length < MAX_FILL) {
    const [x, y] = stack.pop();
    const key = cellKey(x, y);
    if (seen.has(key) || !inBounds(map, x, y)) continue;
    seen.add(key);
    if (!belongs(x, y)) continue;
    area.push([x, y]);
    stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  return area;
}

/** Moves each square to `rise`; false if any needed a level that doesn't exist. */
function moveSquares(map, squares, rise) {
  let fits = true;
  for (const [x, y] of squares) if (setSurfaceRise(map, x, y, rise) === "no-level") fits = false;
  return fits;
}

/**
 * Height tool: moves the floors under the brush to `rise` levels above or below the current level.
 * Returns false if a square needed a level that doesn't exist (levels are only added by hand).
 */
export const paintHeight = (map, at, size, rise) => moveSquares(map, brushCells(at, size), rise);

/** Moves the 4-connected open area seen at the clicked square's height to `rise`. */
export function fillHeight(map, at, rise) {
  const z = map.level;
  const start = surfaceAt(map, at.x, at.y, z);
  if (start.terrain === ROCK || start.rise === rise) return true;
  const area = floodArea(map, at, (x, y) => {
    const surface = surfaceAt(map, x, y, z);
    return surface.terrain !== ROCK && surface.rise === start.rise;
  });
  return moveSquares(map, area, rise);
}

/** Squares of a filled rectangle between two corners. */
export function rectangleCells(a, b) {
  const cells = [];
  for (let y = Math.min(a.y, b.y); y <= Math.max(a.y, b.y); y++) {
    for (let x = Math.min(a.x, b.x); x <= Math.max(a.x, b.x); x++) cells.push([x, y]);
  }
  return cells;
}

/** Squares of an L-shaped corridor from a to b (longer leg first), `width` squares wide. */
export function corridorCells(a, b, width) {
  const corner = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y) ? { x: b.x, y: a.y } : { x: a.x, y: b.y };
  const path = lineCells(a, corner);
  lineCells(corner, b, path);
  const seen = new Set();
  const cells = [];
  for (const [x, y] of path) {
    for (const [cx, cy] of brushCells({ x, y }, width)) {
      const key = cellKey(cx, cy);
      if (!seen.has(key)) {
        seen.add(key);
        cells.push([cx, cy]);
      }
    }
  }
  return cells;
}

/** Flood-fills the 4-connected area of the same terrain as `at`, on the current level only. */
export function floodFill(map, at, terrain) {
  const z = map.level;
  const from = cellAt(map, at.x, at.y, z);
  if (from === terrain || !inBounds(map, at.x, at.y)) return;
  paintCells(
    map,
    floodArea(map, at, (x, y) => cellAt(map, x, y, z) === from),
    terrain,
  );
}

/** The objects record of the current level (objects, room numbers and labels only go there). */
export const objectsAt = (map) => map.obj;

/**
 * Stamps an object on the current level. Stamping the same object again turns it 90° clockwise
 * (four times brings it back). Stairs and ramps start going up to the north and
 * turn their top to the next side when stamped again; nothing turns them on its own. Where this level has no floor (rock, or a drop to a lower level) a
 * floor is made first. Right-click removes objects.
 */
export function stampObject(map, at, objectType) {
  if (!inBounds(map, at.x, at.y)) return;
  if (!hasFloorHere(map, at.x, at.y)) paintSquare(map, at.x, at.y, FLOOR);
  const obj = objectsAt(map);
  const key = cellKey(at.x, at.y);
  const existing = obj[key];
  const climbing = CLIMBING_OBJECTS.has(objectType);
  if (existing && existing.t === objectType) {
    if (climbing) existing.up = (upOf(levelView(map), at.x, at.y, existing) + 1) % 4;
    else existing.r = nextTurn(existing);
    return;
  }
  obj[key] = climbing ? { t: objectType, r: 0, up: 0 } : { t: objectType, r: 0 };
}

/** Places the lowest unused room number (across all levels), or removes the number already there. */
export function toggleRoomNumber(map, at) {
  const obj = objectsAt(map);
  const key = cellKey(at.x, at.y);
  if (obj[key]?.t === ROOM_NUMBER) {
    delete obj[key];
    return;
  }
  const used = new Set(roomNumbers(map));
  let number = 1;
  while (used.has(number)) number++;
  obj[key] = { t: ROOM_NUMBER, n: number };
}
