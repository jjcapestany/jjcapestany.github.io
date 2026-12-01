/**
 * The Map settings dialog (header button): size, room height, indoors/outdoors, what is below the
 * bottom level and the map style.
 * Its controls are static markup in index.html, wired by map-controls.js, levels-panel.js and
 * style-picker.js; changes apply right away, so Done only closes it.
 */
import { byId } from "./dom.js";

const overlay = () => byId("settings-overlay");

export function openMapSettings() {
  overlay().hidden = false;
  byId("settings-done").focus();
}

export function closeMapSettings() {
  overlay().hidden = true;
}

export function initMapSettings() {
  byId("map-settings").onclick = openMapSettings;
  byId("settings-done").onclick = closeMapSettings;
  overlay().addEventListener("pointerdown", (event) => {
    if (event.target === overlay()) closeMapSettings();
  });
}
