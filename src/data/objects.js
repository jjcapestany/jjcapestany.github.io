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

/** Objects that line up with the corridor they sit in; clicking them again turns them 90°. */
export const TURNABLE_OBJECTS = new Set(["door", "secret", "bars", "stairs", "coffin", "table", "ramp"]);

/** Objects that let you walk between elevation levels: no cliff edge is drawn across their walking direction. */
export const CLIMBING_OBJECTS = new Set(["stairs", "ramp"]);

/** Non-object markers kept in the same map.objects record. */
export const ROOM_NUMBER = "num";
export const TEXT_LABEL = "text";
