/**
 * Objects that can be stamped on a square. Keys are stored in saved maps, so don't rename them.
 * Drawing lives in src/render/objects.js.
 */
export const OBJECT_LABELS = {
  door: "Door",
  secret: "Secret",
  bars: "Bars",
  stairs: "Stairs",
  pillar: "Pillar",
  statue: "Statue",
  chest: "Chest",
  trap: "Trap",
  altar: "Altar",
  boss: "Boss",
  mob: "Monster",
  portal: "Portal",
  brazier: "Brazier",
  crate: "Crate",
  barrel: "Barrel",
  tree: "Tree",
  boulder: "Boulder",
  coffin: "Coffin",
  table: "Table",
  lever: "Lever",
  ramp: "Ramp",
};

/**
 * Objects that line themselves up with their corridor before any turns. Every object turns 90° clockwise
 * when stamped again; see src/map/orientation.js.
 */
export const AUTO_ORIENTED_OBJECTS = new Set(["door", "secret", "bars", "coffin", "table"]);

/**
 * Objects that let you walk between levels: they face the side their top is on (`up`, only ever turned by
 * the user), and no cliff edge is drawn across their walking direction.
 */
export const CLIMBING_OBJECTS = new Set(["stairs", "ramp"]);

/** Non-object markers kept in the same map.objects record. */
export const ROOM_NUMBER = "num";
export const TEXT_LABEL = "text";
