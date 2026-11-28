/**
 * Data for picking a map style after building from a screenshot (see pickStyle in src/autobuild/style-picker.js).
 */

/** Dungeon name keywords per style, lowercase letters only (matched against the filename and map title the same way). */
export const DUNGEON_KEYWORDS = {
  molten: [
    "ragefire",
    "moltencore",
    "blackrockdepths",
    "blackrockcaverns",
    "blackrockspire",
    "blackwinglair",
    "blackrockfoundry",
    "firelands",
    "neltharus",
  ],
  plague: ["naxxramas", "stratholme", "scholomance", "plaguefall", "necroticwake", "draktharon"],
  hellfire: ["hellfire", "bloodfurnace", "shatteredhalls", "magtheridon", "blacktemple"],
  titan: ["ulduar", "uldaman", "hallsofstone", "hallsoflightning", "hallsofvalor", "uldir"],
  jungle: [
    "zulgurub",
    "zulaman",
    "ataldazar",
    "kingsrest",
    "sunkentemple",
    "atalhakkar",
    "gundrak",
    "razorfen",
  ],
  moon: ["maraudon", "darkheartthicket", "wailingcaverns", "everbloom", "tirnascithe", "diremaul"],
  forge: ["grimbatol", "stonecore", "gnomeregan", "mechagon"],
  scarlet: ["scarletmonastery", "scarlethalls"],
  tide: [
    "throneofthetides",
    "blackfathom",
    "shrineofthestorm",
    "slavepens",
    "steamvault",
    "serpentshrine",
    "eyeofazshara",
    "siegeofboralus",
  ],
  desert: ["zulfarrak", "hallsoforigination", "tolvir", "ahnqiraj"],
  frost: ["utgarde", "nexus", "oculus"],
  icecrown: ["icecrown", "pitofsaron", "forgeofsouls", "hallsofreflection"],
  void: ["shadowlabyrinth", "nyalotha", "manatombs", "auchenaicrypts", "sethekk", "ahnkahet", "azjolnerub"],
  stone: ["deadmines", "shadowfangkeep", "stockade"],
};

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
  hellfire: "fel fire",
  frost: "ice and snow",
  void: "void",
  tide: "water",
  desert: "sand",
  jungle: "swamp and grass",
};
