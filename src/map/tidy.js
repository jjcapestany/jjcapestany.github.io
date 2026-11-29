import { ROCK } from "../data/terrain.js";
import { cellKey, terrainAt, isOpen } from "./squares.js";
import { paintSquare } from "./carving.js";
import { NEIGHBOURS_4, connectedRegions } from "./grid.js";

const MAX_PASSES = 4;
const MIN_REGION_SIZE = 3;

/**
 * Cleans up ragged edges, mostly left by auto-build:
 *  - one-square bumps sticking out of a wall face are closed (a square whose only open neighbour
 *    has 3+ open neighbours, so the ends of 1-wide corridors survive),
 *  - one-square dents (rock with 3+ open neighbours) are filled with the most common neighbouring terrain,
 *  - lone open squares and regions smaller than 3 squares are closed.
 * Works on the current level. Squares with objects are never changed. Mutates the map and returns
 * how many squares changed.
 */
export function tidyEdges(map) {
  const hasObject = (x, y) => Boolean(map.obj[cellKey(x, y)]);
  const openNeighbours = (x, y) => NEIGHBOURS_4.filter(([dx, dy]) => isOpen(map, x + dx, y + dy));
  let changed = 0;

  for (let pass = 0; pass < MAX_PASSES; pass++) {
    const updates = [];
    for (let y = 0; y < map.h; y++) {
      for (let x = 0; x < map.w; x++) {
        const neighbours = openNeighbours(x, y);
        if (isOpen(map, x, y)) {
          if (hasObject(x, y)) continue;
          if (neighbours.length === 0) {
            updates.push([x, y, ROCK]);
          } else if (neighbours.length === 1) {
            const [dx, dy] = neighbours[0];
            if (openNeighbours(x + dx, y + dy).length >= 3) updates.push([x, y, ROCK]);
          }
        } else if (neighbours.length >= 3) {
          updates.push([x, y, mostCommonTerrain(map, x, y, neighbours)]);
        }
      }
    }
    for (const [x, y, terrain] of updates) paintSquare(map, x, y, terrain);
    changed += updates.length;
    if (!updates.length) break;
  }

  const regions = connectedRegions(map.w, map.h, (i) => map.cells[i] !== ROCK);
  for (const { cells } of regions) {
    if (cells.length >= MIN_REGION_SIZE) continue;
    if (cells.some((i) => map.obj[cellKey(i % map.w, (i / map.w) | 0)])) continue;
    for (const i of cells) paintSquare(map, i % map.w, (i / map.w) | 0, ROCK);
    changed += cells.length;
  }
  return changed;
}

/** Most common terrain among the given neighbours; ties go to the lower terrain index. */
function mostCommonTerrain(map, x, y, neighbours) {
  const counts = new Map();
  for (const [dx, dy] of neighbours) {
    const terrain = terrainAt(map, x + dx, y + dy);
    counts.set(terrain, (counts.get(terrain) || 0) + 1);
  }
  let best = null;
  for (const [terrain, count] of counts) {
    if (best === null || count > counts.get(best) || (count === counts.get(best) && terrain < best))
      best = terrain;
  }
  return best;
}
