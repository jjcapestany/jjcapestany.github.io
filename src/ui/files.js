/** The Save, Open and Export PNG buttons, and dropping a map file or screenshot on the map. */
import { editor } from "../app/state.js";
import { mapFileName } from "../map/model.js";
import { readMapFile, writeMapFile, isNewerFile } from "../map/map-file.js";
import { byId, showToast } from "./dom.js";
import { openScreenshotFile } from "./autobuild-panel.js";
import { connectArtifactDownloads, offerFile } from "./downloads.js";
import { exportPng } from "./export-png.js";
import { replaceMap } from "./map-edits.js";

/** Saves the map as a .json file; the returned promise settles once the file has been offered. */
export function saveMap() {
  return offerFile(`${mapFileName(editor.map)}.json`, writeMapFile(editor.map), false);
}

/** Opens the text of a map file (untrusted) as the current map, as one undo step. */
export function openMapJson(text) {
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = null;
  }
  const map = readMapFile(data);
  if (!map) {
    showToast("That file isn't a map from this tool");
    return;
  }
  replaceMap(map);
  showToast(
    isNewerFile(data)
      ? "Map opened. It was saved by a newer version, so some parts may be missing."
      : "Map opened",
  );
}

export function initFiles() {
  byId("save-map").onclick = saveMap;
  byId("export-png").onclick = exportPng;
  byId("open-map").onchange = (event) => {
    const file = event.target.files[0];
    if (file) file.text().then(openMapJson);
    event.target.value = "";
  };

  // Drop a screenshot to build from it, or a saved map to open it.
  const stage = byId("stage");
  stage.addEventListener("dragover", (event) => event.preventDefault());
  stage.addEventListener("drop", (event) => {
    event.preventDefault();
    const file = event.dataTransfer.files[0];
    if (!file) return;
    if (file.type.startsWith("image/")) openScreenshotFile(file);
    else file.text().then(openMapJson);
  });

  connectArtifactDownloads();
}
