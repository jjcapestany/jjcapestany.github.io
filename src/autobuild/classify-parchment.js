/**
 * Parchment mode: parchment-style dungeon maps, where floors are lighter, greener or bluer than the
 * parchment background. Tuned on a reference screenshot against a hand-made map (95.5% agreement;
 * eval/algo6.py is the same algorithm in Python, see CLAUDE.md for the steps and numbers).
 */
import { ROCK, FLOOR } from "../data/terrain.js";
import { connectedRegions, growOnce } from "../map/grid.js";
import { SAMPLES_PER_SIDE } from "./image-sampling.js";

const PIXELS_PER_CELL = SAMPLES_PER_SIDE * SAMPLES_PER_SIDE;

/** Share of each square's pixels that pass the floor, weak-floor, rim and dark tests. */
function measureSquares(sample, settings) {
  const { width, height, pixels, background } = sample;
  const total = width * height;
  const darkMargin = 0.25 - 0.21 * settings.darkSensitivity;
  const strong = new Float32Array(total);
  const weak = new Float32Array(total);
  const rim = new Float32Array(total);
  const dark = new Float32Array(total);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let strongCount = 0;
      let weakCount = 0;
      let rimCount = 0;
      let darkCount = 0;
      for (let j = 0; j < SAMPLES_PER_SIDE; j++) {
        for (let i = 0; i < SAMPLES_PER_SIDE; i++) {
          const p = (y * SAMPLES_PER_SIDE + j) * pixels.width + x * SAMPLES_PER_SIDE + i;
          const greenRatio = pixels.greenRatio[p];
          const light = pixels.luminance[p];
          // How far the pixel is from parchment towards green, blue or light, in "typical floor" units.
          const floorScore =
            Math.max(
              (greenRatio - background.greenRatio) / 0.1,
              (pixels.blueRatio[p] - background.blueRatio) / 0.16,
              (light / background.luminance - 1) / 0.35,
            ) * settings.floorSensitivity;
          if (light > 60) {
            if (floorScore > 1) strongCount++;
            if (floorScore > 0.45) weakCount++;
            if (floorScore > 0.3) rimCount++;
          }
          const redder = greenRatio < background.greenRatio - darkMargin;
          if (redder && light > 40 && light < background.luminance * 1.15) darkCount++;
        }
      }
      const square = y * width + x;
      strong[square] = strongCount / PIXELS_PER_CELL;
      weak[square] = weakCount / PIXELS_PER_CELL;
      rim[square] = rimCount / PIXELS_PER_CELL;
      dark[square] = darkCount / PIXELS_PER_CELL;
    }
  }
  return { strong, weak, rim, dark };
}

/** Terrain per square for a parchment map (see ClassifySettings in classify.js). */
export function classifyParchment(sample, settings) {
  const { width, height } = sample;
  const total = width * height;
  const shares = measureSquares(sample, settings);

  const isDark = new Uint8Array(total);
  const isStrong = new Uint8Array(total);
  const isWeak = new Uint8Array(total);
  const isRim = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    isDark[i] = shares.dark[i] >= 0.4;
    isStrong[i] = shares.strong[i] >= 0.45;
    isWeak[i] = (shares.weak[i] >= 0.4 && !isDark[i]) || isStrong[i];
    isRim[i] = shares.rim[i] >= 0.3 && !isDark[i];
  }

  // Hysteresis: keep weak-floor regions only if they contain a strong floor square.
  let floor = new Uint8Array(total);
  for (const { cells } of connectedRegions(width, height, (i) => isWeak[i])) {
    if (cells.some((i) => isStrong[i])) for (const i of cells) floor[i] = 1;
  }

  // Main area only: drop regions much smaller than the largest (title banners, artwork).
  if (settings.mainAreaOnly) {
    const regions = connectedRegions(width, height, (i) => floor[i]);
    const largest = Math.max(0, ...regions.map((r) => r.cells.length));
    for (const { cells } of regions) if (cells.length < 0.2 * largest) for (const i of cells) floor[i] = 0;
  }

  // Floors have a lighter rim: grow one step into it.
  floor = growOnce(width, height, floor, isRim);

  const cells = new Array(total).fill(ROCK);
  const darkArea = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    if (floor[i]) cells[i] = FLOOR;
    else if (isDark[i]) darkArea[i] = 1;
  }

  const minRegion = Math.max(1, settings.minRegion);
  for (const { cells: region } of connectedRegions(width, height, (i) => cells[i] === FLOOR)) {
    if (region.length < minRegion) for (const i of region) cells[i] = ROCK;
  }
  for (const { cells: region } of connectedRegions(width, height, (i) => darkArea[i])) {
    if (region.length < minRegion) for (const i of region) darkArea[i] = 0;
  }
  // Fill small enclosed holes in the floor.
  for (const { cells: region, touchesEdge } of connectedRegions(
    width,
    height,
    (i) => cells[i] === ROCK && !darkArea[i],
  )) {
    if (region.length < 6 && !touchesEdge) for (const i of region) cells[i] = FLOOR;
  }

  // Dark areas only count when they lie within 2 squares of floor.
  const everywhere = new Uint8Array(total).fill(1);
  let nearFloor = Uint8Array.from(cells, (terrain) => (terrain === FLOOR ? 1 : 0));
  nearFloor = growOnce(width, height, growOnce(width, height, nearFloor, everywhere), everywhere);
  for (const { cells: region } of connectedRegions(width, height, (i) => darkArea[i] && cells[i] !== FLOOR)) {
    if (region.some((i) => nearFloor[i])) for (const i of region) cells[i] = settings.darkTerrain;
  }

  if (settings.tint.enabled) applyTints(sample, cells, settings.tint);
  return cells;
}

/**
 * Tinted floors: compares each floor square's colour with the typical floor colour. Patches of
 * 6+ squares tinted blue, green or pink become the chosen terrain (FLOOR means leave them alone).
 */
const TINT_RULES = [
  ["blue", (dGreen, dBlue) => dBlue > 0.1 && dBlue > dGreen + 0.05],
  ["green", (dGreen, dBlue) => dGreen > 0.1 && dGreen > dBlue + 0.02],
  ["pink", (dGreen, dBlue) => dGreen < -0.07 && dBlue > -0.14],
];
const MIN_TINT_PATCH = 6;

function applyTints(sample, cells, tint) {
  const { width, height, cellColours } = sample;
  const total = width * height;
  const greenRatio = new Float32Array(total);
  const blueRatio = new Float32Array(total);
  const floorSquares = [];
  for (let i = 0; i < total; i++) {
    const red = cellColours[i * 3] + 1;
    greenRatio[i] = (cellColours[i * 3 + 1] + 1) / red;
    blueRatio[i] = (cellColours[i * 3 + 2] + 1) / red;
    if (cells[i] === FLOOR) floorSquares.push(i);
  }
  if (!floorSquares.length) return;
  const floorMedian = (values) => {
    const sorted = floorSquares.map((i) => values[i]).sort((a, b) => a - b);
    return sorted[sorted.length >> 1];
  };
  const typicalGreen = floorMedian(greenRatio);
  const typicalBlue = floorMedian(blueRatio);

  for (const [colour, matches] of TINT_RULES) {
    const terrain = tint[colour];
    if (terrain === FLOOR) continue;
    const isTinted = (i) =>
      cells[i] === FLOOR && matches(greenRatio[i] - typicalGreen, blueRatio[i] - typicalBlue);
    for (const { cells: patch } of connectedRegions(width, height, isTinted)) {
      if (patch.length >= MIN_TINT_PATCH) for (const i of patch) cells[i] = terrain;
    }
  }
}
