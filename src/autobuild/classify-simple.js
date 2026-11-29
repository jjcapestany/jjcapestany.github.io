/**
 * Brightness and Colour modes: floors are brighter (or darker, with invert) than a cutoff, or close
 * to a colour picked from the screenshot. Optionally smooths the edges and finds liquids by hue.
 */
import { ROCK, FLOOR, WATER, LAVA } from "../data/terrain.js";
import { connectedRegions } from "../map/grid.js";
import { luminance } from "./image-sampling.js";

/** [hue 0-360, saturation 0-1, value 0-1] of an RGB colour (0-255 channels). */
function hsv(r, g, b) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  let hue = 0;
  if (delta) {
    if (max === r) hue = ((g - b) / delta) % 6;
    else if (max === g) hue = (b - r) / delta + 2;
    else hue = (r - g) / delta + 4;
    hue *= 60;
    if (hue < 0) hue += 360;
  }
  return [hue, max ? delta / max : 0, max];
}

/** 3x3 majority filter: removes single-square notches and spikes. */
function smoothEdges(isFloor, width, height) {
  const smoothed = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let count = 0;
      for (let j = -1; j <= 1; j++) {
        for (let i = -1; i <= 1; i++) {
          const nx = x + i;
          const ny = y + j;
          if (nx >= 0 && ny >= 0 && nx < width && ny < height) count += isFloor[ny * width + nx];
        }
      }
      const index = y * width + x;
      smoothed[index] = isFloor[index] ? (count <= 2 ? 0 : 1) : count >= 6 ? 1 : 0;
    }
  }
  return smoothed;
}

/** Terrain per square for Brightness or Colour mode (see ClassifySettings in classify.js). */
export function classifySimple(sample, settings) {
  const { width, height, cellColours } = sample;
  const total = width * height;
  let isFloor = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    const r = cellColours[i * 3];
    const g = cellColours[i * 3 + 1];
    const b = cellColours[i * 3 + 2];
    const target = settings.targetColour;
    if (settings.mode === "colour" && target) {
      isFloor[i] = Math.hypot(r - target[0], g - target[1], b - target[2]) < settings.colourTolerance ? 1 : 0;
    } else {
      const light = luminance(r, g, b);
      isFloor[i] = (settings.invert ? light < settings.threshold : light > settings.threshold) ? 1 : 0;
    }
  }
  if (settings.smooth) isFloor = smoothEdges(isFloor, width, height);

  // Flip small specks of floor, and small enclosed holes of rock.
  if (settings.minRegion > 0) {
    for (const value of [1, 0]) {
      for (const { cells, touchesEdge } of connectedRegions(width, height, (i) => isFloor[i] === value)) {
        if (cells.length < settings.minRegion && !(value === 0 && touchesEdge)) {
          for (const i of cells) isFloor[i] = 1 - value;
        }
      }
    }
  }

  const cells = new Array(total).fill(ROCK);
  let floorCount = 0;
  let liquidCount = 0;
  for (let i = 0; i < total; i++) {
    if (!isFloor[i]) continue;
    floorCount++;
    let terrain = FLOOR;
    if (settings.findLiquids) {
      const [hue, saturation, value] = hsv(
        cellColours[i * 3],
        cellColours[i * 3 + 1],
        cellColours[i * 3 + 2],
      );
      if (hue >= 170 && hue <= 250 && saturation > 0.35 && value > 0.25) terrain = WATER;
      else if ((hue < 35 || hue > 340) && saturation > 0.6 && value > 0.5) terrain = LAVA;
    }
    if (terrain !== FLOOR) liquidCount++;
    cells[i] = terrain;
  }
  // If "liquid" is everywhere, the whole map is just tinted: treat it all as floor.
  if (liquidCount > floorCount * 0.35) {
    for (let i = 0; i < total; i++) if (cells[i] > FLOOR) cells[i] = FLOOR;
  }
  return cells;
}
