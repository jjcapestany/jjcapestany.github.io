/**
 * Classifies each grid square of a sampled screenshot as rock, floor or another terrain.
 *
 * Modes:
 *   parchment   parchment-style dungeon maps: floors are lighter/greener/bluer than the background.
 *               Tuned on a reference screenshot against a hand-made map (95.5% agreement, see eval/).
 *   brightness  floors are brighter (or darker, with invert) than a cutoff.
 *   colour      floors are close to a colour picked from the screenshot.
 *
 * Returns an array of terrain indexes, one per square.
 */
import { classifyParchment } from "./classify-parchment.js";
import { classifySimple } from "./classify-simple.js";

/**
 * @typedef {object} ClassifySettings
 * @property {"parchment"|"brightness"|"colour"} mode
 * @property {number} floorSensitivity      parchment: scales the floor score (default 0.8)
 * @property {number} darkSensitivity       parchment: 0-1, how readily dark areas (lava, recesses) are found
 * @property {number} darkTerrain           parchment: terrain index for dark areas
 * @property {boolean} mainAreaOnly         parchment: drop floor regions under 20% of the largest
 * @property {{enabled: boolean, blue: number, green: number, pink: number}} tint  parchment: tinted floor terrain
 * @property {number} threshold             brightness cutoff (0-255)
 * @property {boolean} invert               brightness: floors are darker than walls
 * @property {number[]|null} targetColour   colour: picked floor [r, g, b]
 * @property {number} colourTolerance       colour: max RGB distance
 * @property {boolean} smooth               brightness/colour: majority filter on edges
 * @property {number} minRegion             smallest region kept, in squares
 * @property {boolean} findLiquids          brightness/colour: blue squares become water, red-orange lava
 */

/** Terrain index per square of `sample` (sampleImage), row by row. */
export function classify(sample, settings) {
  return settings.mode === "parchment"
    ? classifyParchment(sample, settings)
    : classifySimple(sample, settings);
}
