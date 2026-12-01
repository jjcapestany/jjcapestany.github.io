/**
 * Griddlemaps entry point: loads the saved map (or the starter room), wires the UI modules together
 * through the event hub and restores the last screenshot.
 */
import { editor } from "./app/state.js";
import { on } from "./app/events.js";
import { autosaveMap, loadSavedMap } from "./app/storage.js";
import { readMapFile, writeMapFile } from "./map/map-file.js";
import { createStarterMap } from "./map/starter.js";
import { initTools, setTool, setBrush } from "./ui/tools.js";
import { initCanvasView, requestRedraw } from "./ui/canvas-view.js";
import { invalidateMapImage } from "./ui/map-image.js";
import { updateStatus } from "./ui/status-bar.js";
import { renderPalettes, syncPaletteSelection, initPalettes } from "./ui/palettes.js";
import { initToolPanel, syncToolPanel } from "./ui/tool-panel.js";
import { initMapSettings } from "./ui/map-settings.js";
import { renderStylePicker } from "./ui/style-picker.js";
import { renderRoomKey } from "./ui/room-key.js";
import { initDialogs } from "./ui/dialogs.js";
import { initFiles } from "./ui/files.js";
import { initMapControls, syncMapControls, syncUndoButtons } from "./ui/map-controls.js";
import { initScreenshotControls, restoreSavedScreenshot } from "./ui/screenshot.js";
import { initAutobuildPanel, syncControls as syncAutobuildControls } from "./ui/autobuild-panel.js";
import { initPointer } from "./ui/pointer.js";
import { initViewSwitch } from "./ui/view-switch.js";
import { initHeaderMenu } from "./ui/header-menu.js";
import { initLevelsPanel, syncLevelControls } from "./ui/levels-panel.js";
import { initTemplates } from "./ui/templates.js";
import { initChangelog } from "./ui/changelog.js";

const saveSoon = () => autosaveMap(() => writeMapFile(editor.map));

editor.map = readMapFile(loadSavedMap()) || createStarterMap();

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
  syncLevelControls();
  syncToolPanel();
  updateStatus();
});
on("history", syncUndoButtons);
on("tool", () => {
  syncPaletteSelection();
  syncToolPanel();
  requestRedraw();
});

initTools();
initChangelog();
initCanvasView();
initDialogs();
initFiles();
initTemplates();
initMapControls(saveSoon);
initScreenshotControls();
initAutobuildPanel();
initPointer();
initViewSwitch();
initHeaderMenu();
initLevelsPanel();
initToolPanel();
initPalettes();
initMapSettings();

syncMapControls();
syncUndoButtons();
refreshStyleDependentUi();
renderRoomKey(saveSoon);
syncLevelControls();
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
