import { DUNGEON_KEYWORDS, TERRAIN_STYLE_HINTS, TERRAIN_STYLE_REASONS } from "../data/style-matching.js";

/** Share of open squares a terrain must cover before it decides the style. */
const DOMINANT_SHARE = 0.03;
const lettersOnly = (text) => text.toLowerCase().replace(/[^a-z]/g, "");

/**
 * Picks a map style for a freshly built map.
 *  1. A dungeon name in the screenshot's file name or the map title (e.g. "Ragefire Chasm" -> molten).
 *  2. Otherwise the special terrain covering at least 3% of the open squares (lots of lava -> molten).
 *  3. Otherwise `fallback`.
 * Returns { style, reason } where reason is a short phrase for the UI, or "" for the fallback.
 */
export function pickStyle({ cells, fileName = "", title = "", fallback }) {
  const names = [fileName, title].map(lettersOnly);
  for (const [style, keywords] of Object.entries(DUNGEON_KEYWORDS)) {
    if (keywords.some((keyword) => names.some((name) => name.includes(keyword)))) {
      return { style, reason: "matches the dungeon name" };
    }
  }

  const counts = {};
  let open = 0;
  for (const terrain of cells) {
    if (!terrain) continue;
    open++;
    const style = TERRAIN_STYLE_HINTS[terrain];
    if (style) counts[style] = (counts[style] || 0) + 1;
  }
  const [best] = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
  if (best && counts[best] >= Math.max(4, open * DOMINANT_SHARE)) {
    return { style: best, reason: `the map has a lot of ${TERRAIN_STYLE_REASONS[best]}` };
  }
  return { style: fallback, reason: "" };
}
