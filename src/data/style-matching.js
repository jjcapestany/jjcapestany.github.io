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
  10: "jungle",
  12: "jungle",
  15: "jungle",
  16: "plague",
  17: "hellfire",
  18: "void",
  23: "tide",
  26: "molten",
  27: "molten",
  33: "jungle",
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
  jungle: "swamp and grass",
};
