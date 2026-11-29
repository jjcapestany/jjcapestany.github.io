/** The status line under the map: level, the square under the pointer (height, terrain note), size, zoom. */
import { FEET_PER_SQUARE } from "../constants.js";
import { TERRAINS, FLOOR, ROCK } from "../data/terrain.js";
import { editor, view } from "../app/state.js";
import { inBounds } from "../map/squares.js";
import { levelLabel, levelCount, formatRise } from "../map/levels.js";
import { surfaceAt } from "../map/level-view.js";
import { byId } from "./dom.js";

/** "Square 5, 4 · Up +5 ft · Water: ... · " for the hovered square, or "". */
function hoverText(map, hover) {
  if (!hover || !inBounds(map, hover.x, hover.y)) return "";
  const { terrain, rise } = surfaceAt(map, hover.x, hover.y, map.level);
  const note = terrain > FLOOR ? `${TERRAINS[terrain].note} · ` : "";
  const height = terrain !== ROCK && rise ? `${rise > 0 ? "Up" : "Down"} ${formatRise(rise)} · ` : "";
  return `Square ${hover.x + 1}, ${hover.y + 1} · ${height}${note}`;
}

export function updateStatus() {
  const { map, hover } = editor;
  const level = `Level ${levelLabel(map)} (${map.level + 1}/${levelCount(map)}) · `;
  const size = `${map.w}×${map.h} (${map.w * FEET_PER_SQUARE}×${map.h * FEET_PER_SQUARE} ft)`;
  byId("status").textContent = `${level}${hoverText(map, hover)}${size} · ${Math.round(view.z * 100)}%`;
}
