/**
 * Turns a screenshot into per-square and per-pixel colour data for the classifiers.
 * The image is resampled so each grid square covers SAMPLES_PER_SIDE x SAMPLES_PER_SIDE pixels.
 */
import { clamp } from "../map/grid.js";

export const SAMPLES_PER_SIDE = 4;
const SAMPLES_PER_CELL = SAMPLES_PER_SIDE * SAMPLES_PER_SIDE;

export const luminance = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;

/** Rows needed to keep the image's aspect ratio at `columns` squares wide. */
export const rowsFor = (image, columns) => clamp(Math.round((columns * image.height) / image.width), 4, 150);

const median = (values) => {
  const sorted = Float32Array.from(values).sort();
  return sorted[sorted.length >> 1];
};

/**
 * Returns {
 *   width, height          grid size in squares
 *   cellColours            Float32Array of average [r, g, b] per square
 *   pixels                 { greenRatio, blueRatio, luminance, width } per resampled pixel (colours offset by 1 to avoid /0)
 *   background             medians of the pixel values: on parchment maps this is the parchment colour
 * }
 */
export function sampleImage(image, columns) {
  const width = columns;
  const height = rowsFor(image, columns);
  const canvas = document.createElement("canvas");
  canvas.width = width * SAMPLES_PER_SIDE;
  canvas.height = height * SAMPLES_PER_SIDE;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const pixelWidth = canvas.width;

  const cellColours = new Float32Array(width * height * 3);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let j = 0; j < SAMPLES_PER_SIDE; j++) {
        for (let i = 0; i < SAMPLES_PER_SIDE; i++) {
          const p = ((y * SAMPLES_PER_SIDE + j) * pixelWidth + x * SAMPLES_PER_SIDE + i) * 4;
          r += data[p];
          g += data[p + 1];
          b += data[p + 2];
        }
      }
      const o = (y * width + x) * 3;
      cellColours[o] = r / SAMPLES_PER_CELL;
      cellColours[o + 1] = g / SAMPLES_PER_CELL;
      cellColours[o + 2] = b / SAMPLES_PER_CELL;
    }
  }

  const pixelCount = pixelWidth * canvas.height;
  const greenRatio = new Float32Array(pixelCount);
  const blueRatio = new Float32Array(pixelCount);
  const pixelLuminance = new Float32Array(pixelCount);
  for (let i = 0; i < pixelCount; i++) {
    const r = data[i * 4] + 1;
    const g = data[i * 4 + 1] + 1;
    const b = data[i * 4 + 2] + 1;
    greenRatio[i] = g / r;
    blueRatio[i] = b / r;
    pixelLuminance[i] = luminance(r, g, b);
  }

  return {
    width,
    height,
    cellColours,
    pixels: { greenRatio, blueRatio, luminance: pixelLuminance, width: pixelWidth },
    background: {
      greenRatio: median(greenRatio),
      blueRatio: median(blueRatio),
      luminance: median(pixelLuminance),
    },
  };
}

/** Otsu's method: the brightness cutoff that best separates the squares into two groups. */
export function otsuThreshold(cellColours, count) {
  const histogram = new Array(256).fill(0);
  for (let i = 0; i < count; i++) {
    const value = luminance(cellColours[i * 3], cellColours[i * 3 + 1], cellColours[i * 3 + 2]);
    histogram[clamp(Math.round(value), 0, 255)]++;
  }
  let total = 0;
  for (let i = 0; i < 256; i++) total += i * histogram[i];
  let sumBelow = 0;
  let countBelow = 0;
  let bestVariance = -1;
  let threshold = 128;
  for (let t = 0; t < 256; t++) {
    countBelow += histogram[t];
    if (!countBelow) continue;
    const countAbove = count - countBelow;
    if (!countAbove) break;
    sumBelow += t * histogram[t];
    const variance = countBelow * countAbove * (sumBelow / countBelow - (total - sumBelow) / countAbove) ** 2;
    if (variance > bestVariance) {
      bestVariance = variance;
      threshold = t;
    }
  }
  return threshold;
}

/**
 * Starting settings for a new screenshot: brightness cutoff, whether floors are darker than the
 * border (walls), and "parchment" mode when the image looks like a parchment map.
 */
export function guessSettings(sample) {
  const { width, height, cellColours, background } = sample;
  const threshold = otsuThreshold(cellColours, width * height);
  let borderSum = 0;
  let borderCount = 0;
  const addBorder = (x, y) => {
    const o = (y * width + x) * 3;
    borderSum += luminance(cellColours[o], cellColours[o + 1], cellColours[o + 2]);
    borderCount++;
  };
  for (let x = 0; x < width; x++) {
    addBorder(x, 0);
    addBorder(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    addBorder(0, y);
    addBorder(width - 1, y);
  }
  const looksLikeParchment =
    background.greenRatio > 0.55 &&
    background.greenRatio < 0.88 &&
    background.blueRatio < 0.55 &&
    background.luminance > 50;
  return {
    threshold,
    invert: borderSum / borderCount > threshold,
    mode: looksLikeParchment ? "parchment" : "brightness",
  };
}
