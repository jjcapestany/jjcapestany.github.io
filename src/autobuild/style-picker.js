import { TERRAIN_STYLE_HINTS, TERRAIN_STYLE_REASONS } from "../data/style-matching.js";

/** Share of open squares a terrain must cover before it decides the style. */
const DOMINANT_SHARE = 0.03;

/**
 * Picks a map style for a freshly built map.
 *  1. The special terrain covering at least 3% of the open squares (lots of lava -> molten).
 *  2. Otherwise `fallback`.
 * Returns { style, reason } where reason is a short phrase for the UI, or "" for the fallback.
 */
export function pickStyle({ cells, fallback }) {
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
