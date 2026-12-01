/**
 * Changing the world, Minecraft style: the world starts as rock that you carve. Painting a floor
 * opens up `roomHeight` levels of space above it (within the levels that exist), so rooms get
 * ceilings and walls without drawing them; erasing fills that space back in.
 *
 * Edits only change the level being edited (plus that headroom) and never add levels. Every editing
 * path (brush, shapes, fill, tidy, auto-build, 3D) goes through paintSquare.
 */
import { ROCK, AIR } from "../data/terrain.js";
import { cellKey, inBounds } from "./squares.js";
import { cellAt, setCell, isFloorTerrain, layerOf } from "./levels.js";
import { surfaceAt, isGround } from "./level-view.js";

/**
 * Opens up the room height above a floor at (x, y, z): rock becomes open air, up to any floor above
 * or the top level (it never adds levels).
 */
export function carveAbove(map, x, y, z) {
  for (let k = 1; k < map.roomHeight && z + k < map.levels.length; k++) {
    const above = cellAt(map, x, y, z + k);
    if (isFloorTerrain(above)) return;
    if (above === ROCK) setCell(map, x, y, z + k, AIR);
  }
}

/** Fills the open air above (x, y, z) back with rock, up to the room height or the first floor. */
export function refillAbove(map, x, y, z) {
  for (let k = 1; k < map.roomHeight && z + k < map.levels.length; k++) {
    if (cellAt(map, x, y, z + k) !== AIR) return;
    setCell(map, x, y, z + k, ROCK);
  }
}

/**
 * Paints one square of the current level. Only this level changes (plus the headroom carved above
 * a new room square, or refilled above an erased one):
 *  - a floor terrain on rock digs the square out; on open air it makes a floor here (a bridge or
 *    a filled-in drop); on a floor it repaints it,
 *  - rock fills the square,
 *  - open air removes this level's floor (or opens the rock), dropping to whatever is below.
 */
export function paintSquare(map, x, y, terrain) {
  if (!inBounds(map, x, y)) return;
  const z = map.level;
  const here = cellAt(map, x, y, z);
  if (here === terrain) return;
  if (terrain === ROCK) {
    setCell(map, x, y, z, ROCK);
    refillAbove(map, x, y, z);
    return;
  }
  if (terrain === AIR) delete layerOf(map, z).obj[cellKey(x, y)];
  setCell(map, x, y, z, terrain);
  if (here === ROCK) carveAbove(map, x, y, z);
}

/**
 * Height tool: moves the floor seen at (x, y) to `rise` levels above (or below) the current level,
 * keeping its terrain and object. Either the floor or where it goes must be on the current level.
 * Raising fills the space under it with rock; lowering opens the levels above it. Walls are left
 * alone, and it never adds levels. Returns "moved", "same" or "no-level" (the target doesn't exist).
 */
export function setSurfaceRise(map, x, y, rise) {
  if (!inBounds(map, x, y)) return "same";
  const z = map.level;
  const surface = surfaceAt(map, x, y, z);
  if (!isGround(surface) || surface.rise === rise) return "same";
  if (surface.rise !== 0 && rise !== 0) return "same";
  const from = surface.level;
  const target = z + rise;
  if (target < 0 || target >= map.levels.length) return "no-level";
  const key = cellKey(x, y);
  const item = layerOf(map, from).obj[key];
  delete layerOf(map, from).obj[key];
  // Solid from the lower of the old floor and the new one, up to just under the new floor.
  for (let level = Math.min(from, target); level < target; level++) setCell(map, x, y, level, ROCK);
  setCell(map, x, y, target, surface.terrain);
  for (let level = target + 1; level <= Math.max(z, from); level++) setCell(map, x, y, level, AIR);
  carveAbove(map, x, y, target);
  if (item) layerOf(map, target).obj[key] = item;
  return "moved";
}
