/** The screenshot shown faded over the map: loading, placement, persistence and its panel controls. */
import { CELL } from "../constants.js";
import { editor, reference } from "../app/state.js";
import * as storage from "../app/storage.js";
import { byId } from "./dom.js";
import { requestRedraw } from "./canvas-view.js";

const PLACEMENT_KEYS = ["x", "y", "scale", "opacity"];

export function saveScreenshotPlacement() {
  const { x, y, scale, opacity, visible } = reference;
  // Stored with the original short keys so placements saved by older versions still load.
  storage.saveScreenshotPlacement({ x, y, s: scale, op: opacity, show: visible });
}

function restorePlacement(saved) {
  if (!saved) return;
  const values = { x: saved.x, y: saved.y, scale: saved.s, opacity: saved.op };
  for (const key of PLACEMENT_KEYS) {
    if (typeof values[key] === "number" && Number.isFinite(values[key])) reference[key] = values[key];
  }
  reference.visible = saved.show !== false;
}

/** Scales the screenshot to the map's width, top-left aligned. */
export function fitScreenshotToMap() {
  if (!reference.image) return;
  reference.x = 0;
  reference.y = 0;
  reference.scale = (editor.map.w * CELL) / reference.image.width;
}

export function syncScreenshotControls() {
  byId("screenshot-controls").hidden = !reference.image;
  byId("screenshot-visible").checked = reference.visible;
  byId("screenshot-opacity").value = reference.opacity;
  byId("screenshot-scale").value = Math.log2(reference.scale);
}

/**
 * Loads a screenshot from a data URL. A new screenshot is stored, fitted to the map and shown at half
 * opacity; a restored one gets its saved placement. Resolves once the image is ready.
 */
export function loadScreenshot(dataUrl, { isNew }) {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      reference.image = image;
      let stored = true;
      if (isNew) {
        Object.assign(reference, { opacity: 0.5, visible: true });
        fitScreenshotToMap();
        stored = storage.saveScreenshot(dataUrl);
        saveScreenshotPlacement();
      } else {
        restorePlacement(storage.loadScreenshotPlacement());
      }
      syncScreenshotControls();
      requestRedraw();
      resolve({ stored });
    };
    image.src = dataUrl;
  });
}

/** Restores the screenshot saved in the browser, if any. Resolves once it is shown (or there is none). */
export async function restoreSavedScreenshot() {
  const dataUrl = storage.loadScreenshot();
  if (dataUrl?.startsWith("data:image/")) await loadScreenshot(dataUrl, { isNew: false });
}

export function removeScreenshot() {
  reference.image = null;
  storage.removeScreenshot();
  syncScreenshotControls();
  requestRedraw();
}

export function showScreenshot() {
  if (reference.visible) return;
  reference.visible = true;
  syncScreenshotControls();
  requestRedraw();
}

export const readFileAsDataUrl = (file) =>
  new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(file);
  });

/** Wires the show/opacity/scale/fit controls. Move and Remove are wired by the screenshot panel. */
export function initScreenshotControls() {
  byId("screenshot-visible").onchange = (event) => {
    reference.visible = event.target.checked;
    saveScreenshotPlacement();
    requestRedraw();
  };
  byId("screenshot-opacity").oninput = (event) => {
    reference.opacity = Number(event.target.value);
    requestRedraw();
  };
  byId("screenshot-opacity").onchange = saveScreenshotPlacement;
  byId("screenshot-scale").oninput = (event) => {
    reference.scale = 2 ** Number(event.target.value);
    requestRedraw();
  };
  byId("screenshot-scale").onchange = saveScreenshotPlacement;
  byId("screenshot-fit").onclick = () => {
    fitScreenshotToMap();
    syncScreenshotControls();
    saveScreenshotPlacement();
    requestRedraw();
  };
}
