/** Header and map-level controls: title, undo/redo, new map, resize, Tidy edges. */
import { MAP_SIZE, MAX_TITLE_LENGTH } from "../constants.js";
import { editor } from "../app/state.js";
import { emit } from "../app/events.js";
import { recordUndo, dropLastUndo, snapshot, undo, redo, canUndo, canRedo } from "../app/history.js";
import { createBlankMap, resizeMap } from "../map/model.js";
import { clamp } from "../map/grid.js";
import { tidyEdges } from "../map/tidy.js";
import { levelCount, floorSquares, layerOf } from "../map/levels.js";
import { isStarterMap } from "../map/starter.js";
import { styleOf } from "../render/map-renderer.js";
import { byId, createElement, showToast } from "./dom.js";
import { openDialog, closeDialog, dialogButtons } from "./dialogs.js";
import { saveMap } from "./files.js";
import { fitView } from "./canvas-view.js";
import { finishAutoBuild } from "./autobuild-panel.js";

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
  recordUndo();
  editor.map = resizeMap(editor.map, width, height);
  emit("map");
  fitView();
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
        textContent: `What should happen to "${editor.map.title}"? Saving downloads it as a .json file you can Open later.`,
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
  finishAutoBuild();
  recordUndo();
  editor.map = createBlankMap(NEW_MAP_SIZE.width, NEW_MAP_SIZE.height);
  emit("map");
  fitView();
  showToast("Blank map. Undo brings the old one back.");
}

function tidy() {
  finishAutoBuild();
  const before = snapshot();
  recordUndo(before);
  const changed = tidyEdges(editor.map);
  if (!changed) {
    dropLastUndo(before);
    showToast("Edges already look tidy");
    return;
  }
  emit("map");
  showToast(`Tidied ${changed} square${changed > 1 ? "s" : ""}. Undo puts them back.`);
}

/** `saveSoon` autosaves without a full redraw while the user types the title. */
export function initMapControls(saveSoon) {
  byId("undo").onclick = undoEdit;
  byId("redo").onclick = redoEdit;
  byId("new-map").onclick = newMap;
  byId("resize-map").onclick = resize;
  byId("tidy-edges").onclick = tidy;

  // One undo step per title edit: snapshot on focus, record it once the change is committed.
  const title = byId("map-title");
  let before = null;
  title.onfocus = () => {
    before = snapshot();
  };
  title.oninput = () => {
    editor.map.title = title.value.slice(0, MAX_TITLE_LENGTH);
    saveSoon();
  };
  title.onchange = () => {
    if (before) recordUndo(before);
    before = null;
  };
}
