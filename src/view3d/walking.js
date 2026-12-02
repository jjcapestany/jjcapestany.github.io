/**
 * Walking in 3D: per square, the floors you could stand on and the solid spans that block you.
 * groundAt() gives the highest floor at most one level above your feet with BODY_HEIGHT of clearance,
 * so you step up 5 ft, climb stairs, fall down drops, and can't walk through ceilings. Under a map
 * over water or lava you land on its surface; over empty sky there is nothing, so you stop at the edge.
 */
import { ROCK } from "../data/terrain.js";
import { SLAB } from "./world.js";
import { climbHeightAt } from "./climb.js";

/** Head room a walker needs, and how high it can step without stairs (one level). */
export const BODY_HEIGHT = 0.9;
export const MAX_STEP_UP = 1.05;
const EPSILON = 1e-3;

/** One square's column: floors from the top down, and [bottom, top] spans of solid stuff. */
function column(world, x, y) {
  const i = y * world.w + x;
  const surfaces = [];
  // Under the map: bedrock up to level 0, the sea's surface, or nothing at all (sky).
  const spans = [[-Infinity, world.below === "rock" ? 0 : (world.sea ?? -Infinity)]];
  for (let z = 0; z < world.depth; z++) {
    const floor = world.floorOfSquare(z, i);
    if (floor) {
      surfaces.push(floor);
      // A sunken floor hollows out the top of what is under it.
      const lowest = floor.climb ? floor.climb.low : floor.walk;
      if (floor.supported) spans[spans.length - 1][1] = Math.min(spans[spans.length - 1][1], lowest);
      else if (floor.recipe.see) spans.push([z - 0.02, z]);
      else spans.push([z - SLAB, Math.min(z, floor.walk)]);
    }
    if (world.layers[z].cells[i] === ROCK) {
      const last = spans[spans.length - 1];
      if (last[1] >= z - 1e-6 && last[1] <= z + 1e-6 && last[0] < z) last[1] = z + 1;
      else spans.push([z, z + 1]);
    }
  }
  if (world.indoors) spans.push([world.depth, Infinity]);
  surfaces.reverse();
  return { surfaces, spans };
}

/** groundAt(px, pz, feet) for a world: where you stand at (px, pz) coming from height `feet`, or null. */
export function createGroundAt(world) {
  const columns = new Array(world.w * world.h);
  for (let y = 0; y < world.h; y++) {
    for (let x = 0; x < world.w; x++) columns[y * world.w + x] = column(world, x, y);
  }
  return (px, pz, feet) => {
    const x = Math.floor(px);
    const y = Math.floor(pz);
    if (!world.inside(x, y)) return null;
    const { surfaces, spans } = columns[y * world.w + x];
    const fits = (height) => {
      if (height > feet + MAX_STEP_UP) return false;
      const top = Math.max(height, feet) + BODY_HEIGHT;
      return !spans.some(([a, b]) => a < top - EPSILON && b > height + EPSILON);
    };
    for (const floor of surfaces) {
      const height = floor.climb ? climbHeightAt(floor.climb, x, y, px, pz) : floor.walk;
      if (fits(height)) return height;
    }
    return world.sea !== null && fits(world.sea) ? world.sea : null;
  };
}
