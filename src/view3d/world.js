/**
 * The map's levels as a block world, the queries the 3D builders share, and one record per floor
 * square. 1 world unit = 1 square = 5 ft = one level: map x -> world x, map y -> world z, level z
 * spans heights z..z+1.
 *
 * `cut` hides every level above it (the orbit camera's cut-away), so you can look into a level;
 * null shows every level and, indoors, the roof.
 *
 * Below level 0 is the map's `below`: bedrock ("rock"), or open: nothing ("sky"), or a water or lava
 * surface SEA_DEPTH under level 0 that you can land on (`sea`).
 */
import { ROCK, AIR, FLOOR } from "../data/terrain.js";
import { CLIMBING_OBJECTS } from "../data/objects.js";
import { cellKey } from "../map/squares.js";
import { levelCount, layerOf, isFloorTerrain, belowOf } from "../map/levels.js";
import { levelView } from "../map/level-view.js";
import { recipeFor, sinkOf, depthOf } from "./terrain-recipes.js";
import { climbInfo } from "./climb.js";

/** How far under level 0 the water or lava below an open map lies. */
export const SEA_DEPTH = 0.5;

/** Thickness of a floor with open space under it. */
export const SLAB = 0.18;
/** Most levels of rock under a floor a pit can sink into. */
const MAX_SINK_LEVELS = 4;
/** How far a liquid's surface lies under the floor around it, so the basin shows a rim. */
export const LIQUID_DROP = 0.04;

/**
 * A floor square:
 *   x, y, z      square and level
 *   terrain      its terrain (open air over rock counts as plain Floor), recipe its 3D recipe
 *   supported    rock under it (else it is a slab over open space)
 *   rim          the bottom of a pit's (or grate's) hollow, or a liquid's bed; z when it has none
 *   liquid       how deep a liquid is (0 for solid ground): its basin sinks into the rock under
 *                the floor, its surface just under the floor around it; over open space the
 *                basin is as deep as the slab allows
 *   surface      the height you see on top
 *   walk         the height you stand at: on grates, on the bed of liquids, in pits
 *   climb        stairs or ramp (climbInfo + ramp), or null
 */
function floorRecord(world, x, y, z, terrain) {
  const supported = world.solid(x, y, z - 1);
  let room = 0;
  while (supported && room < MAX_SINK_LEVELS && world.solid(x, y, z - 1 - room)) room++;
  const recipe = recipeFor(terrain);
  const liquid = depthOf(terrain);
  let rim = z - (supported ? Math.min(sinkOf(terrain), room - 0.05) : 0);
  let surface = recipe.see ? z : rim;
  if (liquid) {
    const deepest = supported ? room - 0.05 : SLAB - 0.05;
    rim = z - Math.min(Math.max(liquid, LIQUID_DROP + 0.03), deepest);
    surface = z - LIQUID_DROP;
  }
  const floor = { x, y, z, terrain, recipe, supported, surface, rim, liquid, climb: null };
  const item = world.layers[z].obj[cellKey(x, y)];
  if (item && CLIMBING_OBJECTS.has(item.t)) {
    floor.climb = { ...climbInfo(world.viewOf(z), x, y, item, z), ramp: item.t === "ramp" };
  }
  floor.walk = recipe.see ? z : rim;
  return floor;
}

/** The block world of a map, with `cut` as described above. */
export function createWorld(map, cut) {
  const { w, h } = map;
  const depth = levelCount(map);
  const indoors = map.top !== "outdoors";
  const below = belowOf(map);
  /** Height of the water or lava surface below the map, or null (bedrock or empty sky). */
  const sea = below === "water" || below === "lava" ? -SEA_DEPTH : null;
  const layers = Array.from({ length: depth }, (_, z) => layerOf(map, z));
  const inside = (x, y) => x >= 0 && y >= 0 && x < w && y < h;
  const shownLevel = (z) => cut === null || z <= cut;

  /** Solid rock at (x, y, z) in the world (outside the map is open, below level 0 is bedrock or open). */
  const solid = (x, y, z) => {
    if (!inside(x, y)) return false;
    if (z < 0) return below === "rock";
    if (z >= depth) return indoors;
    return layers[z].cells[y * w + x] === ROCK;
  };
  /** Solid and drawn: cut-away levels (and the roof, when cut) count as open. */
  const solidShown = (x, y, z) => solid(x, y, z) && (z < 0 || (z < depth ? shownLevel(z) : cut === null));
  /** The floor terrain of (x, y, z), or null: open air over rock walks like plain floor. */
  const floorTerrainAt = (x, y, z) => {
    if (!inside(x, y) || z < 0 || z >= depth) return null;
    const terrain = layers[z].cells[y * w + x];
    if (isFloorTerrain(terrain)) return terrain;
    return terrain === AIR && solid(x, y, z - 1) ? FLOOR : null;
  };
  /** Floors on the level above the cut show only where they sit on rock (ledges, not ceilings). */
  const floorShown = (x, y, z) => cut === null || z <= cut || (z === cut + 1 && solid(x, y, z - 1));

  const views = new Map();
  const viewOf = (z) => {
    if (!views.has(z)) views.set(z, levelView(map, z));
    return views.get(z);
  };

  /** Open space above the floor at (x, y, z) up to the ceiling, in levels (Infinity under the sky). */
  const headroom = (x, y, z) => {
    for (let k = 1; ; k++) {
      if (z + k >= depth) return indoors ? depth - z : Infinity;
      const terrain = layers[z + k].cells[y * w + x];
      if (terrain === ROCK) return k;
      if (terrain !== AIR) return k - SLAB;
    }
  };

  /** How high the rock beside (x, y) rises above level z, up to `limit`. */
  const wallHeight = (x, y, z, limit) => {
    let k = 0;
    while (k < limit && solid(x, y, z + k) && (z + k < depth || indoors)) k++;
    return k;
  };

  const floorGrid = Array.from({ length: depth }, () => new Array(w * h));
  const world = {
    map,
    w,
    h,
    depth,
    indoors,
    below,
    sea,
    cut,
    layers,
    inside,
    shownLevel,
    solid,
    solidShown,
    floorShown,
    viewOf,
    headroom,
    wallHeight,
    /** Every floor square, level by level, row by row. */
    floors: [],
    /** The floor record at (x, y, z), or undefined. */
    floorAt: (x, y, z) => (inside(x, y) && z >= 0 && z < depth ? floorGrid[z][y * w + x] : undefined),
    /** The floor record of square index i on level z, or undefined. */
    floorOfSquare: (z, i) => floorGrid[z][i],
    /** Whether a floor is drawn (not cut away) and free of stairs. */
    isPlainShown: (floor) => !floor.climb && floorShown(floor.x, floor.y, floor.z),
  };

  for (let z = 0; z < depth; z++) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const terrain = floorTerrainAt(x, y, z);
        if (terrain === null) continue;
        const floor = floorRecord(world, x, y, z, terrain);
        world.floors.push(floor);
        floorGrid[z][y * w + x] = floor;
      }
    }
  }
  return world;
}
