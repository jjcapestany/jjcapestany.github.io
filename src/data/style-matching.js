/**
 * Data for picking a map style after building from a screenshot (see pickStyle in src/autobuild/style-picker.js).
 */

/** Terrain index -> style it suggests when that terrain dominates the map. */
export const TERRAIN_STYLE_HINTS = {
  2: "tide",
  3: "molten",
  6: "tide",
  7: "frost",
  8: "frost",
  9: "desert",
  10: "grassland",
  11: "fungal",
  12: "forest",
  15: "bog",
  16: "plague",
  17: "hellfire",
  18: "void",
  20: "tavern",
  23: "tide",
  25: "bog",
  26: "molten",
  27: "molten",
  33: "forest",
  34: "city",
};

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
};
