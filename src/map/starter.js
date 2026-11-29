/** The map a first-time visitor starts with: one empty room in the middle of solid rock. */
import { FLOOR } from "../data/terrain.js";
import { createBlankMap } from "./model.js";
import { paintSquare } from "./carving.js";
import { writeMapFile } from "./map-file.js";

const SIZE = { width: 40, height: 30 };
const ROOM = { width: 10, height: 8 };

export function createStarterMap() {
  const map = createBlankMap(SIZE.width, SIZE.height);
  const left = (SIZE.width - ROOM.width) / 2;
  const top = (SIZE.height - ROOM.height) / 2;
  for (let y = top; y < top + ROOM.height; y++) {
    for (let x = left; x < left + ROOM.width; x++) paintSquare(map, x, y, FLOOR);
  }
  return map;
}

/** Whether the map is still the untouched starter map (nothing of the user's to lose). */
export const isStarterMap = (map) => writeMapFile(map) === writeMapFile(createStarterMap());
