/**
 * Dungeon Map Maker entry point: loads the saved map (or the sample), wires the UI modules together
 * through the event hub and restores the last screenshot.
 */
import { editor } from "./app/state.js";
import { on } from "./app/events.js";
import { snapshot } from "./app/history.js";
import { autosaveMap, loadSavedMap } from "./app/storage.js";
import { sanitizeMap } from "./map/model.js";
import { createSampleMap } from "./map/sample.js";
import { initTools, setTool, setBrush } from "./ui/tools.js";
import { initCanvasView, invalidateMapImage, requestRedraw, updateStatus } from "./ui/canvas-view.js";
import { renderPalettes, renderStylePicker } from "./ui/palettes.js";
import { renderRoomKey } from "./ui/room-key.js";
import { initDialogs } from "./ui/dialogs.js";
import { initFiles } from "./ui/files.js";
import { initMapControls, syncMapControls, syncUndoButtons } from "./ui/map-controls.js";
import { initScreenshotControls, restoreSavedScreenshot } from "./ui/screenshot.js";
import { initAutobuildPanel, syncControls as syncAutobuildControls } from "./ui/autobuild-panel.js";
import { initPointer } from "./ui/pointer.js";
import { initElevationPanel, syncElevationControls } from "./ui/elevation-panel.js";
import { initViewSwitch } from "./ui/view-switch.js";

const saveSoon = () => autosaveMap(snapshot);

editor.map = sanitizeMap(loadSavedMap()) || createSampleMap();

// Palettes are drawn in the map's style, so repaint them only when the style changes.
let paletteStyle = null;
function refreshStyleDependentUi() {
  if (paletteStyle === editor.map.style) return;
  paletteStyle = editor.map.style;
  renderPalettes();
  renderStylePicker();
}

on("map", () => {
  saveSoon();
  requestRedraw();
  renderRoomKey(saveSoon);
  syncMapControls();
  syncUndoButtons();
  refreshStyleDependentUi();
  syncAutobuildControls();
  syncElevationControls();
  updateStatus();
});
on("history", syncUndoButtons);
on("tool", () => {
  renderPalettes();
  syncElevationControls();
  requestRedraw();
});

initTools();
initCanvasView();
initDialogs();
initFiles();
initMapControls(saveSoon);
initScreenshotControls();
initAutobuildPanel();
initPointer();
initElevationPanel();
initViewSwitch();

syncMapControls();
syncUndoButtons();
refreshStyleDependentUi();
renderRoomKey(saveSoon);
syncElevationControls();
setTool("paint");
setBrush(1);
syncAutobuildControls();
updateStatus();
restoreSavedScreenshot().then(syncAutobuildControls);

// Canvas text uses the web fonts: redraw once they have loaded.
document.fonts?.ready.then(() => {
  invalidateMapImage();
  requestRedraw();
  renderPalettes();
});
