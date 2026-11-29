/**
 * Puts a classified screenshot (classify.js: one terrain per square) onto a map: the map takes the
 * sample's size, and the screenshot is traced on the current level, opening headroom over its
 * floors and closing it elsewhere, like painting each square. No DOM.
 */
import { parseCellKey, inBounds } from "../map/squares.js";
import { resizeStoredLevels, isFloorTerrain } from "../map/levels.js";
import { carveAbove, refillAbove } from "../map/carving.js";

/**
 * Traces `cells` (sample.width x sample.height terrain indexes) onto `map`, in place.
 * clearObjects drops every object and room note (the map had none before auto-build).
 */
export function traceOntoMap(map, cells, { width, height, style, title, clearObjects }) {
  const oldSize = [map.w, map.h];
  Object.assign(map, { w: width, h: height, cells, style, title });
  resizeStoredLevels(map, ...oldSize);
  for (let y = 0; y < map.h; y++) {
    for (let x = 0; x < map.w; x++) {
      if (isFloorTerrain(cells[y * map.w + x])) carveAbove(map, x, y, map.level);
      else refillAbove(map, x, y, map.level);
    }
  }
  if (clearObjects) {
    map.obj = {};
    map.notes = {};
  }
  for (const key in map.obj) {
    const { x, y } = parseCellKey(key);
    if (!inBounds(map, x, y)) delete map.obj[key];
  }
  return map;
}
