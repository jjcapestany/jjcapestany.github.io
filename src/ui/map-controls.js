/** Header and map-level controls: title, undo/redo, new map, resize, Tidy edges. */
import { MAP_SIZE, MAX_TITLE_LENGTH } from "../constants.js";
import { editor } from "../app/state.js";
import { undo, redo, canUndo, canRedo } from "../app/history.js";
import { createBlankMap, resizeMap } from "../map/model.js";
import { clamp } from "../map/grid.js";
import { tidyEdges } from "../map/tidy.js";
import { levelCount, floorSquares, layerOf } from "../map/levels.js";
import { isStarterMap } from "../map/starter.js";
import { styleOf } from "../render/map-renderer.js";
import { byId, createElement, showToast } from "./dom.js";
import { openDialog, closeDialog, dialogButtons } from "./dialogs.js";
import { saveMap } from "./files.js";
import { finishAutoBuild } from "./autobuild-panel.js";
import { applyEdit, replaceMap, bindUndoableText } from "./map-edits.js";

const NEW_MAP_SIZE = { width: 40, height: 30 };

export function undoEdit() {
  finishAutoBuild();
  undo();
}

export function redoEdit() {
  finishAutoBuild();
  redo();
}

/** Brings the header and map size fields in line with the current map. */
export function syncMapControls() {
  const title = byId("map-title");
  if (document.activeElement !== title) title.value = editor.map.title;
  byId("map-width").value = editor.map.w;
  byId("map-height").value = editor.map.h;
  byId("stage").style.background = styleOf(editor.map).out;
}

export function syncUndoButtons() {
  byId("undo").disabled = !canUndo();
  byId("redo").disabled = !canRedo();
}

function resize() {
  finishAutoBuild();
  const clampSize = (input) => clamp(Number(input.value) | 0, MAP_SIZE.editorMin, MAP_SIZE.editorMax);
  const width = clampSize(byId("map-width"));
  const height = clampSize(byId("map-height"));
  if (width === editor.map.w && height === editor.map.h) return;
  replaceMap(resizeMap(editor.map, width, height));
}

/** True when the map has nothing worth keeping: no floors and no objects on any level, or the untouched starter room. */
function isBlank(map) {
  if (isStarterMap(map)) return true;
  for (let z = 0; z < levelCount(map); z++) {
    if (floorSquares(map, z) || Object.keys(layerOf(map, z).obj).length) return false;
  }
  return true;
}

/**
 * Runs `replace` once the user has decided what happens to the current map (Save, Discard, Cancel);
 * right away when the map is blank.
 */
export function askBeforeReplacing(heading, replace) {
  if (isBlank(editor.map)) {
    replace();
    return;
  }
  openDialog((box) => {
    const button = (id, textContent, onclick, className = "") =>
      createElement("button", { id, textContent, onclick, className });
    box.append(
      createElement("h3", { textContent: heading }),
      createElement("p", {
        textContent: `Save "${editor.map.title}" first? Saving downloads a .json file you can open later.`,
      }),
      dialogButtons([
        button("new-cancel", "Cancel", closeDialog),
        button("new-discard", "Discard", () => {
          closeDialog();
          replace();
        }),
        button(
          "new-save",
          "Save",
          async () => {
            closeDialog();
            await saveMap();
            replace();
          },
          "primary",
        ),
      ]),
    );
    box.querySelector("#new-save").focus();
  });
}

const newMap = () => askBeforeReplacing("Start a new map?", startBlankMap);

function startBlankMap() {
  replaceMap(createBlankMap(NEW_MAP_SIZE.width, NEW_MAP_SIZE.height));
  showToast("New map. Press Undo to get the old one back.");
}

function tidy() {
  const changed = applyEdit(tidyEdges);
  showToast(changed ? `Tidied ${changed} square${changed > 1 ? "s" : ""}` : "Nothing to tidy");
}

/** `saveSoon` autosaves without a full redraw while the user types the title. */
export function initMapControls(saveSoon) {
  byId("undo").onclick = undoEdit;
  byId("redo").onclick = redoEdit;
  byId("new-map").onclick = newMap;
  byId("resize-map").onclick = resize;
  for (const id of ["map-width", "map-height"]) {
    byId(id).onkeydown = (event) => {
      if (event.key === "Enter") resize();
    };
  }
  byId("tidy-edges").onclick = tidy;

  bindUndoableText(
    byId("map-title"),
    (text) => (editor.map.title = text.slice(0, MAX_TITLE_LENGTH)),
    saveSoon,
  );
}
