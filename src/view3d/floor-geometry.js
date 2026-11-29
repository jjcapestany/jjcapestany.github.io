/**
 * Floors in 3D. A floor square sits on the cube below it, and then:
 *  - liquids fill up from their floor like a block of water (deep water fills the level), with
 *    liquid sides wherever they stand higher than their neighbours,
 *  - pits sink into the cube below, with walls around the hollow,
 *  - grates are see-through bars over a hollow, or straight over the level below,
 *  - with open space below, a floor is a thin slab (a bridge or balcony),
 *  - stairs and ramps climb one level (climb.js).
 */
import { topQuad, bottomQuad, edgeQuad, SIDES } from "./quads.js";
import { addClimb } from "./climb.js";
import { SLAB } from "./world.js";

/**
 * Adds the top of every shown floor and what goes with it.
 * `materialOf(terrain)` is the terrain's material; `bedMaterial` lines the bed of see-through liquids.
 */
export function addFloorFaces(world, batches, rock, materialOf, bedMaterial) {
  for (const floor of world.floors) {
    if (!world.floorShown(floor.x, floor.y, floor.z)) continue;
    addSurface(world, batches, rock, floor, materialOf(floor.terrain), bedMaterial);
    if (floor.supported) addHollowWalls(world, batches, rock, floor);
    else if (!floor.recipe.see) addSlab(world, batches, rock, floor);
  }
}

/** What you see on top: stairs, grating, a body of liquid, or plain ground. */
function addSurface(world, batches, rock, floor, material, bedMaterial) {
  const { x, y, z, recipe, supported, surface, rim, liquid, climb } = floor;
  if (climb) {
    addClimb(batches, x, y, climb, climb.ramp, material, rock.cliff);
  } else if (recipe.see) {
    // Grating: bars at floor height; under them a dark hollow, or the level below.
    batches(material).add(...topQuad(x, y, x + 1, y + 1, z));
    if (supported) batches(rock.ceiling).add(...topQuad(x, y, x + 1, y + 1, rim));
  } else if (liquid) {
    // A body of liquid standing on its floor: a dark bed under see-through ones, the surface on
    // top, and liquid sides wherever the neighbour's ground or liquid is lower.
    if (recipe.opacity) batches(bedMaterial).add(...topQuad(x, y, x + 1, y + 1, rim + 0.002));
    batches(material).add(...topQuad(x, y, x + 1, y + 1, surface));
    for (const [dx, dy] of SIDES) {
      if (world.solid(x + dx, y + dy, z)) continue;
      const next = world.floorAt(x + dx, y + dy, z);
      const low = Math.max(rim, next?.liquid ? next.surface : next ? next.rim : rim);
      if (low < surface - 1e-4) batches(material).add(...edgeQuad(x, y, dx, dy, low, surface, [dx, 0, dy]));
    }
  } else {
    batches(material).add(...topQuad(x, y, x + 1, y + 1, surface));
  }
}

/** The walls of a hollow sunk into the rock (pits, under grates). */
function addHollowWalls(world, batches, rock, floor) {
  const { x, y, z, rim } = floor;
  if (rim > z - 1e-3) return;
  for (const [dx, dy] of SIDES) {
    const nx = x + dx;
    const ny = y + dy;
    let top;
    if (!world.inside(nx, ny)) top = z;
    else if (!world.solid(nx, ny, z - 1))
      continue; // that side is the face of the cube below
    else top = world.floorAt(nx, ny, z)?.rim ?? z;
    if (top > rim + 1e-4) batches(rock.cliff).add(...edgeQuad(x, y, dx, dy, rim, top, [-dx, 0, -dy]));
  }
}

/** A floor over open space: its underside, and edges where nothing continues it. */
function addSlab(world, batches, rock, floor) {
  const { x, y, z } = floor;
  batches(rock.ceiling).add(...bottomQuad(x, y, x + 1, y + 1, z - SLAB));
  for (const [dx, dy] of SIDES) {
    if (world.solid(x + dx, y + dy, z - 1) || world.floorAt(x + dx, y + dy, z)) continue;
    batches(rock.cliff).add(...edgeQuad(x, y, dx, dy, z - SLAB, z, [dx, 0, dy]));
  }
}
