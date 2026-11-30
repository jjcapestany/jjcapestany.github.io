/**
 * Data for picking a map style after building from a screenshot (see pickStyle in src/autobuild/style-picker.js).
 */
import { terrainIndex } from "./terrain.js";

/** Terrain name -> style it suggests when that terrain dominates the map. */
const STYLE_HINTS_BY_NAME = {
  Water: "tide",
  Lava: "molten",
  "Deep water": "tide",
  Ice: "frost",
  Snow: "frost",
  Sand: "desert",
  Grass: "grassland",
  Mushrooms: "fungal",
  Roots: "forest",
  Swamp: "bog",
  Slime: "plague",
  "Green lava": "hellfire",
  Void: "void",
  Wood: "tavern",
  "Shallow water": "tide",
  Mud: "bog",
  "Cooled lava": "molten",
  Ash: "molten",
  Moss: "forest",
  Cobbles: "city",
  Crystal: "crystal",
  "Tall grass": "grassland",
  "Sewer water": "sewer",
  Marble: "marble",
  Straw: "village",
};

/** Terrain index -> style it suggests when that terrain dominates the map. */
export const TERRAIN_STYLE_HINTS = Object.fromEntries(
  Object.entries(STYLE_HINTS_BY_NAME).map(([name, style]) => [terrainIndex(name), style]),
);

/** Style -> how to describe the terrain that suggested it. */
export const TERRAIN_STYLE_REASONS = {
  molten: "lava",
  plague: "slime",
  hellfire: "green lava",
  frost: "ice and snow",
  void: "void",
  tide: "water",
  desert: "sand",
  grassland: "grass",
  fungal: "mushrooms",
  forest: "roots and moss",
  bog: "swamp and mud",
  tavern: "wooden floors",
  city: "cobbles",
  crystal: "crystal",
  sewer: "sewer water",
  marble: "marble floors",
  village: "straw",
};
