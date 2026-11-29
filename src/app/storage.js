/**
 * Browser storage. The autosaved map is a map file (src/map/map-file.js), so it follows the same
 * compatibility rules.
 * Storage can be full, blocked or missing, so every call is wrapped.
 */
const KEYS = {
  map: "dmm.map",
  screenshot: "dmm.refi",
  screenshotPlacement: "dmm.refm",
  seenVersion: "dmm.notes",
};
const AUTOSAVE_DELAY_MS = 400;

function read(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Returns false when the value could not be stored. */
function write(key, value) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function remove(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    /* storage unavailable: nothing to remove */
  }
}

function readJson(key) {
  try {
    return JSON.parse(read(key) || "null");
  } catch {
    return null;
  }
}

let autosaveTimer;
/** Saves the map shortly after the last change. `getJson` is called when the save happens. */
export function autosaveMap(getJson) {
  clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(() => write(KEYS.map, getJson()), AUTOSAVE_DELAY_MS);
}

export const loadSavedMap = () => readJson(KEYS.map);

export const saveScreenshot = (dataUrl) => write(KEYS.screenshot, dataUrl);
export const loadScreenshot = () => read(KEYS.screenshot);
export function removeScreenshot() {
  remove(KEYS.screenshot);
}

export const saveScreenshotPlacement = (placement) =>
  write(KEYS.screenshotPlacement, JSON.stringify(placement));
export const loadScreenshotPlacement = () => readJson(KEYS.screenshotPlacement);

/** The newest patch notes version this browser has opened (for the unread dot). */
export const loadSeenVersion = () => read(KEYS.seenVersion) || "";
export const saveSeenVersion = (version) => write(KEYS.seenVersion, version);
