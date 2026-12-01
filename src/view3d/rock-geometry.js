/**
 * Rock in 3D: every rock square is a solid cube, drawn only where it meets open (or cut-away) space:
 * walls, the rock top of a cut-away level, ceilings over rooms. Below level 0 is a block of bedrock,
 * or for a map over water or lava a wide surface of it (addSea), or nothing (sky); indoors, a rock
 * roof caps the top level.
 */
import { LAVA } from "../data/terrain.js";
import { topQuad, bottomQuad, sideQuad, edgeQuad, SIDES } from "./quads.js";

/** Deep water, the terrain whose look the water below a map takes. */
const DEEP_WATER = 6;
/** How far the water or lava below a map reaches past its edges, in squares (it fades into the fog). */
const SEA_MARGIN = 80;

/** Bottom of the bedrock block under level 0. */
const BEDROCK_BOTTOM = -4;

/** Faces of the rock cubes on every shown level. */
export function addRockFaces(world, batches, rock) {
  const { w, h, depth, solid, solidShown, floorShown, floorAt } = world;
  for (let z = 0; z < depth; z++) {
    if (!world.shownLevel(z)) continue;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!solid(x, y, z)) continue;
        const above = floorAt(x, y, z + 1);
        const aboveShown = above && floorShown(x, y, z + 1);
        if (!solidShown(x, y, z + 1) && !aboveShown)
          batches(rock.top).add(...topQuad(x, y, x + 1, y + 1, z + 1));
        if (!solid(x, y, z - 1)) batches(rock.ceiling).add(...bottomQuad(x, y, x + 1, y + 1, z));
        // Stairs going down into a lower level cover the sides of the cube under them.
        if (above?.climb && above.climb.low < z + 1 - 1e-3) continue;
        // Every side of a block is rock (the floor-coloured cliff stone read as floor on ledges).
        for (const [dx, dy] of SIDES) {
          if (solidShown(x + dx, y + dy, z)) continue;
          batches(rock.wall).add(...edgeQuad(x, y, dx, dy, z, z + 1, [dx, 0, dy]));
        }
      }
    }
  }
}

/** The sides and underside of the bedrock block under the map. */
export function addBedrock(world, batches, rock) {
  if (world.below !== "rock") return;
  const { w, h } = world;
  const bottom = BEDROCK_BOTTOM;
  batches(rock.wall).add(...sideQuad(0, 0, w, 0, bottom, 0, [0, 0, -1]));
  batches(rock.wall).add(...sideQuad(0, h, w, h, bottom, 0, [0, 0, 1]));
  batches(rock.wall).add(...sideQuad(0, 0, 0, h, bottom, 0, [-1, 0, 0]));
  batches(rock.wall).add(...sideQuad(w, 0, w, h, bottom, 0, [1, 0, 0]));
  batches(rock.ceiling).add(...bottomQuad(0, 0, w, h, bottom));
}

/** The water or lava surface under a map that is open below, reaching well past its edges. */
export function addSea(world, batches, materialOf) {
  if (world.sea === null) return;
  const { w, h } = world;
  const material = materialOf(world.below === "lava" ? LAVA : DEEP_WATER);
  batches(material).add(...topQuad(-SEA_MARGIN, -SEA_MARGIN, w + SEA_MARGIN, h + SEA_MARGIN, world.sea));
}

/** Indoors with nothing cut away: ceilings over the top level's open squares and a lid seen from above. */
export function addRoof(world, batches, rock) {
  const { w, h, depth, solid } = world;
  if (world.cut !== null || !world.indoors) return;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!solid(x, y, depth - 1)) batches(rock.ceiling).add(...bottomQuad(x, y, x + 1, y + 1, depth));
    }
  }
  batches(rock.top).add(...topQuad(0, 0, w, h, depth));
}
