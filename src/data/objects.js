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
};

/** Objects that line up with the corridor they sit in; clicking them again turns them 90°. */
export const TURNABLE_OBJECTS = new Set(["door", "secret", "bars", "stairs", "coffin", "table"]);

/** Non-object markers kept in the same map.objects record. */
export const ROOM_NUMBER = "num";
export const TEXT_LABEL = "text";
