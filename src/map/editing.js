/** Map editing operations. Each one mutates the map it is given; callers handle undo and redraw. */
import { FLOOR } from "../data/terrain.js";
import { ROOM_NUMBER } from "../data/objects.js";
import { cellKey, terrainAt, setTerrain, inBounds, isOpen, elevationAt, setElevation } from "./model.js";
import { nextTurn } from "./orientation.js";
import { lineCells } from "./grid.js";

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
  for (const [x, y] of brushCells(at, size)) setTerrain(map, x, y, terrain);
}

/** Raises or lowers the open squares under the brush to `level`. */
export function paintElevation(map, at, size, level) {
  for (const [x, y] of brushCells(at, size)) setElevation(map, x, y, level);
}

/** Sets `level` on the 4-connected open area that shares the clicked square's elevation. */
export function fillElevation(map, at, level) {
  if (!isOpen(map, at.x, at.y)) return;
  const from = elevationAt(map, at.x, at.y);
  if (from === level) return;
  const stack = [[at.x, at.y]];
  while (stack.length) {
    const [x, y] = stack.pop();
    if (!isOpen(map, x, y) || elevationAt(map, x, y) !== from) continue;
    setElevation(map, x, y, level);
    stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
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

/** Flood-fills the 4-connected area of the same terrain as `at` with `terrain`. */
export function floodFill(map, at, terrain) {
  const from = terrainAt(map, at.x, at.y);
  if (from === terrain) return;
  const stack = [[at.x, at.y]];
  for (let filled = 0; stack.length && filled < 60000; ) {
    const [x, y] = stack.pop();
    if (!inBounds(map, x, y) || terrainAt(map, x, y) !== from) continue;
    setTerrain(map, x, y, terrain);
    filled++;
    stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
}

/**
 * Stamps an object. Stamping the same object again turns it 90° clockwise (four times brings it
 * back). Stamping on rock opens the square to floor first. Right-click removes objects.
 */
export function stampObject(map, at, objectType) {
  const key = cellKey(at.x, at.y);
  const existing = map.obj[key];
  if (existing && existing.t === objectType) {
    existing.r = nextTurn(existing);
    return;
  }
  if (!isOpen(map, at.x, at.y)) setTerrain(map, at.x, at.y, FLOOR);
  map.obj[key] = { t: objectType, r: 0 };
}

/** Places the lowest unused room number, or removes the number already there. */
export function toggleRoomNumber(map, at) {
  const key = cellKey(at.x, at.y);
  if (map.obj[key]?.t === ROOM_NUMBER) {
    delete map.obj[key];
    return;
  }
  const used = new Set(roomNumbers(map));
  let number = 1;
  while (used.has(number)) number++;
  map.obj[key] = { t: ROOM_NUMBER, n: number };
}

export const roomNumbers = (map) =>
  Object.values(map.obj)
    .filter((item) => item.t === ROOM_NUMBER)
    .map((item) => item.n)
    .sort((a, b) => a - b);
