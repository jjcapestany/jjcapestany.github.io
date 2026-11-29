/** Opening, saving and exporting maps. */
import { CELL, EXPORT_PADDING } from "../constants.js";
import { editor } from "../app/state.js";
import { emit } from "../app/events.js";
import { recordUndo } from "../app/history.js";
import { mapFileName } from "../map/model.js";
import { readMapFile, writeMapFile, isNewerFile } from "../map/map-file.js";
import { levelView, wholeMapView, levelLabel, floorSquares, levelCount } from "../map/levels.js";
import { renderMap, styleOf } from "../render/map-renderer.js";
import { byId, createElement, showToast } from "./dom.js";
import { openDialog, closeDialog, dialogButtons } from "./dialogs.js";
import { fitView } from "./canvas-view.js";
import { finishAutoBuild, openScreenshotFile } from "./autobuild-panel.js";

/** Largest exported image side in pixels; exports are up to 2x the editor scale below that. */
const MAX_EXPORT_SIDE = 8000;
const MAX_EXPORT_SCALE = 2;

/** claude.ai's download capability when the page runs as a claude.ai artifact, otherwise null. */
let artifactDownloads = null;

async function connectArtifactDownloads() {
  try {
    if (window.claude?.use) artifactDownloads = await window.claude.use("downloads");
  } catch {
    artifactDownloads = null;
  }
}

/** Returns true if handled (saved, cancelled or busy), false to fall back to a normal download. */
async function saveViaArtifact(fileName, data) {
  if (!artifactDownloads) return false;
  try {
    await artifactDownloads.save({ filename: fileName, data });
    showToast(`Saved ${fileName}`);
    return true;
  } catch (error) {
    if (error?.code === "declined") {
      showToast("Save cancelled");
      return true;
    }
    if (error?.code === "rate_limited") {
      showToast("A save is already waiting. Try again in a moment.");
      return true;
    }
    return false;
  }
}

function downloadBlob(fileName, blob) {
  const url = URL.createObjectURL(blob);
  const link = createElement("a", { href: url, download: fileName });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

/** Last resort when downloads are blocked: show the image or JSON so the user can save it by hand. */
function showManualSave(data, isImage) {
  if (isImage) {
    const url = URL.createObjectURL(data);
    openDialog((box) =>
      box.append(
        createElement("h3", { textContent: "Your map" }),
        createElement("p", {
          className: "hint",
          textContent: "Right-click or long-press the image to save it.",
        }),
        createElement("img", { src: url, alt: "Exported map" }),
        dialogButtons([createElement("button", { textContent: "Close", onclick: closeDialog })]),
      ),
    );
    return;
  }
  openDialog((box) => {
    const text = createElement("textarea", { rows: 8, value: data, readOnly: true });
    const copy = async () => {
      try {
        await navigator.clipboard.writeText(data);
        showToast("Copied");
      } catch {
        text.select();
        showToast("Press Ctrl+C to copy");
      }
    };
    box.append(
      createElement("h3", { textContent: "Map file" }),
      createElement("p", {
        className: "hint",
        textContent: "Copy this text into a .json file to keep your map. Open loads it back.",
      }),
      text,
      dialogButtons([
        createElement("button", { textContent: "Copy", onclick: copy }),
        createElement("button", { textContent: "Close", onclick: closeDialog }),
      ]),
    );
  });
}

/** Saves `data` (a string or Blob) as `fileName` the best way available (resolves once offered). */
async function offerFile(fileName, data, isImage) {
  if (await saveViaArtifact(fileName, data)) return;
  try {
    const blob = data instanceof Blob ? data : new Blob([data], { type: "application/json" });
    downloadBlob(fileName, blob);
    showToast(`Saved ${fileName}`);
  } catch {
    showManualSave(data, isImage);
  }
}

/** Saves the map as a .json file; the returned promise settles once the file has been offered. */
export function saveMap() {
  return offerFile(`${mapFileName(editor.map)}.json`, writeMapFile(editor.map), false);
}

/** Last export choice this session: "whole" map (every level) or "level" (this level, neighbours darker). */
let exportScope = "whole";

/** Export PNG: asks whole map or this level only when floors sit on more than one level. */
function exportPng() {
  const { map } = editor;
  let floors = 0;
  for (let z = 0; z < levelCount(map); z++) floors += floorSquares(map, z) > 0;
  if (floors < 2) {
    renderPng("whole", false);
    return;
  }
  openDialog((box) => {
    const option = (value, label, note) => {
      const input = createElement("input", { type: "radio", name: "export-scope", value });
      input.checked = value === exportScope;
      return createElement("label", { className: "choice" }, [
        input,
        createElement("span", {}, [
          createElement("b", { textContent: label }),
          createElement("small", { textContent: note }),
        ]),
      ]);
    };
    const go = () => {
      exportScope = box.querySelector('input[name="export-scope"]:checked')?.value || "whole";
      closeDialog();
      renderPng(exportScope, true);
    };
    box.append(
      createElement("h3", { textContent: "Export PNG" }),
      option(
        "whole",
        "Whole map",
        "Every level from above: this level's floors, and the highest floor everywhere else.",
      ),
      option(
        "level",
        `Only this level (${levelLabel(map)})`,
        "As the editor shows it: this level, with the floors just above and below it darker.",
      ),
      dialogButtons([
        createElement("button", { textContent: "Cancel", onclick: closeDialog }),
        createElement("button", {
          className: "primary",
          id: "export-go",
          textContent: "Export",
          onclick: go,
        }),
      ]),
    );
    box.querySelector("#export-go").focus();
  });
}

function renderPng(scope, multiLevel) {
  const { map } = editor;
  const width = map.w * CELL + EXPORT_PADDING * 2;
  const height = map.h * CELL + EXPORT_PADDING * 2;
  const scale = Math.min(MAX_EXPORT_SCALE, MAX_EXPORT_SIDE / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  // Whole map: every level from above, all floors equally bright. This level: the editor's view,
  // with floors on the neighbouring levels darkened and a yellow outline around its own. Cliff lines show the height changes in both.
  const level = scope === "level";
  renderMap(canvas.getContext("2d"), level ? levelView(map) : wholeMapView(map), {
    shade: level,
    outline: level,
    width: canvas.width,
    height: canvas.height,
    scale,
    view: { x: EXPORT_PADDING, y: EXPORT_PADDING, z: 1 },
    background: styleOf(map).rock,
  });
  canvas.toBlob((blob) => {
    // When floors sit on more than one level, each export is one level: name the file after it.
    const label = levelLabel(map).replace("−", "minus ").replace("+", "plus ");
    const level = multiLevel ? ` - level ${label}${scope === "level" ? " only" : ""}` : "";
    if (blob) offerFile(`${mapFileName(map)}${level}.png`, blob, true);
    else showToast("Could not make the image");
  }, "image/png");
}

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
  finishAutoBuild();
  recordUndo();
  editor.map = map;
  emit("map");
  fitView();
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
